import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';

/**
 * Zero-Cost WebRTC Live Broadcast Signaling over Supabase Realtime Broadcast.
 * - Host owns one RTCPeerConnection per connected viewer and sends audio+video tracks P2P.
 * - Viewers connect passively (never call getUserMedia) and receive the host stream via onRemoteStream.
 * - All signaling messages (offer / answer / ice / join / leave / host-ended) flow over
 *   Supabase Realtime Broadcast so zero media server cost is incurred.
 */

const LIVE_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export interface LiveRtcCallbacks {
  onRemoteStream?: (stream: MediaStream, hostId: string, hostName: string) => void;
  onHostEnded?: (hostId: string) => void;
  onPeerCountChange?: (count: number) => void;
  onConnectionStateChange?: (state: 'idle' | 'connecting' | 'connected' | 'disconnected' | 'unavailable') => void;
}

interface BroadcastPayload {
  fromId: string;
  targetId?: string;
  fromName?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export class SupabaseLiveWebRtcSession {
  readonly roomId: string;
  readonly selfId: string;
  readonly displayName: string;
  private readonly callbacks: LiveRtcCallbacks;
  private channel: RealtimeChannel | null = null;
  private localStream: MediaStream | null = null;
  private role: 'idle' | 'host' | 'viewer' = 'idle';
  private activeHostId: string | null = null;
  private activeHostName = '';
  private peers = new Map<string, RTCPeerConnection>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();
  private disposed = false;

  constructor(options: {
    roomId: string;
    selfId: string;
    displayName: string;
    callbacks: LiveRtcCallbacks;
  }) {
    this.roomId = options.roomId;
    this.selfId = options.selfId;
    this.displayName = options.displayName;
    this.callbacks = options.callbacks;
  }

  private emitPeerCount() {
    this.callbacks.onPeerCountChange?.(this.peers.size);
  }

  private ensureChannel(): RealtimeChannel | null {
    if (this.disposed) return null;
    if (!supabase) {
      this.callbacks.onConnectionStateChange?.('unavailable');
      return null;
    }
    if (this.channel) return this.channel;

    const channel = supabase.channel(`unisociety-live-rtc:${this.roomId}`, {
      config: { broadcast: { self: false, ack: false } },
    });

    channel
      .on('broadcast', { event: 'live:viewer-join' }, ({ payload }) => {
        const msg = payload as BroadcastPayload;
        if (!msg?.fromId || msg.fromId === this.selfId) return;
        if (this.role === 'host' && this.localStream) {
          void this.createHostOfferForViewer(msg.fromId);
        }
      })
      .on('broadcast', { event: 'live:host-ready' }, ({ payload }) => {
        const msg = payload as BroadcastPayload;
        if (!msg?.fromId || msg.fromId === this.selfId) return;
        if (this.role === 'viewer') {
          this.activeHostId = msg.fromId;
          this.activeHostName = msg.fromName || this.activeHostName;
          this.sendBroadcast('live:viewer-join', {
            fromId: this.selfId,
            targetId: msg.fromId,
            fromName: this.displayName,
          });
        }
      })
      .on('broadcast', { event: 'live:offer' }, ({ payload }) => {
        const msg = payload as BroadcastPayload;
        if (!msg?.fromId || !msg.sdp || msg.targetId !== this.selfId) return;
        if (this.role === 'viewer') {
          void this.handleIncomingOffer(msg.fromId, msg.fromName || '', msg.sdp);
        }
      })
      .on('broadcast', { event: 'live:answer' }, ({ payload }) => {
        const msg = payload as BroadcastPayload;
        if (!msg?.fromId || !msg.sdp || msg.targetId !== this.selfId) return;
        void this.handleIncomingAnswer(msg.fromId, msg.sdp);
      })
      .on('broadcast', { event: 'live:ice' }, ({ payload }) => {
        const msg = payload as BroadcastPayload;
        if (!msg?.fromId || !msg.candidate || msg.targetId !== this.selfId) return;
        void this.handleIncomingIce(msg.fromId, msg.candidate);
      })
      .on('broadcast', { event: 'live:viewer-leave' }, ({ payload }) => {
        const msg = payload as BroadcastPayload;
        if (!msg?.fromId) return;
        this.closePeer(msg.fromId);
      })
      .on('broadcast', { event: 'live:host-ended' }, ({ payload }) => {
        const msg = payload as BroadcastPayload;
        if (!msg?.fromId) return;
        if (this.role === 'viewer' && (!this.activeHostId || this.activeHostId === msg.fromId)) {
          this.closeAllPeers();
          this.callbacks.onHostEnded?.(msg.fromId);
          this.callbacks.onConnectionStateChange?.('disconnected');
        }
      });

    this.channel = channel;
    channel.subscribe((status) => {
      if (this.disposed) return;
      if (status === 'SUBSCRIBED') {
        if (this.role === 'host') {
          this.sendBroadcast('live:host-ready', {
            fromId: this.selfId,
            fromName: this.displayName,
          });
          this.callbacks.onConnectionStateChange?.('connected');
        } else if (this.role === 'viewer') {
          this.sendBroadcast('live:viewer-join', {
            fromId: this.selfId,
            targetId: this.activeHostId || undefined,
            fromName: this.displayName,
          });
        }
      }
    });

    return channel;
  }

  private sendBroadcast(event: string, payload: BroadcastPayload) {
    if (!this.channel || this.disposed) return;
    void this.channel.send({
      type: 'broadcast',
      event,
      payload,
    });
  }

  private closePeer(peerId: string) {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      try {
        pc.close();
      } catch {
        // ignore close errors
      }
      this.peers.delete(peerId);
      this.pendingIce.delete(peerId);
      this.emitPeerCount();
    }
  }

