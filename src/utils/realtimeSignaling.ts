/**
 * realtimeSignaling.ts
 * Production WebSocket Signaling + WebRTC Media/DataChannel Engine for UniSociety / PopSocial.
 *
 * Powers real cross-device communication over `/ws/realtime` (sharing port 3000):
 * - PopChat & PopSocialMessenger: Real cross-device chat rooms & 1:1 / group message sync
 * - PopMeet & Messenger Calls: Real WebRTC Voice & Video Calls (`RTCPeerConnection` + `getUserMedia`)
 * - PopLive: Real WebRTC Host -> Viewer(s) live video/audio streaming, real viewer counts,
 *            real live comments, likes, and verified Pi gift broadcasts
 * - P2P Relay & DTN Mesh: Real WebRTC DataChannel / WebSocket Zero-PII chunk discovery & relay
 */

import { updateLiveSystemContext } from './liveSystemContext';
import type { CreatorTrustTier, LiveHostAttestation } from './faceMeshLivenessEngine';

export interface RealtimePeerInfo {
  peerId: string;
  displayName: string;
  role: 'host' | 'viewer' | 'participant';
  joinedAt: number;
}

export interface RealtimeChatMessage {
  id: string;
  roomId: string;
  fromPeerId: string;
  senderName: string;
  text: string;
  kind: 'text' | 'gift' | 'system' | 'sticker';
  meta?: Record<string, unknown>;
  timestamp: number;
}

export interface RealtimeLiveState {
  hostPeerId: string | null;
  hostName?: string;
  hostTrustTier?: CreatorTrustTier;
  hostPiVerified?: boolean;
  isLive?: boolean;
  stopReason?: string;
  roomTitle: string;
  category: string;
  likes: number;
  viewerCount?: number;
}

export interface RealtimeGiftEvent {
  roomId: string;
  fromPeerId: string;
  senderName: string;
  giftId: string;
  giftName: string;
  giftCoins: number;
  piTxid?: string;
  verifiedPi: boolean;
  timestamp: number;
}

export interface RealtimeRoomCallbacks {
  onConnectionChange?: (connected: boolean, selfPeerId: string | null) => void;
  onRoomJoined?: (payload: {
    roomId: string;
    selfPeerId: string;
    peers: RealtimePeerInfo[];
    viewerCount: number;
    chatHistory: RealtimeChatMessage[];
    liveState: RealtimeLiveState;
  }) => void;
  onPeersUpdated?: (peers: RealtimePeerInfo[], viewerCount: number) => void;
  onChatMessage?: (message: RealtimeChatMessage) => void;
  onLiveState?: (state: RealtimeLiveState) => void;
  onLiveRejected?: (reason: string, code?: string) => void;
  onLiveLike?: (event: { fromPeerId: string; fromName: string; count: number; totalLikes: number }) => void;
  onLiveGift?: (event: RealtimeGiftEvent) => void;
  onRemoteStream?: (peerId: string, stream: MediaStream, displayName?: string) => void;
  onRemoteStreamEnded?: (peerId: string) => void;
  onIncomingCall?: (event: { fromPeerId: string; fromName: string; callType: 'voice' | 'video' }) => void;
  onCallEnded?: (fromPeerId: string) => void;
  onP2PChunkSignal?: (msg: Record<string, unknown>) => void;
}

const RTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

function buildRealtimeWsUrl(): string {
  if (typeof window === 'undefined') return '';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/realtime`;
}

/**
 * Manages a single WebSocket room connection plus any number of WebRTC peer connections
 * (supports 1:1 Voice/Video Calls, Multi-Peer Meetings, and 1:N PopLive Broadcasts).
 */
export class RealtimeRoomClient {
  private readonly roomId: string;
  private displayName: string;
  private role: 'host' | 'viewer' | 'participant';
  private roomTitle?: string;
  private category?: string;
  private callbacks: RealtimeRoomCallbacks;

  private ws: WebSocket | null = null;
  private selfPeerId: string | null = null;
  private connected = false;
  private disposed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;

  private peersMap = new Map<string, RealtimePeerInfo>();
  private peerConnections = new Map<string, RTCPeerConnection>();
  private dataChannels = new Map<string, RTCDataChannel>();
  private localStream: MediaStream | null = null;

  constructor(options: {
    roomId: string;
    displayName: string;
    role?: 'host' | 'viewer' | 'participant';
    roomTitle?: string;
    category?: string;
    callbacks?: RealtimeRoomCallbacks;
  }) {
    this.roomId = options.roomId.trim();
    this.displayName = options.displayName.trim() || 'สมาชิก UniSociety';
    this.role = options.role ?? 'participant';
    this.roomTitle = options.roomTitle;
    this.category = options.category;
    this.callbacks = options.callbacks ?? {};
  }

  public updateCallbacks(callbacks: RealtimeRoomCallbacks): void {
    this.callbacks = callbacks;
  }

  public getSelfPeerId(): string | null {
    return this.selfPeerId;
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public getPeers(): RealtimePeerInfo[] {
    return Array.from(this.peersMap.values());
  }

  public connect(): void {
    if (this.disposed || typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const url = buildRealtimeWsUrl();
    if (!url) return;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        if (this.disposed) {
          ws.close();
          return;
        }
        this.connected = true;
        this.reconnectAttempts = 0;
        updateLiveSystemContext({ wsConnected: true });
        this.sendRaw({
          type: 'room:join',
          roomId: this.roomId,
          displayName: this.displayName,
          role: this.role,
          roomTitle: this.roomTitle,
          category: this.category,
        });
        this.callbacks.onConnectionChange?.(true, this.selfPeerId);
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        void this.handleIncomingMessage(msg);
      };

      ws.onclose = () => {
        this.connected = false;
        this.callbacks.onConnectionChange?.(false, this.selfPeerId);
        if (!this.disposed) {
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect cleanly
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    const delayMs = Math.min(12_000, 1200 * Math.pow(1.6, Math.min(this.reconnectAttempts, 6)));
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.disposed && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        this.connect();
      }
    }, delayMs);
  }

  public sendRaw(payload: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  public sendChatMessage(
    text: string,
    kind: 'text' | 'gift' | 'system' | 'sticker' = 'text',
    meta?: Record<string, unknown>,
    clientMsgId?: string
  ): boolean {
    return this.sendRaw({
      type: 'chat:message',
      text,
      kind,
      meta,
      clientMsgId,
    });
  }

  public publishLiveState(
    isLive: boolean,
    roomTitle?: string,
    category?: string,
    hostAttestation?: LiveHostAttestation | null,
    stopReason?: string
  ): boolean {
    if (isLive) {
      this.role = 'host';
    } else if (this.role === 'host') {
      this.role = 'viewer';
    }
    if (roomTitle) this.roomTitle = roomTitle;
    if (category) this.category = category;
    return this.sendRaw({
      type: 'live:state',
      isLive,
      roomTitle: this.roomTitle,
      category: this.category,
      hostAttestation: isLive ? hostAttestation ?? undefined : undefined,
      stopReason: !isLive ? stopReason : undefined,
    });
  }

  public requestLiveStreamFromHost(hostPeerId: string): boolean {
    return this.sendRaw({
      type: 'live:request-stream',
      targetPeerId: hostPeerId,
    });
  }

  public sendLiveLike(count = 1): boolean {
    return this.sendRaw({ type: 'live:like', count });
  }

  public sendLiveGift(gift: {
    giftId: string;
    giftName: string;
    giftCoins: number;
    piTxid?: string;
    verifiedPi: boolean;
  }): boolean {
    return this.sendRaw({
      type: 'live:gift',
      ...gift,
    });
  }

  public sendCallRequest(callType: 'voice' | 'video', targetPeerId?: string): boolean {
    return this.sendRaw({
      type: 'webrtc:call-request',
      callType,
      targetPeerId,
    });
  }

  public sendCallEnd(targetPeerId?: string): boolean {
    return this.sendRaw({
      type: 'webrtc:call-end',
      targetPeerId,
    });
  }

  /**
   * Attaches a local camera/mic MediaStream to this room client so any new or existing
   * WebRTC peer connections automatically receive real audio/video tracks.
   */
  public setLocalStream(stream: MediaStream | null): void {
    this.localStream = stream;
    if (!stream) return;
    for (const [peerId, pc] of this.peerConnections.entries()) {
      const existingTrackIds = new Set(
        pc
          .getSenders()
          .map((s) => s.track?.id)
          .filter(Boolean)
      );
      let added = false;
      for (const track of stream.getTracks()) {
        if (!existingTrackIds.has(track.id)) {
          pc.addTrack(track, stream);
          added = true;
        }
      }
      if (added) {
        void this.createAndSendOffer(peerId);
      }
    }
  }

  private getOrCreatePeerConnection(remotePeerId: string, createDataChannel = false): RTCPeerConnection | null {
    if (typeof window === 'undefined' || typeof window.RTCPeerConnection !== 'function') {
      return null;
    }
    const existing = this.peerConnections.get(remotePeerId);
    if (existing && existing.signalingState !== 'closed' && existing.connectionState !== 'failed') {
      return existing;
    }

    const pc = new RTCPeerConnection({ iceServers: RTC_ICE_SERVERS });
    this.peerConnections.set(remotePeerId, pc);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    if (createDataChannel) {
      try {
        const dc = pc.createDataChannel('unisociety-p2p', { ordered: true });
        this.bindDataChannel(remotePeerId, dc);
      } catch {
        // Ignore if DataChannel unsupported
      }
    }

    pc.ondatachannel = (event) => {
      this.bindDataChannel(remotePeerId, event.channel);
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.sendRaw({
          type: 'webrtc:ice',
          targetPeerId: remotePeerId,
          candidate: event.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        const peerInfo = this.peersMap.get(remotePeerId);
        this.callbacks.onRemoteStream?.(remotePeerId, stream, peerInfo?.displayName);
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
        if (pc.connectionState !== 'disconnected') {
          this.closePeerConnection(remotePeerId);
        }
      }
    };

    return pc;
  }

  private bindDataChannel(remotePeerId: string, dc: RTCDataChannel): void {
    this.dataChannels.set(remotePeerId, dc);
    dc.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(String(evt.data)) as Record<string, unknown>;
        this.callbacks.onP2PChunkSignal?.({ ...parsed, fromPeerId: remotePeerId, via: 'webrtc-datachannel' });
      } catch {
        // Ignore non-JSON payloads
      }
    };
    dc.onclose = () => {
      this.dataChannels.delete(remotePeerId);
    };
  }

  public sendOverDataChannel(remotePeerId: string, payload: Record<string, unknown>): boolean {
    const dc = this.dataChannels.get(remotePeerId);
    if (dc && dc.readyState === 'open') {
      try {
        dc.send(JSON.stringify(payload));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  public async createAndSendOffer(remotePeerId: string): Promise<boolean> {
    const pc = this.getOrCreatePeerConnection(remotePeerId, true);
    if (!pc) return false;
    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      await pc.setLocalDescription(offer);
      return this.sendRaw({
        type: 'webrtc:offer',
        targetPeerId: remotePeerId,
        sdp: pc.localDescription,
      });
    } catch {
      return false;
    }
  }

  public async connectToAllPeers(): Promise<void> {
    for (const peer of this.peersMap.values()) {
      if (peer.peerId !== this.selfPeerId) {
        await this.createAndSendOffer(peer.peerId);
      }
    }
  }

  public closePeerConnection(remotePeerId: string): void {
    const dc = this.dataChannels.get(remotePeerId);
    if (dc) {
      try {
        dc.close();
      } catch {
        // ignore
      }
      this.dataChannels.delete(remotePeerId);
    }
    const pc = this.peerConnections.get(remotePeerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      this.peerConnections.delete(remotePeerId);
      this.callbacks.onRemoteStreamEnded?.(remotePeerId);
    }
  }

  public closeAllPeerConnections(): void {
    for (const peerId of Array.from(this.peerConnections.keys())) {
      this.closePeerConnection(peerId);
    }
  }

  private async handleIncomingMessage(msg: Record<string, unknown>): Promise<void> {
    const type = String(msg.type || '');

    if (type === 'ws:welcome' && typeof msg.peerId === 'string') {
      this.selfPeerId = msg.peerId;
      this.callbacks.onConnectionChange?.(this.connected, this.selfPeerId);
      return;
    }

    if (type === 'room:joined') {
      const selfId = typeof msg.selfPeerId === 'string' ? msg.selfPeerId : this.selfPeerId || '';
      this.selfPeerId = selfId;
      const peers = Array.isArray(msg.peers) ? (msg.peers as RealtimePeerInfo[]) : [];
      this.peersMap.clear();
      for (const p of peers) this.peersMap.set(p.peerId, p);
      const viewerCount = typeof msg.viewerCount === 'number' ? msg.viewerCount : peers.length;
      const chatHistory = Array.isArray(msg.chatHistory) ? (msg.chatHistory as RealtimeChatMessage[]) : [];
      const liveState = (msg.liveState as RealtimeLiveState) || {
        hostPeerId: null,
        roomTitle: '',
        category: 'music',
        likes: 0,
      };
      updateLiveSystemContext({ wsConnected: true, wsPeersCount: viewerCount });
      this.callbacks.onRoomJoined?.({
        roomId: this.roomId,
        selfPeerId: selfId,
        peers,
        viewerCount,
        chatHistory,
        liveState,
      });
      this.callbacks.onPeersUpdated?.(peers, viewerCount);
      return;
    }

    if (type === 'room:peer-joined') {
      const peers = Array.isArray(msg.peers) ? (msg.peers as RealtimePeerInfo[]) : [];
      this.peersMap.clear();
      for (const p of peers) this.peersMap.set(p.peerId, p);
      const viewerCount = typeof msg.viewerCount === 'number' ? msg.viewerCount : peers.length;
      updateLiveSystemContext({ wsPeersCount: viewerCount });
      this.callbacks.onPeersUpdated?.(peers, viewerCount);

      // If we are the PopLive host with an active local camera stream, offer stream to the new viewer automatically
      const joinedPeer = msg.peer as RealtimePeerInfo | undefined;
      if (this.role === 'host' && this.localStream && joinedPeer && joinedPeer.peerId !== this.selfPeerId) {
        void this.createAndSendOffer(joinedPeer.peerId);
      }
      return;
    }

    if (type === 'room:peer-left') {
      const leftId = typeof msg.peerId === 'string' ? msg.peerId : '';
      if (leftId) {
        this.closePeerConnection(leftId);
      }
      const peers = Array.isArray(msg.peers) ? (msg.peers as RealtimePeerInfo[]) : [];
      this.peersMap.clear();
      for (const p of peers) this.peersMap.set(p.peerId, p);
      const viewerCount = typeof msg.viewerCount === 'number' ? msg.viewerCount : peers.length;
      updateLiveSystemContext({ wsPeersCount: viewerCount });
      this.callbacks.onPeersUpdated?.(peers, viewerCount);
      return;
    }

    if (type === 'chat:message' && msg.message && typeof msg.message === 'object') {
      this.callbacks.onChatMessage?.(msg.message as RealtimeChatMessage);
      return;
    }

    if (type === 'live:rejected') {
      this.role = 'viewer';
      const reason =
        typeof msg.reason === 'string' && msg.reason.trim()
          ? msg.reason
          : 'เซิร์ฟเวอร์ปฏิเสธการขึ้นไลฟ์สด (กรุณาผ่านการสแกน 3 มิติก่อนเริ่มไลฟ์)';
      const code = typeof msg.code === 'string' ? msg.code : undefined;
      this.callbacks.onLiveRejected?.(reason, code);
      return;
    }

    if (type === 'live:state') {
      const hostTrustTier: CreatorTrustTier | undefined =
        msg.hostTrustTier === 'pi_kyc_verified' ||
        msg.hostTrustTier === 'liveness_verified_pending_kyc' ||
        msg.hostTrustTier === 'unverified'
          ? msg.hostTrustTier
          : undefined;
      this.callbacks.onLiveState?.({
        hostPeerId: typeof msg.hostPeerId === 'string' ? msg.hostPeerId : null,
        hostName: typeof msg.hostName === 'string' ? msg.hostName : undefined,
        hostTrustTier,
        hostPiVerified: Boolean(msg.hostPiVerified),
        isLive: Boolean(msg.isLive),
        stopReason: typeof msg.stopReason === 'string' ? msg.stopReason : undefined,
        roomTitle: typeof msg.roomTitle === 'string' ? msg.roomTitle : '',
        category: typeof msg.category === 'string' ? msg.category : 'music',
        likes: typeof msg.likes === 'number' ? msg.likes : 0,
        viewerCount: typeof msg.viewerCount === 'number' ? msg.viewerCount : undefined,
      });
      return;
    }

    if (type === 'live:request-stream' && typeof msg.fromPeerId === 'string') {
      if (this.localStream) {
        await this.createAndSendOffer(msg.fromPeerId);
      }
      return;
    }

    if (type === 'live:like') {
      this.callbacks.onLiveLike?.({
        fromPeerId: String(msg.fromPeerId || ''),
        fromName: String(msg.fromName || 'ผู้ชม'),
        count: typeof msg.count === 'number' ? msg.count : 1,
        totalLikes: typeof msg.totalLikes === 'number' ? msg.totalLikes : 1,
      });
      return;
    }

    if (type === 'live:gift') {
      this.callbacks.onLiveGift?.({
        roomId: this.roomId,
        fromPeerId: String(msg.fromPeerId || ''),
        senderName: String(msg.senderName || 'ผู้ชม'),
        giftId: String(msg.giftId || ''),
        giftName: String(msg.giftName || ''),
        giftCoins: typeof msg.giftCoins === 'number' ? msg.giftCoins : 0,
        piTxid: typeof msg.piTxid === 'string' ? msg.piTxid : undefined,
        verifiedPi: Boolean(msg.verifiedPi),
        timestamp: typeof msg.timestamp === 'number' ? msg.timestamp : Date.now(),
      });
      return;
    }

    if (type === 'webrtc:call-request' && typeof msg.fromPeerId === 'string') {
      this.callbacks.onIncomingCall?.({
        fromPeerId: msg.fromPeerId,
        fromName: String(msg.fromName || 'เพื่อน'),
        callType: msg.callType === 'voice' ? 'voice' : 'video',
      });
      return;
    }

    if (type === 'webrtc:call-end' && typeof msg.fromPeerId === 'string') {
      this.closePeerConnection(msg.fromPeerId);
      this.callbacks.onCallEnded?.(msg.fromPeerId);
      return;
    }

    if (type === 'webrtc:offer' && typeof msg.fromPeerId === 'string' && msg.sdp) {
      const pc = this.getOrCreatePeerConnection(msg.fromPeerId, false);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendRaw({
          type: 'webrtc:answer',
          targetPeerId: msg.fromPeerId,
          sdp: pc.localDescription,
        });
      } catch {
        // Ignore renegotiation race safely
      }
      return;
    }

    if (type === 'webrtc:answer' && typeof msg.fromPeerId === 'string' && msg.sdp) {
      const pc = this.peerConnections.get(msg.fromPeerId);
      if (!pc) return;
      try {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
        }
      } catch {
        // Ignore stale answer safely
      }
      return;
    }

    if (type === 'webrtc:ice' && typeof msg.fromPeerId === 'string' && msg.candidate) {
      const pc = this.peerConnections.get(msg.fromPeerId);
      if (!pc) return;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(msg.candidate as RTCIceCandidateInit));
      } catch {
        // Ignore early ICE candidate race
      }
      return;
    }

    if (type === 'p2p:announce' || type === 'p2p:chunk-request' || type === 'p2p:chunk-response') {
      this.callbacks.onP2PChunkSignal?.(msg);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.closeAllPeerConnections();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'room:leave' }));
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
  }
}