  private closeAllPeers() {
    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }
  }

  private async flushIceQueue(peerId: string, pc: RTCPeerConnection) {
    const queued = this.pendingIce.get(peerId);
    if (!queued || queued.length === 0) return;
    this.pendingIce.delete(peerId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE candidate errors
      }
    }
  }

  private async createHostOfferForViewer(viewerId: string) {
    if (!this.localStream || this.disposed) return;
    this.closePeer(viewerId);
    const pc = new RTCPeerConnection({ iceServers: LIVE_ICE_SERVERS });
    this.peers.set(viewerId, pc);
    this.emitPeerCount();

    this.localStream.getTracks().forEach((track) => {
      pc.addTrack(track, this.localStream!);
    });

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendBroadcast('live:ice', {
          fromId: this.selfId,
          targetId: viewerId,
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(viewerId);
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.sendBroadcast('live:offer', {
        fromId: this.selfId,
        targetId: viewerId,
        fromName: this.displayName,
        sdp: pc.localDescription?.toJSON() || offer,
      });
    } catch {
      this.closePeer(viewerId);
    }
  }

  private async handleIncomingOffer(hostId: string, hostName: string, sdp: RTCSessionDescriptionInit) {
    if (this.disposed) return;
    this.closeAllPeers();
    this.activeHostId = hostId;
    this.activeHostName = hostName || this.activeHostName;
    this.callbacks.onConnectionStateChange?.('connecting');

    const pc = new RTCPeerConnection({ iceServers: LIVE_ICE_SERVERS });
    this.peers.set(hostId, pc);
    this.emitPeerCount();

    pc.ontrack = (ev) => {
      const remoteStream = ev.streams[0] || new MediaStream([ev.track]);
      this.callbacks.onRemoteStream?.(remoteStream, hostId, this.activeHostName);
      this.callbacks.onConnectionStateChange?.('connected');
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendBroadcast('live:ice', {
          fromId: this.selfId,
          targetId: hostId,
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        this.callbacks.onConnectionStateChange?.('connected');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.callbacks.onConnectionStateChange?.('disconnected');
      }
    };

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await this.flushIceQueue(hostId, pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.sendBroadcast('live:answer', {
        fromId: this.selfId,
        targetId: hostId,
        fromName: this.displayName,
        sdp: pc.localDescription?.toJSON() || answer,
      });
    } catch {
      this.closePeer(hostId);
      this.callbacks.onConnectionStateChange?.('disconnected');
    }
  }

  private async handleIncomingAnswer(peerId: string, sdp: RTCSessionDescriptionInit) {
    const pc = this.peers.get(peerId);
    if (!pc) return;
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await this.flushIceQueue(peerId, pc);
    } catch {
      // ignore invalid remote SDP race
    }
  }

  private async handleIncomingIce(peerId: string, candidate: RTCIceCandidateInit) {
    const pc = this.peers.get(peerId);
    if (!pc || !pc.remoteDescription) {
      const queue = this.pendingIce.get(peerId) ?? [];
      queue.push(candidate);
      this.pendingIce.set(peerId, queue.slice(-40));
      return;
    }
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // ignore late ICE candidate errors
    }
  }

  startAsHost(stream: MediaStream) {
    this.role = 'host';
    this.localStream = stream;
    this.callbacks.onConnectionStateChange?.('connecting');
    const ch = this.ensureChannel();
    if (ch && ch.state === 'joined') {
      this.sendBroadcast('live:host-ready', {
        fromId: this.selfId,
        fromName: this.displayName,
      });
      this.callbacks.onConnectionStateChange?.('connected');
    }
  }

  joinAsViewer(hostId?: string, hostName?: string) {
    this.role = 'viewer';
    this.activeHostId = hostId || null;
    this.activeHostName = hostName || '';
    this.callbacks.onConnectionStateChange?.('connecting');
    const ch = this.ensureChannel();
    if (ch && ch.state === 'joined') {
      this.sendBroadcast('live:viewer-join', {
        fromId: this.selfId,
        targetId: this.activeHostId || undefined,
        fromName: this.displayName,
      });
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.role === 'host') {
      this.sendBroadcast('live:host-ended', { fromId: this.selfId });
    } else if (this.role === 'viewer') {
      this.sendBroadcast('live:viewer-leave', {
        fromId: this.selfId,
        targetId: this.activeHostId || undefined,
      });
    }
    this.localStream = null;
    this.closeAllPeers();
    if (this.channel && supabase) {
      const ch = this.channel;
      this.channel = null;
      void supabase.removeChannel(ch);
    }
    this.role = 'idle';
  }
}
