import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Calendar,
  Camera,
  CameraOff,
  Check,
  Coins,
  Copy,
  Crown,
  Eye,
  Gift,
  Heart,
  Lock,
  Mic,
  MicOff,
  Music2,
  Plus,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smile,
  Sparkles,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  PINK_TIKKY_AVATAR_URL,
  PINK_TIKKY_STICKERS,
  PinkTikkySticker,
  type PinkTikkyPose,
} from '../messenger/PinkTikkySticker';
import {
  INITIAL_MESSENGER_CONTACTS,
  MESSENGER_MESSAGES_KEY,
  formatNowTime,
  loadStoredMessages,
} from '../messenger/messengerTypes';
import { LIVE_SFX_PADS, liveSfxEngine, type LiveSfxId } from './liveSfxEngine';
import {
  COIN_TOPUP_PACKAGES,
  INITIAL_COHOST_CANDIDATES,
  INITIAL_LIVE_SCHEDULE,
  INITIAL_LIVE_VIEWERS,
  LIVE_BEAUTY_FILTERS,
  LIVE_CATEGORIES,
  LIVE_GIFT_CATALOG,
  POPLIVE_REMINDERS_KEY,
  POPLIVE_STORAGE_KEY,
  loadPopLiveWallet,
  loadScheduleReminders,
  type LiveBeautyFilterId,
  type LiveCategoryId,
  type LiveChatComment,
  type LiveGiftItem,
  type LiveGuestSeat,
  type LiveScheduleItem,
  type LiveViewerItem,
  type TopGifterEntry,
} from './liveTypes';
import { RealtimeRoomClient } from '../../utils/realtimeSignaling';
import {
  enterRealTimeSession,
  exitRealTimeSession,
  getAdaptiveRealTimeConstraints,
} from '../../utils/p2pRelayPool';
import { getStoredPiSession, sendPiPayment, subscribePiSession } from '../../utils/piIntegration';
import { updateLiveSystemContext } from '../../utils/liveSystemContext';
import { openLoginModal } from '../EntryChoiceModal';
import { auth } from '../../firebase';
import {
  isRealAccountUid,
  isSupabaseConfigured,
  setSupabaseLiveRoomOffline,
  subscribeSupabaseLiveRooms,
  upsertSupabaseLiveRoom,
  type SupabaseLiveRoomRecord,
} from '../../lib/supabaseClient';
import { SupabaseLiveWebRtcSession } from '../../utils/liveWebRtcSignaling';
import { toYouTubeEmbedUrl } from '../../utils/youtubeResolver';
import { extractYouTubeVideoId } from '../feed/storiesAndClipsData';
const isHumanVerified = (): boolean => false;
import {
  FrameLoopDetector,
  createChallengeTrackerState,
  createLivenessChallengeSequence,
  detectFaceMeshFromVideo,
  evaluateLivenessChallengeFrame,
  getFaceLandmarkerSingleton,
  inspectStreamForVirtualCamera,
  isVerifiedRealPiSession,
  issueLivenessAttestation,
  resolveCreatorTrustTier,
  type ChallengeTrackerState,
  type CreatorTrustTier,
  type LiveHostAttestation,
  type LivenessChallengeStep,
} from '../../utils/faceMeshLivenessEngine';

interface TapBurstParticle {
  id: string;
  x: number;
  y: number;
  kind: 'heart' | 'goldHeart' | 'tikky';
  emoji?: string;
  driftX: number;
  scale: number;
}

interface TapRipple {
  id: string;
  x: number;
  y: number;
}

interface FloatingStageSticker {
  id: string;
  pose: PinkTikkyPose;
  label: string;
  sender: string;
}

interface ActiveGiftBurst {
  id: string;
  gift: LiveGiftItem;
  sender: string;
  comboCount: number;
}

interface PopLiveArenaProps {
  hostName?: string;
  hostUserId?: string;
  isSignedIn?: boolean;
  roomTitle?: string;
  initialCategory?: LiveCategoryId;
  initialViewers?: number;
  onClose?: () => void;
}

const ENTERTAINMENT_SFX_PADS = LIVE_SFX_PADS.filter((pad) => pad.id !== 'pkHorn');

function resolveInitialCategory(raw?: string): LiveCategoryId {
  if (raw === 'chat' || raw === 'music' || raw === 'singing') return raw;
  if (!raw) return 'music';
  const lower = raw.toLowerCase();
  if (lower.includes('ดนตรี') || lower.includes('กีตาร์') || lower.includes('music')) return 'music';
  if (lower.includes('ร้อง') || lower.includes('บันเทิง') || lower.includes('คอนเสิร์ต')) return 'singing';
  return 'chat';
}

export const PopLiveArena: React.FC<PopLiveArenaProps> = ({
  hostName = 'คุณ (PopSocial Host)',
  hostUserId,
  isSignedIn = false,
  roomTitle,
  initialCategory = 'music',
  initialViewers = 428,
  onClose,
}) => {
  // Wallet (persisted in localStorage)
  const initialWallet = useMemo(() => loadPopLiveWallet(), []);
  const [coins, setCoins] = useState<number>(initialWallet.coins);
  const [diamonds, setDiamonds] = useState<number>(initialWallet.diamonds);

  // Room identity & header states (starts standby until Pre-Live 3D Liveness passes or remote stream arrives)
  const [isLiveOn, setIsLiveOn] = useState<boolean>(false);
  const [isFollowingHost, setIsFollowingHost] = useState<boolean>(false);
  const [categoryId, setCategoryId] = useState<LiveCategoryId>(() =>
    resolveInitialCategory(initialCategory)
  );
  const [categoryPickerOpen, setCategoryPickerOpen] = useState<boolean>(false);
  const [viewerCount, setViewerCount] = useState<number>(1);
  const [roomLikes, setRoomLikes] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  // Inclusion-First Tiered Trust (Zero-Custody — NO Escrow)
  const [creatorTrustTier, setCreatorTrustTier] = useState<CreatorTrustTier>(() =>
    resolveCreatorTrustTier(isHumanVerified())
  );
  const [remoteHostTrustTier, setRemoteHostTrustTier] = useState<CreatorTrustTier | null>(null);
  const [dailyRewardClaimed, setDailyRewardClaimed] = useState<boolean>(false);
  const [commerceModalOpen, setCommerceModalOpen] = useState<boolean>(false);

  // Real-time WebSocket + WebRTC Live Broadcast State
  const [remoteHostStream, setRemoteHostStream] = useState<MediaStream | null>(null);
  const [remoteHostName, setRemoteHostName] = useState<string>('');
  const [piPaying, setPiPaying] = useState<boolean>(false);
  const realtimeRef = useRef<RealtimeRoomClient | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());

  // Camera, Mic & Beauty Filter (Strictly On-Demand — NEVER requested automatically)
  const [cameraOn, setCameraOn] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [micMuted, setMicMuted] = useState<boolean>(false);
  const [sfxMuted, setSfxMuted] = useState<boolean>(false);
  const [beautyFilter, setBeautyFilter] = useState<LiveBeautyFilterId>('pearlPink');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Supabase Realtime `live_rooms` + Zero-Cost WebRTC Broadcast + YouTube Live Embed
  const [liveRooms, setLiveRooms] = useState<SupabaseLiveRoomRecord[]>([]);
  const [activeRoom, setActiveRoom] = useState<SupabaseLiveRoomRecord | null>(null);
  const [hostStreamMode, setHostStreamMode] = useState<'webrtc' | 'youtube'>('webrtc');
  const [youtubeLiveInput, setYoutubeLiveInput] = useState<string>('');
  const [activeYoutubeEmbedUrl, setActiveYoutubeEmbedUrl] = useState<string>('');
  const [rtcStatus, setRtcStatus] = useState<'idle' | 'connecting' | 'connected' | 'disconnected' | 'unavailable'>('idle');
  const [rtcPeerCount, setRtcPeerCount] = useState<number>(0);
  const [startingLive, setStartingLive] = useState<boolean>(false);
  const liveRtcRef = useRef<SupabaseLiveWebRtcSession | null>(null);
  const activeHostRoomIdRef = useRef<string | null>(null);
  const viewerPeerIdRef = useRef<string>(
    `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
  );

  const effectiveIsSignedIn = Boolean(
    isSignedIn ||
      auth.currentUser?.uid ||
      (() => {
        const s = getStoredPiSession();
        return Boolean(s?.verified && !s.isFallback);
      })()
  );

  const effectiveHostUid = useMemo(() => {
    const pi = getStoredPiSession();
    if (pi?.verified && !pi.isFallback && isRealAccountUid(pi.uid)) return pi.uid;
    if (auth.currentUser?.uid && isRealAccountUid(auth.currentUser.uid)) return auth.currentUser.uid;
    if (isRealAccountUid(hostUserId)) return hostUserId;
    return viewerPeerIdRef.current;
  }, [hostUserId]);

  // Pre-Live 3D Head-Turn Liveness & In-Live Anti-Rerun Monitor (Zero-PII on-device)
  const [livenessGateMode, setLivenessGateMode] = useState<'none' | 'prelive' | 'ping'>('none');
  const [livenessSteps, setLivenessSteps] = useState<LivenessChallengeStep[]>([]);
  const [livenessStepIdx, setLivenessStepIdx] = useState<number>(0);
  const [livenessProgress, setLivenessProgress] = useState<number>(0);
  const [livenessHint, setLivenessHint] = useState<string>('');
  const [livenessReason, setLivenessReason] = useState<string>('');
  const [livenessLoadingModel, setLivenessLoadingModel] = useState<boolean>(false);
  const [livenessCountdownSec, setLivenessCountdownSec] = useState<number>(12);
  const [antiRerunStatus, setAntiRerunStatus] = useState<'standby' | 'protected' | 'alert'>('standby');
  const [activeAttestation, setActiveAttestation] = useState<LiveHostAttestation | null>(null);

  const livenessVideoRef = useRef<HTMLVideoElement | null>(null);
  const pendingStreamRef = useRef<MediaStream | null>(null);
  const pendingDeviceMetaRef = useRef<{ deviceId: string; deviceLabel: string }>({
    deviceId: '',
    deviceLabel: '',
  });
  const livenessRafRef = useRef<number | null>(null);
  const livenessTrackerRef = useRef<ChallengeTrackerState | null>(null);
  const livenessStepsRef = useRef<LivenessChallengeStep[]>([]);
  const livenessModeRef = useRef<'none' | 'prelive' | 'ping'>('none');
  const frameLoopDetectorRef = useRef<FrameLoopDetector | null>(null);
  const loopMonitorIntervalRef = useRef<number | null>(null);
  const periodicPingTimerRef = useRef<number | null>(null);

  // Multi-Guest Co-Host Mode (Solo = 0 guests, 2-slot = 1 guest, 4-slot = 2-3 guests)
  const [guestCandidates] = useState<LiveGuestSeat[]>(INITIAL_COHOST_CANDIDATES);
  const [activeGuestIds, setActiveGuestIds] = useState<string[]>([]);
  const [mutedGuestIds, setMutedGuestIds] = useState<string[]>([]);
  const [speakingGuestIdx, setSpeakingGuestIdx] = useState<number>(0);

  // Viewers & Top Gifters
  const [viewersList, setViewersList] = useState<LiveViewerItem[]>(INITIAL_LIVE_VIEWERS);
  const [topGifters, setTopGifters] = useState<TopGifterEntry[]>([
    { name: 'น้องข้าวหอม', initials: 'ขห', coins: 189, role: 'VIP' },
    { name: 'พี่มาร์ค', initials: 'มค', coins: 110, role: '🎸 Fan' },
    { name: 'เนเน่', initials: 'นน', coins: 65, role: 'Lv.24' },
  ]);

  // Live Schedule
  const [scheduleItems, setScheduleItems] = useState<LiveScheduleItem[]>(INITIAL_LIVE_SCHEDULE);
  const [remindedIds, setRemindedIds] = useState<string[]>(() => loadScheduleReminders());
  const [newScheduleTitle, setNewScheduleTitle] = useState<string>('');
  const [newScheduleTime, setNewScheduleTime] = useState<string>('21:00 น.');

  // Overlays & Modals
  const [activePanel, setActivePanel] = useState<
    'none' | 'gifts' | 'cohost' | 'viewers' | 'schedule' | 'share' | 'sfx' | 'stickers' | 'filter'
  >('none');

  // Top-Up Modal (Triggered automatically when coins are insufficient, or manually)
  const [topUpModalOpen, setTopUpModalOpen] = useState<boolean>(false);
  const [pendingGiftAfterTopUp, setPendingGiftAfterTopUp] = useState<LiveGiftItem | null>(null);
  const [selectedTopUpCoins, setSelectedTopUpCoins] = useState<number>(50);

  // Share to PopSocial Messenger state
  const [shareSearch, setShareSearch] = useState<string>('');
  const [sharedFriendIds, setSharedFriendIds] = useState<string[]>([]);
  const [linkCopied, setLinkCopied] = useState<boolean>(false);

  // Live Chat
  const [chatInput, setChatInput] = useState<string>('');
  const [comments, setComments] = useState<LiveChatComment[]>([
    {
      id: 'c_sys_1',
      user: 'ระบบ PopLive',
      text: 'ยินดีต้อนรับสู่ห้องไลฟ์สด! แตะหน้าจอส่งหัวใจรัวๆ หรือชวนเพื่อนขึ้นไลฟ์ร่วมได้สูงสุด 4 จอ 💗✨',
      isSystem: true,
    },
    {
      id: 'c_init_1',
      user: 'น้องข้าวหอม',
      badge: 'VIP',
      text: 'มาทันไลฟ์พอดีเลยค่ะ บรรยากาศน่ารักมาก 🎶💖',
    },
    {
      id: 'c_init_2',
      user: 'พี่มาร์ค',
      badge: '🎸 Fan',
      text: 'พร้อมแจมกีตาร์สดทุกเมื่อ กดเชิญขึ้นไลฟ์ร่วมได้เลยครับ!',
    },
  ]);

  // Tap-to-Like Burst at exact (x, y) coordinates + Combo
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [tapParticles, setTapParticles] = useState<TapBurstParticle[]>([]);
  const [tapRipples, setTapRipples] = useState<TapRipple[]>([]);
  const [tapCombo, setTapCombo] = useState<number>(0);
  const tapComboTimerRef = useRef<number | null>(null);

  // Center-screen Gift Burst & Living Stage Sticker
  const [giftBurst, setGiftBurst] = useState<ActiveGiftBurst | null>(null);
  const lastGiftIdRef = useRef<string | null>(null);
  const giftComboRef = useRef<number>(0);
  const giftBurstTimerRef = useRef<number | null>(null);
  const [stageSticker, setStageSticker] = useState<FloatingStageSticker | null>(null);
  const [toastMessage, setToastMessage] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const activeCategory = useMemo(
    () => LIVE_CATEGORIES.find((c) => c.id === categoryId) ?? LIVE_CATEGORIES[0],
    [categoryId]
  );

  const activeBeauty = useMemo(
    () => LIVE_BEAUTY_FILTERS.find((f) => f.id === beautyFilter) ?? LIVE_BEAUTY_FILTERS[0],
    [beautyFilter]
  );

  const activeGuests = useMemo(
    () =>
      activeGuestIds
        .map((id) => guestCandidates.find((g) => g.id === id))
        .filter((g): g is LiveGuestSeat => Boolean(g)),
    [activeGuestIds, guestCandidates]
  );

  const totalOnStage = 1 + activeGuests.length; // 1 = Solo, 2 = 2-slot, 3-4 = 4-slot 2x2 grid

  const messengerFriends = useMemo(() => {
    const q = shareSearch.trim().toLowerCase();
    return INITIAL_MESSENGER_CONTACTS.filter((c) => {
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.role.toLowerCase().includes(q);
    });
  }, [shareSearch]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(''), 3200);
  };

  // Keep Creator Trust Tier synced with real Pi SDK session (strictly excluding fallback outside Pi Browser)
  useEffect(() => {
    const syncTier = () => {
      setCreatorTrustTier(resolveCreatorTrustTier(isHumanVerified()));
    };
    syncTier();
    return subscribePiSession(() => syncTier());
  }, []);

  // Persist wallet
  useEffect(() => {
    try {
      localStorage.setItem(POPLIVE_STORAGE_KEY, JSON.stringify({ coins, diamonds }));
    } catch {
      // ignore storage quota errors
    }
  }, [coins, diamonds]);

  // Persist schedule reminders
  useEffect(() => {
    try {
      localStorage.setItem(POPLIVE_REMINDERS_KEY, JSON.stringify(remindedIds));
    } catch {
      // ignore
    }
  }, [remindedIds]);

  useEffect(() => {
    liveSfxEngine.muted = sfxMuted;
  }, [sfxMuted]);

  // Register Real-Time Low-Latency Priority Session in P2P Relay Pool & sync Pink Tikky Live Context
  useEffect(() => {
    const rtSessionId = enterRealTimeSession('live', `poplive_${categoryId}`);
    return () => {
      exitRealTimeSession(rtSessionId);
      updateLiveSystemContext({
        isLiveActive: false,
        liveRoomTitle: '',
        liveViewerCount: 0,
        liveWebRtcPeers: 0,
      });
    };
  }, [categoryId]);

  useEffect(() => {
    updateLiveSystemContext({
      isLiveActive: isLiveOn,
      liveRoomTitle: roomTitle || `${activeCategory.label} สด · ${hostName}`,
      liveViewerCount: viewerCount,
      liveCategory: categoryId,
      liveWebRtcPeers: cameraOn || remoteHostStream ? Math.max(1, viewerCount - 1) : 0,
    });
  }, [isLiveOn, roomTitle, activeCategory.label, hostName, viewerCount, categoryId, cameraOn, remoteHostStream]);

  // Real-Time WebSocket Room + WebRTC Live Stream Signaling (replaces fake viewer/comment bots!)
  useEffect(() => {
    const liveRoomId = `poplive:${categoryId}`;
    const client = new RealtimeRoomClient({
      roomId: liveRoomId,
      displayName: hostName,
      role: 'viewer',
      roomTitle: roomTitle || `${activeCategory.label} สด · ${hostName}`,
      category: categoryId,
      callbacks: {
        onRoomJoined: ({ peers, viewerCount: count, chatHistory, liveState, selfPeerId }) => {
          setViewerCount(Math.max(1, count));
          setRoomLikes(liveState.likes || 0);
          if (liveState.hostTrustTier) {
            setRemoteHostTrustTier(liveState.hostTrustTier);
          }
          setViewersList(
            peers.map((p, idx) => ({
              id: p.peerId,
              name: p.peerId === selfPeerId ? `${p.displayName} (คุณ)` : p.displayName,
              initials: p.displayName.slice(0, 2) || 'US',
              avatarGradient: idx % 2 === 0 ? 'from-[#FF85CE] to-[#D4AF37]' : 'from-[#0E4D34] to-[#10B981]',
              badge: p.role === 'host' ? '👑 HOST' : 'LIVE',
              status: p.role === 'host' ? 'กำลังไลฟ์สด' : 'กำลังรับชมสด',
              giftedCoins: 0,
            }))
          );
          if (chatHistory.length > 0) {
            const hydrated: LiveChatComment[] = [];
            for (const entry of chatHistory) {
              if (seenMsgIdsRef.current.has(entry.id)) continue;
              seenMsgIdsRef.current.add(entry.id);
              hydrated.push({
                id: entry.id,
                user: entry.fromPeerId === selfPeerId ? 'คุณ' : entry.senderName,
                badge: entry.kind === 'gift' ? '🎁 ของขวัญ' : 'LIVE',
                text: entry.text,
                isGift: entry.kind === 'gift',
                isSystem: entry.kind === 'system',
              });
            }
            if (hydrated.length > 0) {
              setComments((prev) => [...prev.slice(-20), ...hydrated].slice(-40));
            }
          }
          // If a remote host is already broadcasting in this room, request their real WebRTC video+audio stream!
          if (liveState.isLive && liveState.hostPeerId && liveState.hostPeerId !== selfPeerId) {
            setIsLiveOn(true);
            client.requestLiveStreamFromHost(liveState.hostPeerId);
          }
        },
        onPeersUpdated: (peers, count) => {
          const selfId = client.getSelfPeerId();
          setViewerCount(Math.max(1, count));
          setViewersList(
            peers.map((p, idx) => ({
              id: p.peerId,
              name: p.peerId === selfId ? `${p.displayName} (คุณ)` : p.displayName,
              initials: p.displayName.slice(0, 2) || 'US',
              avatarGradient: idx % 2 === 0 ? 'from-[#FF85CE] to-[#D4AF37]' : 'from-[#0E4D34] to-[#10B981]',
              badge: p.role === 'host' ? '👑 HOST' : 'LIVE',
              status: p.role === 'host' ? 'กำลังไลฟ์สด' : 'กำลังรับชมสด',
              giftedCoins: 0,
            }))
          );
        },
        onChatMessage: (entry) => {
          if (seenMsgIdsRef.current.has(entry.id)) return;
          seenMsgIdsRef.current.add(entry.id);
          const isMe = entry.fromPeerId === client.getSelfPeerId();
          setComments((prev) => [
            ...prev.slice(-34),
            {
              id: entry.id,
              user: isMe ? 'คุณ' : entry.senderName,
              badge: entry.kind === 'gift' ? '🎁 Pi' : 'LIVE',
              text: entry.text,
              isGift: entry.kind === 'gift',
              isSystem: entry.kind === 'system',
            },
          ]);
        },
        onLiveState: (state) => {
          if (typeof state.viewerCount === 'number') {
            setViewerCount(Math.max(1, state.viewerCount));
          }
          if (state.hostTrustTier) {
            setRemoteHostTrustTier(state.hostTrustTier);
          }
          const selfId = client.getSelfPeerId();
          if (state.isLive && state.hostPeerId && state.hostPeerId !== selfId) {
            setRemoteHostName(state.hostName || 'โฮสต์ไลฟ์สด');
            setIsLiveOn(true);
            client.requestLiveStreamFromHost(state.hostPeerId);
          } else if (!state.isLive && state.hostPeerId === null) {
            setRemoteHostStream(null);
            setRemoteHostName('');
            setRemoteHostTrustTier(null);
            if (!streamRef.current) {
              setIsLiveOn(false);
            }
            if (state.stopReason) {
              setComments((prev) => [
                ...prev.slice(-34),
                {
                  id: `sys_stop_${Date.now()}`,
                  user: 'ระบบ PopLive Anti-Rerun',
                  text: `🛡️ ยุติการถ่ายทอดสด: ${state.stopReason}`,
                  isSystem: true,
                },
              ]);
              showToast(`🛡️ ${state.stopReason}`);
            }
          }
        },
        onLiveRejected: (reason) => {
          if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
          }
          if (videoRef.current) videoRef.current.srcObject = null;
          setCameraOn(false);
          setIsLiveOn(false);
          setAntiRerunStatus('alert');
          setCameraError(reason);
          showToast(`🛡️ เซิร์ฟเวอร์ปฏิเสธการขึ้นไลฟ์: ${reason}`);
        },
        onLiveLike: (evt) => {
          setRoomLikes(evt.totalLikes);
        },
        onLiveGift: (evt) => {
          if (evt.fromPeerId === client.getSelfPeerId()) return;
          const catalogGift =
            LIVE_GIFT_CATALOG.find((g) => g.id === evt.giftId) ?? LIVE_GIFT_CATALOG[0];
          setDiamonds((prev) => prev + Math.max(0, evt.giftCoins));
          liveSfxEngine.play(catalogGift.tier === 'mega' ? 'megaGift' : 'giftPop');
          setGiftBurst({
            id: `gb_remote_${evt.timestamp}`,
            gift: catalogGift,
            sender: evt.senderName,
            comboCount: 1,
          });
          setComments((prev) => [
            ...prev.slice(-34),
            {
              id: `gift_remote_${evt.timestamp}_${Math.random().toString(36).slice(2, 5)}`,
              user: evt.senderName,
              badge: evt.verifiedPi ? '💎 Pi KYC' : '🎁 กิจกรรมในแอป',
              text: `ส่ง ${evt.giftName} ${catalogGift.icon} (${evt.giftCoins.toLocaleString()} เหรียญ)`,
              isGift: true,
            },
          ]);
        },
        onRemoteStream: (_peerId, stream, displayName) => {
          setRemoteHostStream(stream);
          setIsLiveOn(true);
          if (displayName) setRemoteHostName(displayName);
        },
        onRemoteStreamEnded: () => {
          setRemoteHostStream(null);
          setRemoteHostName('');
          if (!streamRef.current) setIsLiveOn(false);
        },
      },
    });

    realtimeRef.current = client;
    client.connect();

    return () => {
      client.dispose();
      if (realtimeRef.current === client) {
        realtimeRef.current = null;
      }
      setRemoteHostStream(null);
    };
  }, [categoryId, hostName, roomTitle, activeCategory.label]);

  // Attach remote host WebRTC stream to viewer <video> element
  useEffect(() => {
    if (remoteVideoRef.current && remoteHostStream) {
      remoteVideoRef.current.srcObject = remoteHostStream;
      void remoteVideoRef.current.play().catch(() => {});
    }
  }, [remoteHostStream]);

  // Real mic mute sync on local broadcast audio track
  useEffect(() => {
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !micMuted;
      });
    }
  }, [micMuted]);

  // Live elapsed timer only (no fake random viewers or bot comments)
  useEffect(() => {
    if (!isLiveOn) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      setSpeakingGuestIdx((prev) => (prev + 1) % 4);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isLiveOn]);

  // Keep chat scrolled to newest message
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [comments]);

  const clearLivenessLoop = () => {
    if (livenessRafRef.current !== null) {
      window.cancelAnimationFrame(livenessRafRef.current);
      livenessRafRef.current = null;
    }
  };

  const stopAntiRerunMonitors = () => {
    if (loopMonitorIntervalRef.current !== null) {
      window.clearInterval(loopMonitorIntervalRef.current);
      loopMonitorIntervalRef.current = null;
    }
    if (periodicPingTimerRef.current !== null) {
      window.clearTimeout(periodicPingTimerRef.current);
      periodicPingTimerRef.current = null;
    }
    frameLoopDetectorRef.current?.dispose();
    frameLoopDetectorRef.current = null;
  };

  const cancelPreLiveGate = (toastMsg?: string) => {
    clearLivenessLoop();
    if (pendingStreamRef.current) {
      pendingStreamRef.current.getTracks().forEach((t) => t.stop());
      pendingStreamRef.current = null;
    }
    if (livenessVideoRef.current) {
      livenessVideoRef.current.srcObject = null;
    }
    livenessModeRef.current = 'none';
    setLivenessGateMode('none');
    setLivenessLoadingModel(false);
    setLivenessReason('');
    if (toastMsg) showToast(toastMsg);
  };

  const stopLiveBroadcastWithAlert = (reason: string, notifyRoom = true) => {
    clearLivenessLoop();
    stopAntiRerunMonitors();
    livenessModeRef.current = 'none';
    setLivenessGateMode('none');
    setLivenessLoadingModel(false);
    if (pendingStreamRef.current) {
      pendingStreamRef.current.getTracks().forEach((t) => t.stop());
      pendingStreamRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    if (liveRtcRef.current) {
      liveRtcRef.current.dispose();
      liveRtcRef.current = null;
    }
    const ownedRoomId = activeHostRoomIdRef.current;
    if (ownedRoomId) {
      activeHostRoomIdRef.current = null;
      void setSupabaseLiveRoomOffline(ownedRoomId);
    }
    setActiveRoom(null);
    setActiveYoutubeEmbedUrl('');
    setRtcStatus('idle');
    setRtcPeerCount(0);
    setCameraOn(false);
    setIsLiveOn(false);
    setActiveAttestation(null);
    setAntiRerunStatus(notifyRoom ? 'alert' : 'standby');
    setCameraError(notifyRoom ? reason : '');
    realtimeRef.current?.setLocalStream(null);
    realtimeRef.current?.publishLiveState(false, undefined, undefined, null, notifyRoom ? reason : undefined);
    if (notifyRoom) {
      const msg = `🛡️ หยุดถ่ายทอดสดอัตโนมัติ: ${reason}`;
      realtimeRef.current?.sendChatMessage(msg, 'system');
      setComments((prev) => [
        ...prev.slice(-34),
        {
          id: `anti_rerun_${Date.now()}`,
          user: 'ระบบ PopLive Anti-Rerun',
          text: msg,
          isSystem: true,
        },
      ]);
      showToast(msg);
    } else {
      showToast(reason);
    }
  };

  const startLivenessGate = async (
    mode: 'prelive' | 'ping',
    targetStream: MediaStream,
    reasonText = ''
  ) => {
    clearLivenessLoop();
    const steps = createLivenessChallengeSequence(mode);
    const tracker = createChallengeTrackerState();
    livenessStepsRef.current = steps;
    livenessTrackerRef.current = tracker;
    livenessModeRef.current = mode;

    setLivenessSteps(steps);
    setLivenessStepIdx(0);
    setLivenessProgress(0);
    setLivenessReason(reasonText);
    setLivenessCountdownSec(Math.ceil((steps[0]?.timeoutMs ?? 12000) / 1000));
    setLivenessHint(
      mode === 'prelive'
        ? `กำลังโหลด AI 3 มิติ (Zero-PII) เพื่อยืนยันตัวตนก่อนขึ้นไลฟ์...`
        : `⚡ กรุณาทำท่า "${steps[0]?.labelTh}" เพื่อยืนยันว่ากำลังไลฟ์สดจริง`
    );
    setLivenessLoadingModel(true);
    setLivenessGateMode(mode);

    if (mode === 'prelive') {
      window.setTimeout(() => {
        if (livenessVideoRef.current && pendingStreamRef.current === targetStream) {
          livenessVideoRef.current.srcObject = targetStream;
          void livenessVideoRef.current.play().catch(() => {});
        }
      }, 60);
    }

    let landmarker;
    try {
      landmarker = await getFaceLandmarkerSingleton();
    } catch {
      if (mode === 'prelive') {
        cancelPreLiveGate('ไม่สามารถโหลด MediaPipe 3D ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
      } else {
        stopLiveBroadcastWithAlert('ไม่สามารถตรวจสอบใบหน้าสดระหว่างไลฟ์ได้ (MediaPipe โหลดไม่สำเร็จ)');
      }
      return;
    }

    if (livenessModeRef.current !== mode) return;
    setLivenessLoadingModel(false);
    tracker.stepStartedAt = Date.now();
    setLivenessHint(`ท่าที่ 1/${steps.length}: ${steps[0]?.hintTh ?? ''}`);

    let lastEvalAt = 0;
    const runLoop = (nowPerf: number) => {
      if (livenessModeRef.current !== mode) return;
      if (nowPerf - lastEvalAt >= 75) {
        lastEvalAt = nowPerf;
        const vid = mode === 'prelive' ? livenessVideoRef.current : videoRef.current;
        if (vid && vid.readyState >= 2 && vid.videoWidth > 0) {
          const analysis = detectFaceMeshFromVideo(landmarker, vid);
          const nowMs = Date.now();
          const activeStep = steps[tracker.stepIndex];
          if (activeStep) {
            const rem = Math.max(0, Math.ceil((activeStep.timeoutMs - (nowMs - tracker.stepStartedAt)) / 1000));
            setLivenessCountdownSec(rem);
          }

          const outcome = evaluateLivenessChallengeFrame(analysis, steps, tracker, nowMs);
          setLivenessProgress(outcome.progressPct);
          setLivenessStepIdx(Math.min(outcome.currentStepIndex, steps.length - 1));
          setLivenessHint(outcome.hintTh);

          if (outcome.status === 'step_completed') {
            liveSfxEngine.play('sparkle');
          } else if (outcome.status === 'all_passed') {
            clearLivenessLoop();
            const meta = pendingDeviceMetaRef.current;
            void issueLivenessAttestation({
              mode,
              challengesPassed: tracker.completedTypes,
              parallaxScore: outcome.avgParallaxScore,
              deviceId: meta.deviceId,
              deviceLabel: meta.deviceLabel,
            }).then((attestation) => {
              if (livenessModeRef.current !== mode) return;
              livenessModeRef.current = 'none';
              setLivenessGateMode('none');
              setLivenessReason('');
              setActiveAttestation(attestation);
              setCreatorTrustTier(attestation.trustTier);
              setAntiRerunStatus('protected');
              liveSfxEngine.play('fanfare');

              if (mode === 'prelive') {
                // Bind the EXACT verified camera stream directly to WebRTC broadcast (no camera swap!)
                const verifiedStream = pendingStreamRef.current;
                pendingStreamRef.current = null;
                if (!verifiedStream) return;
                streamRef.current = verifiedStream;
                setCameraOn(true);
                setIsLiveOn(true);
                setCameraError('');
                realtimeRef.current?.setLocalStream(verifiedStream);
                realtimeRef.current?.publishLiveState(true, displayRoomTitle, categoryId, attestation);
                void realtimeRef.current?.connectToAllPeers();
                window.setTimeout(() => {
                  if (videoRef.current) {
                    videoRef.current.srcObject = verifiedStream;
                    void videoRef.current.play().catch(() => {});
                  }
                }, 60);
                showToast(
                  attestation.trustTier === 'pi_kyc_verified'
                    ? '💎 ผ่านสแกน 3 มิติ + Pi KYC Verified! กำลังถ่ายทอดสด WebRTC แล้ว 🔴'
                    : '✨ ผ่านสแกน 3 มิติแล้ว! ขึ้นไลฟ์และรับของขวัญกิจกรรมได้ทันที (ระบบ Anti-Rerun ทำงาน) 🔴'
                );
              } else {
                // Renewed In-Live Ping attestation seamlessly without dropping viewers
                frameLoopDetectorRef.current?.reset();
                realtimeRef.current?.publishLiveState(true, displayRoomTitle, categoryId, attestation);
                showToast('✅ ยืนยันความสดสำเร็จ! ถ่ายทอดสดต่อได้อย่างปลอดภัย 🛡️');
              }
            });
            return;
          } else if (outcome.status === 'timeout' || outcome.status === 'spoof_flat_2d') {
            clearLivenessLoop();
            if (mode === 'prelive') {
              setCameraError(outcome.hintTh);
              cancelPreLiveGate(outcome.hintTh);
            } else {
              stopLiveBroadcastWithAlert(
                outcome.status === 'spoof_flat_2d'
                  ? 'ตรวจพบความลึกใบหน้า 3 มิติผิดปกติระหว่างไลฟ์ (อาจเป็นภาพแบน/หน้าจอรีรัน)'
                  : 'หมดเวลายืนยันตัวตนสดระหว่างไลฟ์ (Quick Liveness Ping) — ป้องกันคลิปรีรัน'
              );
            }
            return;
          }
        }
      }
      livenessRafRef.current = window.requestAnimationFrame(runLoop);
    };

    livenessRafRef.current = window.requestAnimationFrame(runLoop);
  };

  // In-Live Anti-Rerun Monitor: track-end guard, devicechange Virtual Camera guard,
  // 64-bit Perceptual dHash FrameLoopDetector (every 2s), and randomized Quick Liveness Ping
  useEffect(() => {
    if (!cameraOn || !isLiveOn || !streamRef.current) {
      stopAntiRerunMonitors();
      return;
    }

    const activeStream = streamRef.current;
    const videoTrack = activeStream.getVideoTracks()[0];
    const detector = new FrameLoopDetector();
    frameLoopDetectorRef.current = detector;

    const handleTrackEnded = () => {
      stopLiveBroadcastWithAlert('สัญญาณกล้องถูกตัดหรือเปลี่ยนแหล่งที่มาขณะถ่ายทอดสด');
    };
    videoTrack?.addEventListener('ended', handleTrackEnded);

    const handleDeviceChange = () => {
      void inspectStreamForVirtualCamera(streamRef.current).then((check) => {
        if (!check.allowed) {
          stopLiveBroadcastWithAlert(
            check.reason || 'ตรวจพบการสลับเป็นกล้องเสมือน/OBS ระหว่างถ่ายทอดสด'
          );
        }
      });
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    // Note: Keep real track-end & virtual-camera checks active without forcing
    // background MediaPipe CDN pings that can interrupt On-Demand WebRTC streams.

    return () => {
      videoTrack?.removeEventListener('ended', handleTrackEnded);
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      stopAntiRerunMonitors();
    };
  }, [cameraOn, isLiveOn]);

  // Attach local camera stream whenever <video> mounts after cameraOn flips true
  useEffect(() => {
    if (cameraOn && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [cameraOn]);

  // Subscribe to real-time active `live_rooms` (only when PopLiveArena is open; never calls camera/mic)
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    return subscribeSupabaseLiveRooms((rows) => {
      setLiveRooms(rows);
    });
  }, []);

  // Cleanup camera stream, WebRTC signaling, live_rooms status, MediaPipe loops & timers on unmount / pagehide
  useEffect(() => {
    const cleanupLiveResources = () => {
      clearLivenessLoop();
      stopAntiRerunMonitors();
      if (pendingStreamRef.current) {
        pendingStreamRef.current.getTracks().forEach((t) => t.stop());
        pendingStreamRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (liveRtcRef.current) {
        liveRtcRef.current.dispose();
        liveRtcRef.current = null;
      }
      if (activeHostRoomIdRef.current) {
        const roomIdToClose = activeHostRoomIdRef.current;
        activeHostRoomIdRef.current = null;
        void setSupabaseLiveRoomOffline(roomIdToClose);
      }
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (tapComboTimerRef.current) window.clearTimeout(tapComboTimerRef.current);
      if (giftBurstTimerRef.current) window.clearTimeout(giftBurstTimerRef.current);
    };
    window.addEventListener('pagehide', cleanupLiveResources);
    return () => {
      window.removeEventListener('pagehide', cleanupLiveResources);
      cleanupLiveResources();
    };
  }, []);

  const stopAnyLiveSession = (msg = 'ปิดไลฟ์สดเรียบร้อยแล้ว (ปิดกล้องและไมค์ทันที)') => {
    stopLiveBroadcastWithAlert(msg, false);
  };

  const handleJoinLiveRoom = (room: SupabaseLiveRoomRecord) => {
    if (activeHostRoomIdRef.current) {
      stopAnyLiveSession('สลับออกจากห้องไลฟ์ของคุณเพื่อเข้าชมห้องอื่นแล้ว');
    }
    if (liveRtcRef.current) {
      liveRtcRef.current.dispose();
      liveRtcRef.current = null;
    }
    setRemoteHostStream(null);
    setActiveRoom(room);
    setRemoteHostName(room.host_name || 'โฮสต์ไลฟ์สด');
    setIsLiveOn(true);
    setCameraError('');

    if (room.stream_mode === 'youtube' && room.youtube_url) {
      const embedUrl = toYouTubeEmbedUrl(room.youtube_url);
      setActiveYoutubeEmbedUrl(embedUrl);
      setRtcStatus('idle');
      showToast(`กำลังรับชม YouTube Live: ${room.title}`);
      return;
    }

    setActiveYoutubeEmbedUrl('');
    const rtc = new SupabaseLiveWebRtcSession({
      roomId: room.id,
      selfId: viewerPeerIdRef.current,
      displayName: hostName,
      callbacks: {
        onRemoteStream: (stream, _hostId, hName) => {
          setRemoteHostStream(stream);
          setIsLiveOn(true);
          if (hName) setRemoteHostName(hName);
        },
        onHostEnded: () => {
          setRemoteHostStream(null);
          setActiveRoom(null);
          setIsLiveOn(false);
          showToast('โฮสต์ยุติการไลฟ์สดแล้ว');
        },
        onPeerCountChange: (count) => setRtcPeerCount(count),
        onConnectionStateChange: (state) => setRtcStatus(state),
      },
    });
    liveRtcRef.current = rtc;
    rtc.joinAsViewer(room.host_id, room.host_name || 'โฮสต์ไลฟ์สด');
    showToast(`กำลังเชื่อมต่อภาพสด WebRTC จาก ${room.host_name || 'โฮสต์'}...`);
  };

  const startYoutubeLiveBroadcast = async () => {
    if (!effectiveIsSignedIn) {
      openLoginModal('กรุณาเข้าสู่ระบบด้วย Pi Network หรือบัญชี Google ก่อนเริ่มไลฟ์สดนะคะ');
      return;
    }
    const videoId = extractYouTubeVideoId(youtubeLiveInput);
    if (!videoId) {
      setCameraError('กรุณาวางลิงก์ YouTube Live ที่ถูกต้อง (เช่น youtube.com/live/... หรือ youtu.be/...)');
      showToast('ลิงก์ YouTube Live ไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
      return;
    }
    const embedUrl = toYouTubeEmbedUrl(videoId);
    const roomId = `yt_${effectiveHostUid}_${categoryId}`;
    setCameraError('');
    setActiveYoutubeEmbedUrl(embedUrl);
    setIsLiveOn(true);
    setCameraOn(false);
    activeHostRoomIdRef.current = roomId;
    const roomRecord: SupabaseLiveRoomRecord = {
      id: roomId,
      host_id: effectiveHostUid,
      host_name: hostName,
      title: displayRoomTitle,
      category: categoryId,
      stream_mode: 'youtube',
      youtube_url: embedUrl,
      is_live: true,
      viewer_count: Math.max(1, viewerCount),
    };
    setActiveRoom(roomRecord);
    if (isSupabaseConfigured()) {
      await upsertSupabaseLiveRoom(roomRecord);
    }
    showToast('เริ่มไลฟ์สดผ่าน YouTube Live Embed แล้ว 🔴 (รองรับผู้ชมจำนวนมาก)');
  };

  const toggleRealCamera = async () => {
    if (livenessGateMode === 'prelive') {
      cancelPreLiveGate('ปิดโหมดเตรียมถ่ายทอดสดแล้ว');
      return;
    }
    if (cameraOn || (activeHostRoomIdRef.current && activeYoutubeEmbedUrl)) {
      stopAnyLiveSession('ปิดไลฟ์สดแล้ว — ปิดกล้อง/ไมค์ และอัปเดตสถานะห้องออฟไลน์เรียบร้อย');
      return;
    }
    if (!effectiveIsSignedIn) {
      openLoginModal('กรุณาเข้าสู่ระบบด้วย Pi Network หรือบัญชี Google ก่อนเริ่มไลฟ์สดนะคะ');
      return;
    }
    if (hostStreamMode === 'youtube') {
      await startYoutubeLiveBroadcast();
      return;
    }
    if (startingLive) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง/ไมค์แบบสด (WebRTC)');
      showToast('เบราว์เซอร์ไม่รองรับ getUserMedia');
      return;
    }

    setStartingLive(true);
    setCameraError('');
    try {
      // Strictly ON-DEMAND: called ONLY inside this click handler after login check
      const constraints = getAdaptiveRealTimeConstraints('live');
      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      mediaStream.getAudioTracks().forEach((t) => {
        t.enabled = !micMuted;
      });
      streamRef.current = mediaStream;
      setCameraOn(true);
      setIsLiveOn(true);
      setActiveYoutubeEmbedUrl('');
      setElapsedSec(0);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        void videoRef.current.play().catch(() => {});
      }

      const roomId = `rtc_${effectiveHostUid}_${categoryId}`;
      activeHostRoomIdRef.current = roomId;
      const roomRecord: SupabaseLiveRoomRecord = {
        id: roomId,
        host_id: effectiveHostUid,
        host_name: hostName,
        title: displayRoomTitle,
        category: categoryId,
        stream_mode: 'webrtc',
        youtube_url: null,
        is_live: true,
        viewer_count: Math.max(1, viewerCount),
      };
      setActiveRoom(roomRecord);

      if (isSupabaseConfigured()) {
        void upsertSupabaseLiveRoom(roomRecord);
      }

      if (liveRtcRef.current) {
        liveRtcRef.current.dispose();
      }
      const rtc = new SupabaseLiveWebRtcSession({
        roomId,
        selfId: effectiveHostUid,
        displayName: hostName,
        callbacks: {
          onPeerCountChange: (count) => {
            setRtcPeerCount(count);
            setViewerCount(Math.max(1, count + 1));
          },
          onConnectionStateChange: (state) => setRtcStatus(state),
        },
      });
      liveRtcRef.current = rtc;
      rtc.startAsHost(mediaStream);

      realtimeRef.current?.setLocalStream(mediaStream);
      realtimeRef.current?.publishLiveState(true, displayRoomTitle, categoryId, null);
      showToast('เริ่มไลฟ์สด WebRTC แล้ว 🔴 (ต้นทุนศูนย์ผ่าน Supabase Realtime)');
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'ไม่ได้รับอนุญาตให้ใช้กล้อง/ไมค์ กรุณากดอนุญาตในเบราว์เซอร์เพื่อเริ่มไลฟ์ค่ะ'
          : 'ไม่สามารถเปิดกล้อง/ไมค์ได้ กรุณาตรวจสอบอุปกรณ์แล้วลองใหม่';
      setCameraError(msg);
      showToast(msg);
    } finally {
      setStartingLive(false);
    }
  };

  // Exact (x, y) Tap-to-Like Screen Burst (Pastel-Pink & Metallic-Gold Hearts + Mini Pink Tikky icons)
  const triggerTapBurstAt = (x: number, y: number) => {
    setRoomLikes((prev) => prev + 1);
    realtimeRef.current?.sendLiveLike(1);
    liveSfxEngine.play('heartTap');

    setTapCombo((prev) => prev + 1);
    if (tapComboTimerRef.current) window.clearTimeout(tapComboTimerRef.current);
    tapComboTimerRef.current = window.setTimeout(() => setTapCombo(0), 1400);

    const rippleId = `rip_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setTapRipples((prev) => [...prev.slice(-8), { id: rippleId, x, y }]);
    window.setTimeout(() => {
      setTapRipples((prev) => prev.filter((r) => r.id !== rippleId));
    }, 520);

    const pinkGoldHearts = ['💗', '💖', '💛', '✨', '💕'];
    const batch: TapBurstParticle[] = [0, 1, 2, 3].map((idx) => {
      const isTikky = idx === 1;
      const isGold = idx === 2;
      return {
        id: `tp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        x: x + (Math.random() * 24 - 12),
        y: y + (Math.random() * 14 - 7),
        kind: isTikky ? 'tikky' : isGold ? 'goldHeart' : 'heart',
        emoji: isGold
          ? '💛'
          : pinkGoldHearts[Math.floor(Math.random() * pinkGoldHearts.length)],
        driftX: Math.round((Math.random() - 0.5) * 90),
        scale: isTikky ? 1 : 0.85 + Math.random() * 0.45,
      };
    });

    setTapParticles((prev) => [...prev.slice(-28), ...batch]);
    const ids = new Set(batch.map((b) => b.id));
    window.setTimeout(() => {
      setTapParticles((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 1150);
  };

  const handleStageTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = Math.max(24, Math.min(rect.width - 24, e.clientX - rect.left));
    const y = Math.max(48, Math.min(rect.height - 48, e.clientY - rect.top));
    triggerTapBurstAt(x, y);
  };

  // Multi-Guest Invite / Remove (Up to 3 guests + Host = 4 total on stage)
  const handleToggleGuest = (guest: LiveGuestSeat) => {
    const exists = activeGuestIds.includes(guest.id);
    if (exists) {
      setActiveGuestIds((prev) => prev.filter((id) => id !== guest.id));
      setMutedGuestIds((prev) => prev.filter((id) => id !== guest.id));
      setComments((prev) => [
        ...prev.slice(-34),
        {
          id: `g_rem_${Date.now()}`,
          user: 'ระบบ PopLive',
          text: `${guest.name} ลงจากเวทีไลฟ์ร่วมแล้ว`,
          isSystem: true,
        },
      ]);
      showToast(`เชิญ ${guest.name} ลงจากเวทีแล้ว`);
      return;
    }

    if (activeGuestIds.length >= 3) {
      showToast('ครบสูงสุด 4 จอ (โฮสต์ + เพื่อน 3 คน) แล้ว');
      return;
    }

    setActiveGuestIds((prev) => [...prev, guest.id]);
    liveSfxEngine.play('sparkle');
    setComments((prev) => [
      ...prev.slice(-34),
      {
        id: `g_add_${Date.now()}`,
        user: 'ระบบ PopLive',
        text: `🎉 ${guest.name} (${guest.badge}) ขึ้นไลฟ์ร่วมบนเวทีแล้ว!`,
        isSystem: true,
      },
    ]);
    showToast(`เชิญ ${guest.name} ขึ้นไลฟ์ร่วมสำเร็จ! (${activeGuestIds.length + 2}/4 จอ)`);
  };

  const handleResetToSolo = () => {
    setActiveGuestIds([]);
    setMutedGuestIds([]);
    showToast('สลับกลับสู่โหมดไลฟ์เดี่ยว (Solo Mode) แล้ว');
  };

  const toggleGuestMute = (guestId: string, guestName: string) => {
    setMutedGuestIds((prev) => {
      const nextMuted = !prev.includes(guestId);
      showToast(nextMuted ? `ปิดไมค์ของ ${guestName}` : `เปิดไมค์ของ ${guestName}`);
      return nextMuted ? [...prev, guestId] : prev.filter((id) => id !== guestId);
    });
  };

  // Send Gift with Automatic Coin Balance Check -> Top-Up Modal if insufficient
  const handleSendGift = (gift: LiveGiftItem) => {
    if (coins < gift.coins) {
      liveSfxEngine.play('bell');
      setPendingGiftAfterTopUp(gift);
      const shortfall = gift.coins - coins;
      const suggestedPkg =
        COIN_TOPUP_PACKAGES.find((p) => p.coins >= shortfall)?.coins ?? 139;
      setSelectedTopUpCoins(suggestedPkg);
      setTopUpModalOpen(true);
      return;
    }

    // Sufficient coins -> deduct, animate center-screen gift burst, update leaderboard & chat
    setCoins((prev) => prev - gift.coins);
    setDiamonds((prev) => prev + gift.coins);
    setRoomLikes((prev) => prev + Math.max(5, Math.round(gift.coins / 2)));

    if (lastGiftIdRef.current === gift.id) {
      giftComboRef.current += 1;
    } else {
      lastGiftIdRef.current = gift.id;
      giftComboRef.current = 1;
    }

    if (gift.tier === 'mega') {
      liveSfxEngine.play('megaGift');
    } else if (gift.tier === 'mid') {
      liveSfxEngine.play('loveChime');
    } else {
      liveSfxEngine.play('giftPop');
    }

    setGiftBurst({
      id: `gb_${Date.now()}`,
      gift,
      sender: 'คุณ',
      comboCount: giftComboRef.current,
    });
    if (giftBurstTimerRef.current) window.clearTimeout(giftBurstTimerRef.current);
    giftBurstTimerRef.current = window.setTimeout(
      () => {
        setGiftBurst(null);
        lastGiftIdRef.current = null;
        giftComboRef.current = 0;
      },
      gift.tier === 'mega' ? 3600 : 2500
    );

    // Update Top Gifters & Viewers list
    setTopGifters((prev) => {
      const existing = prev.find((g) => g.name === 'คุณ');
      const next = existing
        ? prev.map((g) => (g.name === 'คุณ' ? { ...g, coins: g.coins + gift.coins } : g))
        : [...prev, { name: 'คุณ', initials: 'คุณ', coins: gift.coins, role: '⭐ Supporter' }];
      return [...next].sort((a, b) => b.coins - a.coins).slice(0, 6);
    });

    setViewersList((prev) => {
      const hasMe = prev.some((v) => v.id === 'v_me');
      if (hasMe) {
        return prev.map((v) =>
          v.id === 'v_me'
            ? {
                ...v,
                giftedCoins: v.giftedCoins + gift.coins,
                status: `เพิ่งส่ง ${gift.name} ${gift.icon}`,
              }
            : v
        );
      }
      return [
        {
          id: 'v_me',
          name: 'คุณ (ผู้ชม)',
          initials: 'คุณ',
          avatarGradient: 'from-[#FF85CE] to-[#D4AF37]',
          badge: '⭐ VIP',
          status: `เพิ่งส่ง ${gift.name} ${gift.icon}`,
          giftedCoins: gift.coins,
        },
        ...prev,
      ];
    });

    // Announce immediately in Live Chat & broadcast real gift event over WebSocket
    const realPi = isVerifiedRealPiSession();
    setComments((prev) => [
      ...prev.slice(-34),
      {
        id: `gift_msg_${Date.now()}`,
        user: 'คุณ',
        badge: realPi ? '💎 Pi P2P' : '🎁 กิจกรรมในแอป',
        text: `ส่ง ${gift.name} ${gift.icon} (${gift.coins.toLocaleString()} เหรียญ) x${giftComboRef.current}`,
        stickerPose: gift.usePinkTikky,
        isGift: true,
      },
    ]);
    realtimeRef.current?.sendLiveGift({
      giftId: gift.id,
      giftName: gift.name,
      giftCoins: gift.coins,
      verifiedPi: realPi,
    });

    showToast(`ส่ง ${gift.name} ${gift.icon} สำเร็จ! (-${gift.coins} เหรียญ)`);
  };

  // Inclusion-First In-App Utility Activity Points Claim (NO Escrow, NO Pi Custody — for community gifts & perks)
  const handleClaimInAppActivityCoins = () => {
    if (dailyRewardClaimed) {
      showToast('รับเหรียญกิจกรรมในแอปของรอบนี้แล้ว กลับมาสนุกกันต่อได้เลย ✨');
      return;
    }
    setDailyRewardClaimed(true);
    setCoins((prev) => prev + 25);
    liveSfxEngine.play('sparkle');
    showToast('🎁 รับ +25 เหรียญกิจกรรมในแอปฟรี! ส่งของขวัญ/การ์ดดิจิทัลให้ครีเอเตอร์ได้เลย (Zero-Custody)');
  };

  // Real Zero-Custody Pi Payment Top-Up (calls Pi SDK + /api/pi/approve & /api/pi/complete — NEVER fakes coins)
  const handleConfirmTopUp = async () => {
    if (piPaying) return;
    if (!isVerifiedRealPiSession()) {
      showToast(
        '💎 การเติมเหรียญด้วย Pi P2P ต้องยืนยัน Pi KYC ใน Pi Browser — ผู้รอ KYC รับเหรียญกิจกรรมในแอปฟรีด้านบนได้ทันที!'
      );
      return;
    }
    const added = selectedTopUpCoins;
    const piAmount = Number((added / 100).toFixed(4));
    setPiPaying(true);
    showToast(`กำลังเชื่อมต่อ Pi Wallet (${piAmount} π) แบบ Zero-Custody...`);
    try {
      const result = await sendPiPayment(
        piAmount,
        `PopLive Coin Pack (${added} Coins)`,
        {
          type: 'poplive_coin_topup',
          coins: added,
          categoryId,
        }
      );

      if (!result.ok) {
        showToast(result.error || 'ไม่สามารถยืนยันการชำระเงิน Pi ได้ — ไม่มีการเพิ่มเหรียญจำลอง');
        return;
      }

      setCoins((prev) => prev + added);
      liveSfxEngine.play('fanfare');
      setTopUpModalOpen(false);
      setActivePanel('gifts');

      const giftHint = pendingGiftAfterTopUp
        ? ` พร้อมส่ง "${pendingGiftAfterTopUp.name}" แล้ว!`
        : '';
      showToast(
        `✅ ยืนยันธุรกรรม Pi สำเร็จ (+${added.toLocaleString()} เหรียญ${result.txid ? ` · TX ${result.txid.slice(0, 8)}...` : ''})!${giftHint}`
      );
      setPendingGiftAfterTopUp(null);
    } finally {
      setPiPaying(false);
    }
  };

  // Send Live Chat Comment (broadcasts live over WebSocket to all devices in this room)
  const handleSendComment = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    const msgId = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    seenMsgIdsRef.current.add(msgId);
    setComments((prev) => [
      ...prev.slice(-34),
      {
        id: msgId,
        user: 'คุณ',
        badge: 'LIVE',
        text: trimmed,
      },
    ]);
    realtimeRef.current?.sendChatMessage(trimmed, 'text', undefined, msgId);
    setChatInput('');
  };

  // Send Living Pink Tikky Sticker
  const handleSendLivingSticker = (pose: PinkTikkyPose, label: string) => {
    liveSfxEngine.play('boing');
    const st: FloatingStageSticker = {
      id: `st_${Date.now()}`,
      pose,
      label,
      sender: 'คุณ',
    };
    setStageSticker(st);
    setComments((prev) => [
      ...prev.slice(-34),
      {
        id: `cm_st_${Date.now()}`,
        user: 'คุณ',
        badge: '🐯 3D',
        stickerPose: pose,
        stickerLabel: label,
      },
    ]);
    window.setTimeout(() => {
      setStageSticker((curr) => (curr?.id === st.id ? null : curr));
    }, 2800);
    setActivePanel('none');
  };

  // Trigger Live SFX Pad
  const handleTriggerSfx = (id: LiveSfxId, label: string, icon: string) => {
    liveSfxEngine.play(id);
    setComments((prev) => [
      ...prev.slice(-34),
      {
        id: `sfx_${Date.now()}`,
        user: 'เอฟเฟกต์เสียง',
        text: `${icon} กดเล่นเสียง "${label}" สดทั้งห้อง!`,
        isSystem: true,
      },
    ]);
    showToast(`🔊 เล่นเสียง ${icon} ${label}`);
  };

  // Toggle Follow Host
  const handleToggleFollow = () => {
    setIsFollowingHost((prev) => {
      const next = !prev;
      if (next) {
        liveSfxEngine.play('loveChime');
        showToast(`ติดตาม ${hostName} แล้ว! จะแจ้งเตือนเมื่อขึ้นไลฟ์ครั้งถัดไป 💗`);
      } else {
        showToast(`เลิกติดตาม ${hostName} แล้ว`);
      }
      return next;
    });
  };

  // Toggle Live Schedule Reminder
  const handleToggleScheduleReminder = (item: LiveScheduleItem) => {
    setRemindedIds((prev) => {
      const exists = prev.includes(item.id);
      const next = exists ? prev.filter((id) => id !== item.id) : [...prev, item.id];
      showToast(
        exists
          ? `ยกเลิกแจ้งเตือนไลฟ์ "${item.title}"`
          : `🔔 ตั้งแจ้งเตือนไลฟ์ ${item.dayLabel} ${item.time} แล้ว!`
      );
      if (!exists) liveSfxEngine.play('bell');
      return next;
    });
  };

  const handleAddSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newScheduleTitle.trim();
    if (!title) return;
    const newItem: LiveScheduleItem = {
      id: `sch_${Date.now()}`,
      dayLabel: 'กำหนดการใหม่',
      time: newScheduleTime || '20:00 น.',
      title,
      category: categoryId,
      coHosts: `จัดโดย ${hostName}`,
    };
    setScheduleItems((prev) => [newItem, ...prev]);
    setRemindedIds((prev) => [...prev, newItem.id]);
    setNewScheduleTitle('');
    liveSfxEngine.play('sparkle');
    showToast(`เพิ่มกำหนดการไลฟ์ "${title}" เรียบร้อย!`);
  };

  // Share to PopSocial Messenger Friend (writes real shared_post into localStorage)
  const handleShareToFriend = (friendId: string, friendName: string) => {
    const liveTitle = roomTitle || `${activeCategory.icon} ${activeCategory.label} สดกับ ${hostName}`;
    try {
      const existing = loadStoredMessages();
      const chatThread = existing[friendId] ?? [];
      const updated = {
        ...existing,
        [friendId]: [
          ...chatThread,
          {
            id: `live_share_${Date.now()}`,
            sender: 'me' as const,
            senderName: 'คุณ',
            kind: 'shared_post' as const,
            text: `🔴 ชวนมาดูไลฟ์สด PopLive ด้วยกัน!`,
            sharedPost: {
              postId: `poplive_${Date.now()}`,
              authorName: `${hostName} (🔴 LIVE)`,
              excerpt: `${liveTitle} · ผู้ชม ${viewerCount.toLocaleString()} คน · แตะเข้าร่วมไลฟ์สดได้เลย!`,
            },
            timestamp: formatNowTime(),
          },
        ],
      };
      localStorage.setItem(MESSENGER_MESSAGES_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage error
    }
    setSharedFriendIds((prev) => (prev.includes(friendId) ? prev : [...prev, friendId]));
    liveSfxEngine.play('sparkle');
    showToast(`ส่งคำเชิญไลฟ์สดให้ ${friendName} ใน PopSocial Messenger แล้ว! 💌`);
  };

  // Copy Live Room Link
  const handleCopyLiveLink = async () => {
    const shareUrl = `${window.location.origin}/?poplive=${encodeURIComponent(hostName)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const el = document.createElement('textarea');
      el.value = shareUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setLinkCopied(true);
    liveSfxEngine.play('bell');
    showToast('คัดลอกลิงก์ห้องไลฟ์สดเรียบร้อยแล้ว 🔗✨');
    window.setTimeout(() => setLinkCopied(false), 2400);
  };

  const formattedTime = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(
    elapsedSec % 60
  ).padStart(2, '0')}`;

  const displayRoomTitle =
    roomTitle || `${activeCategory.icon} ${activeCategory.label} สด · ${hostName}`;

  const renderHostVisual = (compact: boolean) => (
    <div className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#0E4D34] via-[#123828] to-[#081A12]">
      {activeYoutubeEmbedUrl ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative w-full h-full bg-black"
        >
          <iframe
            src={activeYoutubeEmbedUrl}
            title={activeRoom?.title || displayRoomTitle}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
          />
          <div className="absolute top-20 left-3 px-2.5 py-1 rounded-full bg-black/65 border border-rose-400/60 text-[10px] font-bold text-rose-100 pointer-events-none">
            🔴 YouTube Live Embed · {activeRoom?.host_name || hostName}
          </div>
        </div>
      ) : cameraOn ? (
        <div className="relative w-full h-full">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ filter: activeBeauty.cssFilter }}
            className="w-full h-full object-cover scale-x-[-1]"
          />
          <div className="absolute top-20 left-3 px-2.5 py-1 rounded-full bg-black/60 border border-emerald-400/60 text-[10px] font-bold text-emerald-200 pointer-events-none">
            🔴 ไลฟ์สด WebRTC ({rtcStatus === 'connected' ? `เชื่อมต่อแล้ว · ผู้ชม P2P ${rtcPeerCount}` : 'กำลังเตรียมสัญญาณ'})
          </div>
        </div>
      ) : remoteHostStream ? (
        <div className="relative w-full h-full">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            style={{ filter: activeBeauty.cssFilter }}
            className="w-full h-full object-cover"
          />
          <div className="absolute top-20 left-3 px-2.5 py-1 rounded-full bg-black/55 border border-emerald-400/50 text-[10px] font-bold text-emerald-200 pointer-events-none">
            🔴 รับชมภาพสด WebRTC · {remoteHostName || hostName}
          </div>
        </div>
      ) : (
        <div
          style={{ filter: activeBeauty.cssFilter }}
          className="w-full h-full flex flex-col items-center justify-center p-4 relative"
        >
          {/* Ambient stage spotlights */}
          <div className="absolute -top-12 -left-10 w-52 h-52 rounded-full bg-[#FF85CE]/20 blur-3xl pointer-events-none" />
          <div className="absolute bottom-8 -right-10 w-56 h-56 rounded-full bg-[#D4AF37]/20 blur-3xl pointer-events-none" />

          {/* Animated musical waves / host aura */}
          <div className="relative flex flex-col items-center w-full max-w-[300px]">
            <div className="relative">
              <div className="absolute -inset-3 rounded-full bg-gradient-to-tr from-[#FF85CE]/35 via-[#D4AF37]/30 to-emerald-400/25 blur-md animate-pulse" />
              <div
                className={`relative rounded-full p-1 bg-gradient-to-br from-[#FF85CE] via-[#F6D87E] to-[#D4AF37] shadow-2xl ${
                  compact ? 'w-20 h-20' : 'w-28 h-28 sm:w-32 sm:h-32'
                }`}
              >
                <div className="w-full h-full rounded-full bg-[#0D2E20] flex items-center justify-center overflow-hidden">
                  <PinkTikkySticker
                    pose={categoryId === 'music' ? 'dance' : categoryId === 'singing' ? 'cheer' : 'hi'}
                    size={compact ? 72 : 108}
                  />
                </div>
              </div>
            </div>

            {!compact && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mt-3 text-center w-full space-y-2"
              >
                <p className="text-sm sm:text-base font-extrabold text-white drop-shadow">
                  {displayRoomTitle}
                </p>
                <p className="text-[11px] text-[#FFE4F2]/90 font-medium">
                  {activeCategory.subtitle}
                </p>

                {/* Stream Mode Selector (WebRTC Free P2P vs YouTube Live Embed) */}
                <div className="inline-flex p-1 rounded-full bg-black/45 border border-white/15 gap-1">
                  <button
                    type="button"
                    onClick={() => setHostStreamMode('webrtc')}
                    className={`px-3 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
                      hostStreamMode === 'webrtc'
                        ? 'bg-[#D4AF37] text-[#102E21]'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    กล้องสด WebRTC
                  </button>
                  <button
                    type="button"
                    onClick={() => setHostStreamMode('youtube')}
                    className={`px-3 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
                      hostStreamMode === 'youtube'
                        ? 'bg-rose-500 text-white'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    YouTube Live
                  </button>
                </div>

                {hostStreamMode === 'youtube' && (
                  <input
                    type="url"
                    value={youtubeLiveInput}
                    onChange={(e) => setYoutubeLiveInput(e.target.value)}
                    placeholder="วางลิงก์ YouTube Live (เช่น youtu.be/...)"
                    className="w-full h-9 px-3 rounded-xl bg-black/50 border border-white/25 text-xs text-white placeholder:text-white/55 focus:outline-none focus:border-[#F6D87E]"
                  />
                )}

                <div>
                  <button
                    type="button"
                    disabled={startingLive}
                    onClick={() => void toggleRealCamera()}
                    className="px-4 py-2 rounded-full bg-gradient-to-r from-[#FF85CE] via-[#F6D87E] to-[#D4AF37] hover:brightness-105 disabled:opacity-60 text-[#102E21] text-xs font-black shadow-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>
                      {startingLive
                        ? 'กำลังเปิดกล้อง/ไมค์...'
                        : hostStreamMode === 'youtube'
                          ? 'เริ่มไลฟ์สด (YouTube Embed)'
                          : 'เริ่มไลฟ์สด'}
                    </span>
                  </button>
                  <p className="mt-1.5 text-[10px] text-emerald-100/80">
                    {hostStreamMode === 'youtube'
                      ? 'เหมาะสำหรับไลฟ์ที่มีผู้ชมจำนวนมาก (ไม่ต้องใช้กล้องเว็บ)'
                      : 'ขอสิทธิ์กล้อง/ไมค์เฉพาะตอนกดปุ่มเริ่มไลฟ์เท่านั้น (Zero-Cost WebRTC)'}
                  </p>
                </div>

                {/* Real-time Active Live Rooms Directory */}
                {liveRooms.length > 0 && (
                  <div className="pt-2 border-t border-white/15 space-y-1.5 text-left">
                    <p className="text-[10.5px] font-extrabold text-[#F6D87E] text-center">
                      🔴 ห้องไลฟ์สดที่กำลังออกอากาศ ({liveRooms.length})
                    </p>
                    <div className="max-h-[112px] overflow-y-auto space-y-1 pr-0.5">
                      {liveRooms.slice(0, 6).map((room) => (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => handleJoinLiveRoom(room)}
                          className="w-full px-2.5 py-1.5 rounded-xl bg-black/45 hover:bg-black/65 border border-[#D4AF37]/40 flex items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold text-white truncate">{room.title}</p>
                            <p className="text-[9.5px] text-emerald-200/85 truncate">
                              {room.host_name || 'โฮสต์'} · {room.stream_mode === 'youtube' ? 'YouTube Live' : 'WebRTC P2P'}
                            </p>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[9.5px] font-black">
                            รับชม
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Host badge inside Multi-Guest grid */}
      {compact && (
        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
          <span className="px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-xs text-[10px] font-bold text-[#F6D87E] border border-[#D4AF37]/40 truncate">
            👑 {hostName} (โฮสต์)
          </span>
          <span className="px-1.5 py-0.5 rounded-full bg-[#0E4D34]/90 text-[9.5px] font-bold text-white">
            {micMuted ? '🔇' : '🎙️'}
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div className="w-full max-w-[460px] mx-auto rounded-[28px] overflow-hidden border-2 border-[#D4AF37] bg-[#071A12] text-white shadow-[0_24px_70px_rgba(0,0,0,0.65)] relative select-none">
      {/* Custom Keyframes for exact (x, y) Tap-to-Like bursts & gift showcase */}
      <style>{`
        @keyframes popliveFloatBurst {
          0% { transform: translate(-50%, -50%) scale(0.45) rotate(0deg); opacity: 1; }
          30% { opacity: 1; }
          100% { transform: translate(calc(-50% + var(--drift-x, 0px)), -195px) scale(1.18) rotate(14deg); opacity: 0; }
        }
        @keyframes popliveRipple {
          0% { transform: translate(-50%, -50%) scale(0.35); opacity: 0.9; }
          100% { transform: translate(-50%, -50%) scale(2.1); opacity: 0; }
        }
        @keyframes popliveGiftPop {
          0% { transform: scale(0.55) translateY(20px); opacity: 0; }
          18% { transform: scale(1.06) translateY(0); opacity: 1; }
          82% { transform: scale(1) translateY(0); opacity: 1; }
          100% { transform: scale(0.92) translateY(-14px); opacity: 0; }
        }
      `}</style>

      {/* ==================== MAIN INTERACTIVE VERTICAL LIVE STAGE ==================== */}
      <div
        ref={stageRef}
        onClick={handleStageTap}
        className="relative w-full h-[680px] sm:h-[720px] max-h-[86vh] overflow-hidden bg-[#081A12] cursor-pointer"
      >
        {/* STAGE LAYOUT: Solo (1) OR Multi-Guest 2-slot (2) OR Multi-Guest 4-slot 2x2 Grid (3-4) */}
        {totalOnStage === 1 ? (
          <div className="w-full h-full">{renderHostVisual(false)}</div>
        ) : totalOnStage === 2 ? (
          <div className="w-full h-full grid grid-cols-2 gap-[2px] bg-[#D4AF37]/40 pt-[108px] pb-[155px]">
            <div className="relative h-full overflow-hidden rounded-l-2xl border border-[#D4AF37]/40">
              {renderHostVisual(true)}
            </div>
            {activeGuests.map((guest, idx) => {
              const isGuestMuted = mutedGuestIds.includes(guest.id);
              const isSpeaking = !isGuestMuted && speakingGuestIdx % 2 === idx % 2;
              return (
                <div
                  key={guest.id}
                  className={`relative h-full overflow-hidden rounded-r-2xl bg-gradient-to-b from-[#1A3C2E] to-[#0B1E16] border transition ${
                    isSpeaking ? 'border-[#FF85CE] shadow-[inset_0_0_24px_rgba(255,133,206,0.3)]' : 'border-[#D4AF37]/40'
                  } flex flex-col items-center justify-center p-3`}
                >
                  {/* Guest top-right controls */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-2 right-2 flex items-center gap-1 z-10"
                  >
                    <button
                      type="button"
                      onClick={() => toggleGuestMute(guest.id, guest.name)}
                      className="w-7 h-7 rounded-full bg-black/55 hover:bg-black/75 flex items-center justify-center text-white cursor-pointer"
                      aria-label={isGuestMuted ? 'เปิดไมค์แขกรับเชิญ' : 'ปิดไมค์แขกรับเชิญ'}
                    >
                      {isGuestMuted ? <MicOff className="w-3.5 h-3.5 text-rose-300" /> : <Mic className="w-3.5 h-3.5 text-emerald-300" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleGuest(guest)}
                      className="w-7 h-7 rounded-full bg-rose-500/85 hover:bg-rose-500 flex items-center justify-center text-white cursor-pointer"
                      aria-label={`เชิญ ${guest.name} ลงจากเวที`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div
                    className={`w-20 h-20 rounded-full bg-gradient-to-br ${guest.avatarGradient} p-[3px] shadow-xl ${
                      isSpeaking ? 'ring-4 ring-[#FF85CE]/65' : ''
                    }`}
                  >
                    <div className="w-full h-full rounded-full bg-[#0E2F21] flex items-center justify-center overflow-hidden">
                      {guest.isAI ? (
                        <PinkTikkySticker pose="cheer" size={72} />
                      ) : (
                        <span className="text-xl font-extrabold text-white">{guest.initials}</span>
                      )}
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs font-extrabold text-white text-center truncate max-w-full">
                    {guest.name}
                  </p>
                  <span className="mt-1 px-2 py-0.5 rounded-full bg-white/12 text-[10px] font-bold text-[#F6D87E]">
                    {guest.badge}
                  </span>
                  <p className="mt-1 text-[10px] text-emerald-100/80 text-center line-clamp-1">
                    {isGuestMuted ? '🔇 ปิดไมค์ชั่วคราว' : guest.instrumentOrVibe}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          /* 4-Slot 2x2 Grid (Host + 2 or 3 Co-Hosts) */
          <div className="w-full h-full grid grid-cols-2 grid-rows-2 gap-[3px] bg-[#0B2218] px-2 pt-[108px] pb-[155px]">
            <div className="relative h-full overflow-hidden rounded-2xl border border-[#D4AF37]/55">
              {renderHostVisual(true)}
            </div>
            {activeGuests.map((guest, idx) => {
              const isGuestMuted = mutedGuestIds.includes(guest.id);
              const isSpeaking = !isGuestMuted && speakingGuestIdx % 3 === idx % 3;
              return (
                <div
                  key={guest.id}
                  className={`relative h-full overflow-hidden rounded-2xl bg-gradient-to-b from-[#173D2D] to-[#0A1F16] border transition ${
                    isSpeaking ? 'border-[#FF85CE] shadow-[inset_0_0_20px_rgba(255,133,206,0.3)]' : 'border-white/15'
                  } flex flex-col items-center justify-center p-2`}
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10"
                  >
                    <button
                      type="button"
                      onClick={() => toggleGuestMute(guest.id, guest.name)}
                      className="w-6 h-6 rounded-full bg-black/55 hover:bg-black/75 flex items-center justify-center text-white cursor-pointer"
                      aria-label={isGuestMuted ? 'เปิดไมค์' : 'ปิดไมค์'}
                    >
                      {isGuestMuted ? <MicOff className="w-3 h-3 text-rose-300" /> : <Mic className="w-3 h-3 text-emerald-300" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleGuest(guest)}
                      className="w-6 h-6 rounded-full bg-rose-500/85 hover:bg-rose-500 flex items-center justify-center text-white cursor-pointer"
                      aria-label={`เชิญ ${guest.name} ลง`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>

                  <div
                    className={`w-14 h-14 rounded-full bg-gradient-to-br ${guest.avatarGradient} p-[2px] shadow-lg ${
                      isSpeaking ? 'ring-3 ring-[#FF85CE]/70' : ''
                    }`}
                  >
                    <div className="w-full h-full rounded-full bg-[#0E2F21] flex items-center justify-center overflow-hidden">
                      {guest.isAI ? (
                        <PinkTikkySticker pose="dance" size={50} />
                      ) : (
                        <span className="text-sm font-extrabold text-white">{guest.initials}</span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1.5 text-[11px] font-extrabold text-white truncate max-w-[92%]">
                    {guest.name}
                  </p>
                  <span className="text-[9.5px] font-bold text-[#F6D87E] truncate max-w-[92%]">
                    {guest.badge}
                  </span>
                </div>
              );
            })}

            {/* Open 4th Slot invite button when 3 people are on stage */}
            {totalOnStage === 3 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActivePanel('cohost');
                }}
                className="h-full rounded-2xl border-2 border-dashed border-[#FF85CE]/45 bg-[#0E3323]/65 hover:bg-[#134632]/85 flex flex-col items-center justify-center gap-1.5 text-[#FFE4F2] transition cursor-pointer"
              >
                <div className="w-11 h-11 rounded-full bg-[#FF85CE]/20 border border-[#FF85CE]/60 flex items-center justify-center">
                  <UserPlus className="w-5 h-5 text-[#FF85CE]" />
                </div>
                <span className="text-xs font-extrabold">+ เชิญเพื่อนขึ้นจอที่ 4</span>
                <span className="text-[10px] text-white/70">คุยเล่น / แจมดนตรีสด</span>
              </button>
            )}
          </div>
        )}

        {/* ==================== EXACT (X, Y) TAP-TO-LIKE BURST LAYER ==================== */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-20">
          {tapRipples.map((r) => (
            <span
              key={r.id}
              style={{
                left: `${r.x}px`,
                top: `${r.y}px`,
                animation: 'popliveRipple 0.52s ease-out forwards',
              }}
              className="absolute w-12 h-12 rounded-full border-2 border-[#FF85CE]/80 bg-[#F6D87E]/15"
            />
          ))}

          {tapParticles.map((p) => (
            <div
              key={p.id}
              style={
                {
                  left: `${p.x}px`,
                  top: `${p.y}px`,
                  '--drift-x': `${p.driftX}px`,
                  animation: 'popliveFloatBurst 1.1s cubic-bezier(0.2, 0.85, 0.35, 1) forwards',
                } as React.CSSProperties
              }
              className="absolute"
            >
              {p.kind === 'tikky' ? (
                <div className="w-8 h-8 rounded-full p-[1.5px] bg-gradient-to-br from-[#FF85CE] to-[#D4AF37] shadow-lg overflow-hidden">
                  <img
                    src={PINK_TIKKY_AVATAR_URL}
                    alt="Pink Tikky"
                    className="w-full h-full rounded-full object-cover bg-[#FFE9F4]"
                  />
                </div>
              ) : (
                <span
                  style={{ fontSize: `${Math.round(24 * p.scale)}px` }}
                  className="drop-shadow-[0_3px_10px_rgba(255,133,206,0.65)]"
                >
                  {p.emoji}
                </span>
              )}
            </div>
          ))}
        </div>

        {/* TAP COMBO FLOATING BADGE */}
        {tapCombo >= 3 && (
          <div className="pointer-events-none absolute top-28 right-14 z-25 px-3 py-1 rounded-full bg-gradient-to-r from-[#FF85CE] to-[#D4AF37] text-[#102E21] text-xs font-black shadow-lg animate-bounce">
            💗 หัวใจรัว x{tapCombo}
          </div>
        )}

        {/* ==================== TOP HEADER BAR ==================== */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-0 left-0 right-0 z-30 p-3 bg-gradient-to-b from-black/80 via-black/45 to-transparent space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            {/* TOP-LEFT: Host Profile Pill + Follow Button */}
            <div className="flex items-center gap-2 min-w-0 bg-black/50 backdrop-blur-md border border-white/15 rounded-full pl-1.5 pr-2 py-1">
              <div className="relative shrink-0">
                <div className="w-9 h-9 rounded-full p-[2px] bg-gradient-to-br from-[#FF85CE] to-[#D4AF37]">
                  <img
                    src={PINK_TIKKY_AVATAR_URL}
                    alt={hostName}
                    className="w-full h-full rounded-full object-cover bg-[#FFE9F4]"
                  />
                </div>
                <span
                  className={`absolute -bottom-0.5 -right-0.5 px-1 rounded text-[8px] font-black text-white leading-tight ${
                    isLiveOn ? 'bg-[#E04F54]' : 'bg-emerald-700'
                  }`}
                >
                  {isLiveOn ? 'LIVE' : 'READY'}
                </span>
              </div>

              <div className="min-w-0">
                <p className="text-[12px] font-extrabold text-white truncate max-w-[112px] sm:max-w-[130px] leading-tight">
                  {hostName}
                </p>
                <div className="flex items-center gap-1 text-[10px] font-bold text-[#FFD5EC] tabular-nums">
                  <Heart className="w-2.5 h-2.5 fill-[#FF85CE] text-[#FF85CE]" />
                  <span>{roomLikes.toLocaleString()}</span>
                  <span className="text-white/50">·</span>
                  <span className="text-[#F6D87E]">{formattedTime}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleToggleFollow}
                className={`shrink-0 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold transition cursor-pointer ${
                  isFollowingHost
                    ? 'bg-emerald-500/25 border border-emerald-300/60 text-emerald-100'
                    : 'bg-gradient-to-r from-[#FF85CE] to-[#E04F82] text-white shadow-sm hover:brightness-105'
                }`}
              >
                {isFollowingHost ? '✓ กำลังติดตาม' : '+ ติดตาม'}
              </button>
            </div>

            {/* TOP-RIGHT: Live Viewer Count + Schedule + Close */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActivePanel(activePanel === 'viewers' ? 'none' : 'viewers')}
                className="h-8 px-2.5 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-[11px] font-extrabold text-white inline-flex items-center gap-1 tabular-nums cursor-pointer"
                title="ดูรายชื่อผู้ชมและอันดับผู้เปย์"
              >
                <Eye className="w-3.5 h-3.5 text-[#FF85CE]" />
                <span>{viewerCount.toLocaleString()}</span>
              </button>

              <button
                type="button"
                onClick={() => setActivePanel(activePanel === 'schedule' ? 'none' : 'schedule')}
                className="h-8 px-2.5 rounded-full bg-black/55 hover:bg-black/75 border border-[#D4AF37]/50 text-[11px] font-extrabold text-[#F6D87E] inline-flex items-center gap-1 cursor-pointer"
                title="กำหนดการไลฟ์"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">กำหนดการ</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (cameraOn || activeHostRoomIdRef.current) {
                    stopAnyLiveSession('ปิดไลฟ์สดแล้ว');
                  }
                  if (onClose) {
                    onClose();
                  } else {
                    setIsLiveOn((prev) => !prev);
                    showToast(isLiveOn ? 'พักการไลฟ์สดชั่วคราว' : 'กลับมาไลฟ์สดแล้ว 🔴');
                  }
                }}
                aria-label="ปิดหน้าต่างไลฟ์สด"
                className="w-8 h-8 rounded-full bg-black/55 hover:bg-rose-500/85 border border-white/15 flex items-center justify-center text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* SECOND ROW: Live Category Tag + Multi-Guest Badge + My Coin Pill */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap relative">
              <button
                type="button"
                onClick={() => setCategoryPickerOpen((prev) => !prev)}
                className="px-2.5 py-1 rounded-full bg-[#0E4D34]/85 hover:bg-[#146545] border border-[#D4AF37]/60 text-[11px] font-extrabold text-[#F6D87E] inline-flex items-center gap-1 shadow-sm cursor-pointer"
              >
                <span>{activeCategory.icon}</span>
                <span>{activeCategory.label}</span>
                <span className="text-[9px] text-white/70 ml-0.5">▾</span>
              </button>

              {totalOnStage > 1 && (
                <button
                  type="button"
                  onClick={() => setActivePanel('cohost')}
                  className="px-2.5 py-1 rounded-full bg-[#FF85CE]/25 border border-[#FF85CE]/65 text-[10.5px] font-extrabold text-[#FFE4F2] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Users className="w-3 h-3" />
                  <span>ไลฟ์ร่วม {totalOnStage}/4 จอ</span>
                </button>
              )}

              {/* Category Picker Popover */}
              {categoryPickerOpen && (
                <div className="absolute top-9 left-0 z-50 w-56 rounded-2xl bg-[#0C2B1E]/95 backdrop-blur-md border border-[#D4AF37]/70 p-2 shadow-2xl space-y-1">
                  <p className="px-2 py-0.5 text-[10px] font-extrabold text-[#F6D87E]">
                    เลือกหมวดหมู่ไลฟ์สด (Phase 1)
                  </p>
                  {LIVE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setCategoryId(cat.id);
                        setCategoryPickerOpen(false);
                        showToast(`เปลี่ยนหมวดไลฟ์เป็น ${cat.icon} ${cat.label}`);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                        categoryId === cat.id
                          ? 'bg-[#D4AF37]/25 text-[#F6D87E] border border-[#D4AF37]/50'
                          : 'text-white/90 hover:bg-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span>{cat.icon}</span>
                        <span>{cat.label}</span>
                      </span>
                      {categoryId === cat.id && <Check className="w-3.5 h-3.5 text-[#F6D87E]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* My Coins Quick Pill */}
            <button
              type="button"
              onClick={() => {
                setPendingGiftAfterTopUp(null);
                setTopUpModalOpen(true);
              }}
              className="px-2.5 py-1 rounded-full bg-black/55 hover:bg-black/75 border border-[#D4AF37]/60 text-[11px] font-extrabold text-[#F6D87E] inline-flex items-center gap-1 tabular-nums cursor-pointer"
              title="เหรียญคงเหลือของฉัน · แตะเพื่อเติมเหรียญหรือรับเหรียญกิจกรรม"
            >
              <Coins className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{coins.toLocaleString()}</span>
              <Plus className="w-3 h-3 text-[#FF85CE]" />
            </button>
          </div>

          {/* THIRD ROW: Inclusion-First Creator Trust Badge + Anti-Rerun Status + Zero-Custody Commerce */}
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            {(() => {
              const tier =
                cameraOn && isLiveOn
                  ? creatorTrustTier
                  : remoteHostStream
                    ? (remoteHostTrustTier ?? 'liveness_verified_pending_kyc')
                    : creatorTrustTier;
              if (tier === 'pi_kyc_verified') {
                return (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-300/65 text-[10px] font-extrabold text-emerald-100 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-[#F6D87E]" />
                    <span>💎 Pi KYC Verified · Zero-Custody P2P</span>
                  </span>
                );
              }
              if (tier === 'liveness_verified_pending_kyc') {
                return (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FF85CE]/20 border border-[#FF85CE]/60 text-[10px] font-extrabold text-[#FFE4F2] inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#F6D87E]" />
                    <span>✨ ครีเอเตอร์ยืนยันตัวตนแล้ว (รอ Pi KYC)</span>
                  </span>
                );
              }
              return (
                <span className="px-2.5 py-0.5 rounded-full bg-black/55 border border-[#D4AF37]/50 text-[10px] font-bold text-[#F6D87E] inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-[#FF85CE]" />
                  <span>🛡️ สแกน 3 มิติก่อนขึ้นไลฟ์ (Zero-PII)</span>
                </span>
              );
            })()}

            <div className="flex items-center gap-1">
              {cameraOn && isLiveOn && (
                <button
                  type="button"
                  onClick={() => {
                    if (streamRef.current && livenessModeRef.current === 'none') {
                      void startLivenessGate(
                        'ping',
                        streamRef.current,
                        'ทดสอบการยืนยันตัวตนสดระหว่างไลฟ์ (Quick Liveness Ping)'
                      );
                    }
                  }}
                  title="ระบบตรวจจับคลิปรีรันทำงานอยู่ · แตะเพื่อทดสอบ Quick Liveness Ping"
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold border inline-flex items-center gap-1 cursor-pointer ${
                    antiRerunStatus === 'alert'
                      ? 'bg-rose-600/80 border-rose-300 text-white animate-pulse'
                      : 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200 hover:bg-emerald-900/90'
                  }`}
                >
                  {antiRerunStatus === 'alert' ? (
                    <ShieldAlert className="w-3 h-3" />
                  ) : (
                    <ShieldCheck className="w-3 h-3" />
                  )}
                  <span>Anti-Rerun ON</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setCommerceModalOpen(true)}
                className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold border inline-flex items-center gap-1 cursor-pointer ${
                  creatorTrustTier === 'pi_kyc_verified'
                    ? 'bg-[#D4AF37]/25 border-[#F6D87E]/75 text-[#F6D87E]'
                    : 'bg-black/55 border-white/25 text-white/85 hover:bg-black/75'
                }`}
                title="ตะกร้าขายของ & รับโอน Pi P2P (Zero-Custody)"
              >
                {creatorTrustTier === 'pi_kyc_verified' ? (
                  <ShoppingBag className="w-3 h-3 text-[#F6D87E]" />
                ) : (
                  <Lock className="w-3 h-3 text-[#FF85CE]" />
                )}
                <span>{creatorTrustTier === 'pi_kyc_verified' ? 'ตะกร้า Pi P2P' : 'สิทธิ์ครีเอเตอร์'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* ==================== RIGHT FLOATING STUDIO TOOLS RAIL ==================== */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-2.5 top-[122px] z-25 flex flex-col items-center gap-2"
        >
          <button
            type="button"
            onClick={() => void toggleRealCamera()}
            title={cameraOn ? 'ปิดกล้องสด' : 'เปิดกล้องสด'}
            className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition cursor-pointer ${
              cameraOn
                ? 'bg-emerald-500/80 border-emerald-200 text-white'
                : 'bg-black/50 border-white/20 text-white/90 hover:bg-black/70'
            }`}
          >
            {cameraOn ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setMicMuted((m) => !m);
              showToast(micMuted ? 'เปิดไมโครโฟนแล้ว 🎙️' : 'ปิดไมโครโฟนชั่วคราว 🔇');
            }}
            title={micMuted ? 'เปิดไมค์' : 'ปิดไมค์'}
            className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition cursor-pointer ${
              micMuted
                ? 'bg-rose-500/80 border-rose-200 text-white'
                : 'bg-black/50 border-white/20 text-white/90 hover:bg-black/70'
            }`}
          >
            {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setActivePanel(activePanel === 'filter' ? 'none' : 'filter')}
            title="ฟิลเตอร์ผิวสวย"
            className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition cursor-pointer ${
              activePanel === 'filter'
                ? 'bg-[#FF85CE] border-white text-[#102E21]'
                : 'bg-black/50 border-white/20 text-[#FFD5EC] hover:bg-black/70'
            }`}
          >
            <Sparkles className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setActivePanel(activePanel === 'sfx' ? 'none' : 'sfx')}
            title="เอฟเฟกต์เสียงสด"
            className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition cursor-pointer ${
              activePanel === 'sfx'
                ? 'bg-[#D4AF37] border-white text-[#102E21]'
                : 'bg-black/50 border-white/20 text-[#F6D87E] hover:bg-black/70'
            }`}
          >
            {sfxMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setActivePanel(activePanel === 'stickers' ? 'none' : 'stickers')}
            title="สติกเกอร์น้อง Pink Tikky 3D"
            className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition cursor-pointer ${
              activePanel === 'stickers'
                ? 'bg-[#FF85CE] border-white text-[#102E21]'
                : 'bg-black/50 border-white/20 text-[#FFE4F2] hover:bg-black/70'
            }`}
          >
            <Smile className="w-4 h-4" />
          </button>
        </div>

        {/* ==================== CENTER-SCREEN GIFT BURST ANIMATION ==================== */}
        {giftBurst && (
          <div className="pointer-events-none absolute inset-x-4 top-1/2 -translate-y-1/2 z-35 flex justify-center">
            <div
              style={{ animation: 'popliveGiftPop 2.5s ease-out forwards' }}
              className={`w-full max-w-[300px] rounded-3xl p-4 text-center border-2 border-[#F6D87E] bg-gradient-to-br ${giftBurst.gift.accentGradient} shadow-[0_18px_50px_rgba(0,0,0,0.65)]`}
            >
              <div className="flex justify-center">
                {giftBurst.gift.usePinkTikky ? (
                  <div className="w-24 h-24 rounded-full bg-white/25 backdrop-blur-xs flex items-center justify-center p-1 border-2 border-white/60 shadow-xl">
                    <PinkTikkySticker pose={giftBurst.gift.usePinkTikky} size={86} />
                  </div>
                ) : (
                  <div className="text-6xl drop-shadow-lg">{giftBurst.gift.icon}</div>
                )}
              </div>
              <p className="mt-2 text-xs font-extrabold text-white/95 uppercase tracking-wide">
                ✨ {giftBurst.sender} ส่งของขวัญ!
              </p>
              <p className="text-lg font-black text-white drop-shadow">
                {giftBurst.gift.name}{' '}
                <span className="text-[#FFF3B0]">x{giftBurst.comboCount}</span>
              </p>
              <p className="mt-0.5 text-[11px] font-bold text-white/90">
                {giftBurst.gift.tagline}
              </p>
            </div>
          </div>
        )}

        {/* FLOATING LIVING PINK TIKKY STICKER */}
        {stageSticker && (
          <div className="pointer-events-none absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center animate-bounce">
            <div className="p-2 rounded-3xl bg-black/45 backdrop-blur-md border border-[#FF85CE]/70 shadow-2xl">
              <PinkTikkySticker pose={stageSticker.pose} size={96} />
            </div>
            <span className="mt-1.5 px-3 py-0.5 rounded-full bg-[#FF85CE] text-[#102E21] text-[11px] font-black shadow">
              {stageSticker.sender}: {stageSticker.label}
            </span>
          </div>
        )}

        {/* INLINE TOAST NOTIFICATION */}
        {toastMessage && (
          <div className="pointer-events-none absolute top-[98px] inset-x-4 z-40 flex justify-center">
            <div className="px-3.5 py-1.5 rounded-full bg-[#0E4D34]/95 border border-[#F6D87E]/80 text-[#FFF8E1] text-[11.5px] font-bold shadow-xl text-center">
              {toastMessage}
            </div>
          </div>
        )}

        {/* CAMERA ERROR NOTE */}
        {cameraError && (
          <div className="pointer-events-none absolute top-[132px] left-3 z-25 px-2.5 py-1 rounded-lg bg-rose-950/85 border border-rose-400/50 text-[10px] text-rose-100">
            {cameraError}
          </div>
        )}

        {/* ==================== BOTTOM LIVE CHAT STREAM + ACTION BAR ==================== */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-0 left-0 right-0 z-30 bg-gradient-to-t from-black/92 via-black/70 to-transparent pt-6 pb-3 px-3 space-y-2.5"
        >
          {/* Scrolling Live Chat Stream (Bottom-Left) */}
          <div
            ref={chatScrollRef}
            className="max-h-[124px] w-[86%] overflow-y-auto space-y-1.5 pr-1 scrollbar-thin"
          >
            {comments.map((c) => (
              <div
                key={c.id}
                className={`inline-flex max-w-full items-start gap-1.5 px-2.5 py-1 rounded-2xl text-[11.5px] leading-snug backdrop-blur-xs ${
                  c.isGift
                    ? 'bg-gradient-to-r from-[#FF85CE]/45 to-[#D4AF37]/45 border border-[#F6D87E]/70 text-white font-bold'
                    : c.isSystem
                      ? 'bg-[#0E4D34]/80 border border-[#D4AF37]/40 text-[#F6D87E] font-semibold'
                      : 'bg-black/45 text-white/95'
                }`}
              >
                {c.badge && (
                  <span className="shrink-0 px-1.5 py-0.2 rounded bg-[#D4AF37]/85 text-[#102E21] text-[9.5px] font-black mt-0.5">
                    {c.badge}
                  </span>
                )}
                <div className="min-w-0 break-words">
                  <span className="font-extrabold text-[#FFD5EC] mr-1">{c.user}:</span>
                  {c.text && <span>{c.text}</span>}
                  {c.stickerPose && (
                    <span className="inline-flex items-center gap-1 ml-1 align-middle">
                      <PinkTikkySticker pose={c.stickerPose} size={28} />
                      {c.stickerLabel && (
                        <span className="text-[10.5px] text-[#F6D87E] font-bold">
                          {c.stickerLabel}
                        </span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Bottom Controls Row: Chat Input + Multi-Guest + Gift + Share */}
          <div className="flex items-center gap-1.5">
            <form onSubmit={handleSendComment} className="flex-1 min-w-0 flex items-center gap-1">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="พิมพ์ทักทายในไลฟ์..."
                className="w-full h-10 px-3.5 rounded-full bg-white/14 border border-white/25 text-xs text-white placeholder:text-white/65 focus:outline-none focus:border-[#FF85CE]"
              />
              {chatInput.trim().length > 0 && (
                <button
                  type="submit"
                  aria-label="ส่งข้อความแชท"
                  className="shrink-0 w-9 h-9 rounded-full bg-[#D4AF37] hover:brightness-105 text-[#102E21] flex items-center justify-center cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </form>

            {/* 👥+ เชิญขึ้นไลฟ์ร่วม (Multi-Guest) */}
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'cohost' ? 'none' : 'cohost')}
              title="เชิญเพื่อนขึ้นไลฟ์ร่วม (Multi-Guest สูงสุด 4 จอ)"
              className={`relative shrink-0 h-10 px-2.5 rounded-full border text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer ${
                activePanel === 'cohost' || activeGuests.length > 0
                  ? 'bg-[#0E4D34] border-[#FF85CE] text-[#FFE4F2]'
                  : 'bg-white/14 hover:bg-white/22 border-white/25 text-white'
              }`}
            >
              <UserPlus className="w-4 h-4 text-[#FF85CE]" />
              <span className="hidden sm:inline">เชิญขึ้นไลฟ์</span>
              {activeGuests.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#FF85CE] text-[#102E21] text-[9.5px] font-black">
                  {totalOnStage}/4
                </span>
              )}
            </button>

            {/* 🎁 ของขวัญ */}
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'gifts' ? 'none' : 'gifts')}
              title="ส่งของขวัญบันเทิง & ดนตรี"
              className="shrink-0 h-10 px-3 rounded-full bg-gradient-to-r from-[#FF85CE] via-[#E85D9C] to-[#D4AF37] hover:brightness-105 text-white text-[11.5px] font-black inline-flex items-center gap-1 shadow-lg cursor-pointer"
            >
              <Gift className="w-4 h-4" />
              <span>ของขวัญ</span>
            </button>

            {/* ↪ แชร์ */}
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'share' ? 'none' : 'share')}
              aria-label="แชร์ห้องไลฟ์"
              title="แชร์ห้องไลฟ์ให้เพื่อนหรือคัดลอกลิงก์"
              className="shrink-0 w-10 h-10 rounded-full bg-white/14 hover:bg-white/24 border border-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#F6D87E]" />
            </button>
          </div>
        </div>

        {/* ==================== BOTTOM SHEETS / DRAWERS (INSIDE LIVE STAGE) ==================== */}

        {/* 1. GIFT TRAY (Entertainment & Music Gifting) */}
        {activePanel === 'gifts' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-[#0A2218]/97 backdrop-blur-xl border-t-2 border-[#D4AF37] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[#F6D87E] flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-[#FF85CE]" />
                  <span>ส่งของขวัญกิจกรรม &amp; บันเทิง</span>
                </h3>
                <p className="text-[11px] text-emerald-100/80">
                  {creatorTrustTier === 'pi_kyc_verified'
                    ? '💎 Pi KYC Verified · ส่งของขวัญ & โอน Pi P2P ตรงแบบ Zero-Custody'
                    : '✨ ของขวัญกิจกรรม & คะแนนสะสมในแอป (ใช้แลกบูสต์ห้อง/กรอบโปรไฟล์ · ไม่มี Escrow)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                aria-label="ปิดแผงของขวัญ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* My Remaining Coins Banner */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#113928] border border-[#D4AF37]/50">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-[#D4AF37]/20 flex items-center justify-center text-base">
                  🪙
                </span>
                <div>
                  <p className="text-[10px] text-emerald-100/75 font-semibold">
                    เหรียญกิจกรรม / ของขวัญคงเหลือ
                  </p>
                  <p className="text-sm font-black text-[#F6D87E] tabular-nums">
                    {coins.toLocaleString()} เหรียญ
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {!dailyRewardClaimed && (
                  <button
                    type="button"
                    onClick={handleClaimInAppActivityCoins}
                    className="px-2.5 py-1.5 rounded-full bg-[#FF85CE]/25 hover:bg-[#FF85CE]/40 border border-[#FF85CE]/70 text-[#FFE4F2] text-[10.5px] font-black cursor-pointer"
                  >
                    +25 ฟรีกิจกรรม
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPendingGiftAfterTopUp(null);
                    setTopUpModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-full bg-gradient-to-r from-[#F6D87E] to-[#D4AF37] hover:brightness-105 text-[#102E21] text-xs font-black shadow cursor-pointer"
                >
                  + เติมเหรียญ
                </button>
              </div>
            </div>

            {/* Gift Grid */}
            <div className="grid grid-cols-4 gap-2 max-h-[240px] overflow-y-auto pr-0.5">
              {LIVE_GIFT_CATALOG.map((gift) => {
                const canAfford = coins >= gift.coins;
                return (
                  <button
                    key={gift.id}
                    type="button"
                    onClick={() => handleSendGift(gift)}
                    className={`group rounded-2xl p-2 border text-center transition flex flex-col items-center justify-between cursor-pointer ${
                      canAfford
                        ? 'bg-white/8 hover:bg-white/15 border-white/15 hover:border-[#FF85CE]'
                        : 'bg-white/5 hover:bg-amber-500/15 border-amber-400/35'
                    }`}
                  >
                    <div className="h-11 flex items-center justify-center">
                      {gift.usePinkTikky ? (
                        <PinkTikkySticker pose={gift.usePinkTikky} size={42} />
                      ) : (
                        <span className="text-3xl group-hover:scale-110 transition-transform">
                          {gift.icon}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[10.5px] font-bold text-white leading-tight line-clamp-2">
                      {gift.name}
                    </p>
                    <span
                      className={`mt-1 px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                        canAfford
                          ? 'bg-[#D4AF37]/20 text-[#F6D87E]'
                          : 'bg-rose-500/25 text-rose-200'
                      }`}
                    >
                      🪙 {gift.coins}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. MULTI-GUEST CO-HOST INVITE DRAWER */}
        {activePanel === 'cohost' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-[#0A2218]/97 backdrop-blur-xl border-t-2 border-[#FF85CE] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[#FFE4F2] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#FF85CE]" />
                  <span>เชิญเพื่อนขึ้นไลฟ์ร่วม (Multi-Guest)</span>
                </h3>
                <p className="text-[11px] text-emerald-100/80">
                  ไลฟ์เดี่ยวหรือแบ่งจอ 2 / 4 ช่องคุยเล่น & แจมดนตรี (ปัจจุบัน {totalOnStage}/4 จอ)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                aria-label="ปิดแผงเชิญขึ้นไลฟ์"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeGuests.length > 0 && (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/8 border border-white/12">
                <span className="text-xs font-bold text-[#F6D87E]">
                  กำลังเปิดจอร่วม {totalOnStage} คน ({totalOnStage === 2 ? 'โหมด 2 จอคู่' : 'โหมด 4 จอ 2x2'})
                </span>
                <button
                  type="button"
                  onClick={handleResetToSolo}
                  className="px-2.5 py-1 rounded-full bg-rose-500/25 hover:bg-rose-500/40 border border-rose-300/50 text-[10.5px] font-bold text-rose-100 cursor-pointer"
                >
                  กลับโหมดเดี่ยว (Solo)
                </button>
              </div>
            )}

            <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
              {guestCandidates.map((guest) => {
                const isJoined = activeGuestIds.includes(guest.id);
                return (
                  <div
                    key={guest.id}
                    className={`flex items-center justify-between gap-2.5 p-2.5 rounded-2xl border ${
                      isJoined
                        ? 'bg-[#14432F] border-[#FF85CE]/70'
                        : 'bg-white/7 border-white/12'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full bg-gradient-to-br ${guest.avatarGradient} flex items-center justify-center shrink-0 overflow-hidden border border-[#F6D87E]/60`}
                      >
                        {guest.isAI ? (
                          <PinkTikkySticker pose="hi" size={38} />
                        ) : (
                          <span className="text-xs font-black text-white">{guest.initials}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-white truncate">{guest.name}</p>
                        <p className="text-[10.5px] text-[#F6D87E] font-semibold truncate">
                          {guest.badge} · {guest.instrumentOrVibe}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleGuest(guest)}
                      className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer ${
                        isJoined
                          ? 'bg-rose-500/80 hover:bg-rose-500 text-white'
                          : 'bg-gradient-to-r from-[#FF85CE] to-[#D4AF37] text-[#102E21] hover:brightness-105'
                      }`}
                    >
                      {isJoined ? (
                        <>
                          <UserMinus className="w-3.5 h-3.5" />
                          <span>เชิญลง</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>เชิญขึ้นจอ</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. VIEWERS & TOP GIFTERS SHEET */}
        {activePanel === 'viewers' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-[#0A2218]/97 backdrop-blur-xl border-t-2 border-[#D4AF37] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#F6D87E] flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-[#FF85CE]" />
                <span>ผู้ชมออนไลน์ ({viewerCount.toLocaleString()} คน)</span>
              </h3>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Top Gifters Strip */}
            <div className="rounded-2xl bg-[#113928] border border-[#D4AF37]/45 p-2.5 space-y-2">
              <p className="text-[11px] font-extrabold text-[#F6D87E] flex items-center gap-1">
                <Crown className="w-3.5 h-3.5" />
                <span>อันดับผู้เปย์ของขวัญสูงสุดในไลฟ์นี้</span>
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {topGifters.slice(0, 3).map((g, i) => (
                  <div
                    key={g.name}
                    className="rounded-xl bg-black/30 border border-white/10 p-2 text-center"
                  >
                    <span className="text-xs font-black text-[#F6D87E]">
                      {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'}
                    </span>
                    <p className="text-[11px] font-extrabold text-white truncate mt-0.5">{g.name}</p>
                    <p className="text-[10px] font-bold text-[#FFD5EC] tabular-nums">
                      🪙 {g.coins.toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Active Viewers List */}
            <div className="space-y-1.5 max-h-[200px] overflow-y-auto pr-1">
              {viewersList.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white/6 border border-white/10"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-full bg-gradient-to-br ${v.avatarGradient} flex items-center justify-center text-[11px] font-black text-white shrink-0`}
                    >
                      {v.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        {v.name}{' '}
                        <span className="ml-1 px-1.5 py-0.2 rounded bg-white/12 text-[9.5px] text-[#F6D87E]">
                          {v.badge}
                        </span>
                      </p>
                      <p className="text-[10px] text-emerald-100/70 truncate">{v.status}</p>
                    </div>
                  </div>
                  {v.giftedCoins > 0 && (
                    <span className="shrink-0 text-[10.5px] font-extrabold text-[#F6D87E] tabular-nums">
                      🪙 {v.giftedCoins}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. LIVE SCHEDULE MODAL */}
        {activePanel === 'schedule' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-[#0A2218]/97 backdrop-blur-xl border-t-2 border-[#D4AF37] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-[#F6D87E] flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#FF85CE]" />
                  <span>กำหนดการไลฟ์สดของ {hostName}</span>
                </h3>
                <p className="text-[11px] text-emerald-100/75">
                  กดตั้งแจ้งเตือนเพื่อไม่พลาดรอบร้องเพลงและคุยเล่นครั้งถัดไป
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
              {scheduleItems.map((item) => {
                const isReminded = remindedIds.includes(item.id);
                const catMeta = LIVE_CATEGORIES.find((c) => c.id === item.category);
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-2xl bg-white/8 border border-white/12 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold text-[#F6D87E]">
                        <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/20">
                          {item.dayLabel} · {item.time}
                        </span>
                        {catMeta && (
                          <span className="text-[#FFD5EC]">
                            {catMeta.icon} {catMeta.label}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs font-extrabold text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-[10.5px] text-emerald-100/75 truncate">{item.coHosts}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleScheduleReminder(item)}
                      className={`shrink-0 px-3 py-1.5 rounded-full text-[10.5px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer ${
                        isReminded
                          ? 'bg-emerald-500/25 border border-emerald-300/60 text-emerald-100'
                          : 'bg-gradient-to-r from-[#FF85CE] to-[#D4AF37] text-[#102E21]'
                      }`}
                    >
                      {isReminded ? (
                        <>
                          <BellRing className="w-3.5 h-3.5" />
                          <span>แจ้งเตือนแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Bell className="w-3.5 h-3.5" />
                          <span>ตั้งแจ้งเตือน</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Quick Add Schedule Form */}
            <form onSubmit={handleAddSchedule} className="flex items-center gap-1.5 pt-1">
              <input
                type="text"
                value={newScheduleTitle}
                onChange={(e) => setNewScheduleTitle(e.target.value)}
                placeholder="เพิ่มหัวข้อไลฟ์รอบถัดไป..."
                className="flex-1 h-9 px-3 rounded-full bg-white/10 border border-white/20 text-xs text-white placeholder:text-white/55 focus:outline-none focus:border-[#D4AF37]"
              />
              <input
                type="text"
                value={newScheduleTime}
                onChange={(e) => setNewScheduleTime(e.target.value)}
                className="w-20 h-9 px-2.5 rounded-full bg-white/10 border border-white/20 text-xs text-[#F6D87E] text-center focus:outline-none"
                aria-label="เวลาไลฟ์"
              />
              <button
                type="submit"
                className="h-9 px-3 rounded-full bg-[#D4AF37] hover:brightness-105 text-[#102E21] text-xs font-black cursor-pointer"
              >
                + เพิ่ม
              </button>
            </form>
          </div>
        )}

        {/* 5. SHARE LIVE ROOM SHEET (PopSocial Messenger Friends + Copy Link) */}
        {activePanel === 'share' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-[#0A2218]/97 backdrop-blur-xl border-t-2 border-[#D4AF37] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-[#F6D87E] flex items-center gap-1.5">
                  <Share2 className="w-4 h-4 text-[#FF85CE]" />
                  <span>แชร์ห้องไลฟ์สดนี้</span>
                </h3>
                <p className="text-[11px] text-emerald-100/80">
                  ส่งเข้าแชทเพื่อนใน PopSocial Messenger หรือคัดลอกลิงก์
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Copy Live Room Link Button */}
            <button
              type="button"
              onClick={() => void handleCopyLiveLink()}
              className="w-full py-2.5 px-3.5 rounded-2xl bg-[#113928] hover:bg-[#174C36] border border-[#D4AF37]/60 flex items-center justify-between text-xs font-extrabold text-[#F6D87E] transition cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {linkCopied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                <span>{linkCopied ? 'คัดลอกลิงก์ห้องไลฟ์เรียบร้อยแล้ว!' : 'คัดลอกลิงก์ห้องไลฟ์สด'}</span>
              </span>
              <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-black/35 text-white/85">
                {linkCopied ? '✓ สำเร็จ' : 'Copy Link'}
              </span>
            </button>

            {/* Search Messenger Friends */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-white/55 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={shareSearch}
                onChange={(e) => setShareSearch(e.target.value)}
                placeholder="ค้นหาเพื่อนใน PopSocial Messenger..."
                className="w-full h-9 pl-8 pr-3 rounded-full bg-white/10 border border-white/20 text-xs text-white placeholder:text-white/55 focus:outline-none focus:border-[#FF85CE]"
              />
            </div>

            {/* Messenger Friends List */}
            <div className="space-y-1.5 max-h-[195px] overflow-y-auto pr-1">
              {messengerFriends.slice(0, 12).map((friend) => {
                const isSent = sharedFriendIds.includes(friend.id);
                return (
                  <div
                    key={friend.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-2xl bg-white/7 border border-white/10"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-full bg-gradient-to-br ${friend.avatarColor} flex items-center justify-center text-xs font-black text-white shrink-0 overflow-hidden`}
                      >
                        {friend.isAI ? (
                          <img
                            src={PINK_TIKKY_AVATAR_URL}
                            alt={friend.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          friend.initials
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{friend.name}</p>
                        <p className="text-[10px] text-emerald-100/70 truncate">{friend.role}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleShareToFriend(friend.id, friend.name)}
                      className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                        isSent
                          ? 'bg-emerald-500/25 border border-emerald-300/60 text-emerald-100'
                          : 'bg-gradient-to-r from-[#FF85CE] to-[#D4AF37] text-[#102E21] hover:brightness-105'
                      }`}
                    >
                      {isSent ? '✓ ส่งแล้ว' : 'ส่งแชท'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 6. LIVE AUDIO SFX PADS DRAWER (Entertainment & Music only — NO PK horn) */}
        {activePanel === 'sfx' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-[#0A2218]/97 backdrop-blur-xl border-t-2 border-[#D4AF37] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#F6D87E] flex items-center gap-1.5">
                <Music2 className="w-4 h-4 text-[#FF85CE]" />
                <span>บอร์ดเอฟเฟกต์เสียงสด</span>
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSfxMuted((m) => !m)}
                  className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-bold text-white cursor-pointer"
                >
                  {sfxMuted ? '🔇 ปิดเสียงอยู่' : '🔊 เปิดเสียง'}
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel('none')}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {ENTERTAINMENT_SFX_PADS.map((pad) => (
                <button
                  key={pad.id}
                  type="button"
                  onClick={() => handleTriggerSfx(pad.id, pad.label, pad.icon)}
                  className={`py-2.5 px-2 rounded-2xl bg-gradient-to-br ${pad.accent} text-white font-extrabold text-xs flex flex-col items-center gap-1 shadow active:scale-95 transition cursor-pointer`}
                >
                  <span className="text-xl">{pad.icon}</span>
                  <span>{pad.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 7. LIVING PINK TIKKY 3D STICKERS DRAWER */}
        {activePanel === 'stickers' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-[#0A2218]/97 backdrop-blur-xl border-t-2 border-[#FF85CE] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#FFE4F2]">
                🐯 สติกเกอร์น้อง Pink Tikky 3D มีชีวิต
              </h3>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2 max-h-[220px] overflow-y-auto">
              {PINK_TIKKY_STICKERS.map((st) => (
                <button
                  key={st.pose}
                  type="button"
                  onClick={() => handleSendLivingSticker(st.pose, st.label)}
                  className="p-2 rounded-2xl bg-white/8 hover:bg-white/16 border border-white/12 flex flex-col items-center gap-1 cursor-pointer"
                >
                  <PinkTikkySticker pose={st.pose} size={46} />
                  <span className="text-[10px] font-bold text-[#FFE4F2] truncate max-w-full">
                    {st.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 8. BEAUTY FILTER DRAWER */}
        {activePanel === 'filter' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-40 rounded-t-3xl bg-[#0A2218]/97 backdrop-blur-xl border-t-2 border-[#FF85CE] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#FFE4F2] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#FF85CE]" />
                <span>ฟิลเตอร์แสงสีสตูดิโอ</span>
              </h3>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {LIVE_BEAUTY_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setBeautyFilter(f.id);
                    showToast(`ใช้ฟิลเตอร์ "${f.label}" แล้ว ✨`);
                  }}
                  className={`py-2.5 px-3 rounded-2xl border text-xs font-extrabold transition cursor-pointer ${
                    beautyFilter === f.id
                      ? 'bg-[#FF85CE]/25 border-[#FF85CE] text-[#FFE4F2]'
                      : 'bg-white/8 border-white/12 text-white/85 hover:bg-white/14'
                  }`}
                >
                  ✨ {f.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ==================== TOP-UP COIN WALLET MODAL (8 PACKAGES: 5..139) ==================== */}
        {topUpModalOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 z-50 bg-black/78 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="เติมเหรียญ PopLive"
          >
            <div className="w-full max-w-[360px] rounded-3xl bg-gradient-to-b from-[#0F3827] to-[#081F15] border-2 border-[#D4AF37] p-4 shadow-2xl space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-[15px] font-black text-[#F6D87E] leading-snug">
                    {pendingGiftAfterTopUp
                      ? '🪙 เหรียญไม่เพียงพอ — ต้องการเหรียญเพิ่ม'
                      : '🪙 เติมเหรียญ PopLive'}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-emerald-100/85">
                    {pendingGiftAfterTopUp
                      ? `ของขวัญ "${pendingGiftAfterTopUp.name}" ใช้ ${pendingGiftAfterTopUp.coins} เหรียญ (คงเหลือ ${coins} เหรียญ · ขาดอีก ${Math.max(
                          1,
                          pendingGiftAfterTopUp.coins - coins
                        )} เหรียญ)`
                      : `เหรียญคงเหลือปัจจุบัน: ${coins.toLocaleString()} เหรียญ`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTopUpModalOpen(false);
                    setPendingGiftAfterTopUp(null);
                  }}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0 cursor-pointer"
                  aria-label="ปิดหน้าต่างเติมเหรียญ"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Exact 8 Top-Up Packages: 5, 10, 20, 30, 40, 50, 70, 139 เหรียญ */}
              <div className="grid grid-cols-4 gap-2">
                {COIN_TOPUP_PACKAGES.map((pkg) => {
                  const isSelected = selectedTopUpCoins === pkg.coins;
                  return (
                    <button
                      key={pkg.coins}
                      type="button"
                      onClick={() => setSelectedTopUpCoins(pkg.coins)}
                      className={`relative rounded-2xl py-2.5 px-1.5 border text-center transition cursor-pointer ${
                        isSelected
                          ? 'bg-gradient-to-b from-[#F6D87E]/30 to-[#D4AF37]/30 border-[#F6D87E] shadow-[0_0_16px_rgba(212,175,55,0.4)] scale-[1.03]'
                          : 'bg-white/7 hover:bg-white/14 border-white/15'
                      }`}
                    >
                      {pkg.badge && (
                        <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded-full bg-[#FF85CE] text-[#102E21] text-[8.5px] font-black whitespace-nowrap">
                          {pkg.badge}
                        </span>
                      )}
                      <div className="text-sm font-black text-[#F6D87E] tabular-nums">
                        🪙 {pkg.coins}
                      </div>
                      <div className="text-[9.5px] font-bold text-white/85">เหรียญ</div>
                      <div className="mt-1 text-[9.5px] font-bold text-emerald-200/80">
                        ฿{pkg.priceThb}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Confirm Top-Up CTA */}
              <div className="space-y-2 pt-1">
                {!dailyRewardClaimed && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClaimInAppActivityCoins();
                      setTopUpModalOpen(false);
                    }}
                    className="w-full py-2.5 rounded-2xl bg-[#FF85CE]/20 hover:bg-[#FF85CE]/30 border border-[#FF85CE]/70 text-[#FFE4F2] text-xs font-black transition cursor-pointer"
                  >
                    🎁 รับ +25 เหรียญกิจกรรมในแอปฟรี (สำหรับคนรอ Pi KYC ใช้ส่งของขวัญได้เลย!)
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleConfirmTopUp}
                  disabled={piPaying}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#FF85CE] via-[#F6D87E] to-[#D4AF37] hover:brightness-105 disabled:opacity-60 text-[#102E21] text-sm font-black shadow-xl transition active:scale-[0.98] cursor-pointer"
                >
                  {piPaying
                    ? 'กำลังเชื่อมต่อ Pi Wallet...'
                    : `เติมด้วย Pi P2P (+${selectedTopUpCoins.toLocaleString()} เหรียญ)`}
                </button>
                <p className="text-center text-[10px] text-emerald-100/75">
                  {creatorTrustTier === 'pi_kyc_verified'
                    ? '💎 Zero-Custody P2P ผ่าน Pi SDK v2.0 โดยตรง (ไม่มีระบบพักเงิน Escrow)'
                    : '✨ โหมดรอ Pi KYC: ใช้เหรียญกิจกรรมในแอปส่งของขวัญได้ทันที · การเติมด้วย Pi P2P เปิดใน Pi Browser'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ==================== PRE-LIVE 3D HEAD-TURN LIVENESS & IN-LIVE QUICK PING OVERLAY ==================== */}
        {livenessGateMode !== 'none' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 z-50 bg-black/82 backdrop-blur-md flex flex-col items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={
              livenessGateMode === 'prelive'
                ? 'ยืนยันใบหน้า 3 มิติก่อนขึ้นไลฟ์'
                : 'ยืนยันความสดระหว่างไลฟ์ (Quick Liveness Ping)'
            }
          >
            <div className="w-full max-w-[350px] rounded-3xl bg-gradient-to-b from-[#0E3A28] to-[#081D14] border-2 border-[#D4AF37] p-4 shadow-2xl space-y-3 text-center">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full bg-[#FF85CE]/20 border border-[#FF85CE]/60 text-[10.5px] font-black text-[#FFE4F2]">
                  {livenessGateMode === 'prelive'
                    ? '🛡️ Pre-Live 3D Anti-Rerun'
                    : '⚡ Quick Liveness Ping'}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-black/50 border border-[#F6D87E]/50 text-[11px] font-black text-[#F6D87E] tabular-nums">
                  ⏱ {livenessCountdownSec}s
                </span>
              </div>

              {livenessGateMode === 'prelive' && (
                <div className="relative mx-auto w-52 h-64 rounded-[44%] overflow-hidden border-2 border-[#F6D87E] shadow-[0_0_28px_rgba(246,216,126,0.3)] bg-black">
                  <video
                    ref={livenessVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                  <div className="pointer-events-none absolute inset-3 rounded-[44%] border-2 border-dashed border-[#FF85CE]/75" />
                </div>
              )}

              <div className="space-y-1">
                <h3 className="text-sm font-black text-[#F6D87E]">
                  {livenessLoadingModel
                    ? 'กำลังเตรียม MediaPipe 478 จุด (บนเครื่อง)...'
                    : livenessSteps[livenessStepIdx]?.labelTh
                      ? `ท่าที่ ${livenessStepIdx + 1}/${livenessSteps.length}: ${livenessSteps[livenessStepIdx].labelTh}`
                      : 'กำลังยืนยันใบหน้า 3 มิติ...'}
                </h3>
                <p className="text-xs font-semibold text-white/95 leading-relaxed">
                  {livenessHint}
                </p>
                {livenessReason && (
                  <p className="text-[10.5px] text-emerald-200/80">{livenessReason}</p>
                )}
              </div>

              {/* Challenge Progress Bar */}
              <div className="space-y-1.5">
                <div className="w-full h-2.5 rounded-full bg-black/50 overflow-hidden border border-white/15">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#FF85CE] via-[#F6D87E] to-emerald-400 transition-all duration-150"
                    style={{ width: `${livenessProgress}%` }}
                  />
                </div>
                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                  {livenessSteps.map((st, idx) => (
                    <span
                      key={st.id}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        idx < livenessStepIdx
                          ? 'bg-emerald-500/30 border-emerald-300 text-emerald-100'
                          : idx === livenessStepIdx
                            ? 'bg-[#F6D87E]/25 border-[#F6D87E] text-[#F6D87E]'
                            : 'bg-white/5 border-white/15 text-white/55'
                      }`}
                    >
                      {idx < livenessStepIdx ? '✓' : `${idx + 1}.`} {st.labelTh}
                    </span>
                  ))}
                </div>
              </div>

              <p className="text-[10px] text-emerald-100/70">
                🔒 Zero-PII 100%: ประมวลผลบนเครื่องผู้ใช้เท่านั้น ไม่ส่งภาพและไม่บันทึกใบหน้า
              </p>

              {livenessGateMode === 'prelive' && (
                <button
                  type="button"
                  onClick={() => cancelPreLiveGate('ยกเลิกการสแกน 3 มิติก่อนขึ้นไลฟ์แล้ว')}
                  className="w-full py-2 rounded-2xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
                >
                  ยกเลิก
                </button>
              )}
            </div>
          </div>
        )}

        {/* ==================== INCLUSION-FIRST TIERED TRUST & ZERO-CUSTODY COMMERCE MODAL ==================== */}
        {commerceModalOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 z-50 bg-black/78 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="สิทธิ์ครีเอเตอร์และระบบ Zero-Custody"
          >
            <div className="w-full max-w-[355px] rounded-3xl bg-gradient-to-b from-[#0F3827] to-[#081F15] border-2 border-[#D4AF37] p-4 shadow-2xl space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-[#F6D87E]">
                    {creatorTrustTier === 'pi_kyc_verified'
                      ? '💎 สิทธิ์เต็มรูปแบบ · Pi KYC Verified'
                      : '✨ สิทธิ์ครีเอเตอร์ยืนยันตัวตน 3 มิติ (รอ Pi KYC)'}
                  </h3>
                  <p className="text-[11px] text-emerald-100/80 mt-0.5">
                    Inclusion-First &amp; Zero-Custody 100% (ไม่มีระบบพักเงิน Escrow)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCommerceModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                  aria-label="ปิดหน้าต่างสิทธิ์ครีเอเตอร์"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 text-[11.5px]">
                <div className="p-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-100">
                  <p className="font-extrabold text-[#F6D87E]">✅ ใช้งานได้ทันทีสำหรับทุกคนที่ผ่านสแกน 3 มิติ</p>
                  <ul className="mt-1 space-y-0.5 text-[11px] text-emerald-100/90 list-disc pl-4">
                    <li>ขึ้นไลฟ์สด WebRTC, แชทสด, ชวนเพื่อน Multi-Guest 4 จอ</li>
                    <li>รับ-ส่งของขวัญกิจกรรม / คะแนนสะสม / การ์ดของขวัญดิจิทัลในแอป</li>
                    <li>ใช้คะแนนสะสมแลกสิทธิพิเศษในแอป (บูสต์ห้อง, กรอบโปรไฟล์, AR เอฟเฟกต์)</li>
                  </ul>
                </div>

                <div
                  className={`p-2.5 rounded-2xl border ${
                    creatorTrustTier === 'pi_kyc_verified'
                      ? 'bg-[#D4AF37]/15 border-[#F6D87E]/60 text-[#FFF8E1]'
                      : 'bg-white/6 border-white/15 text-white/80'
                  }`}
                >
                  <p className="font-extrabold flex items-center gap-1.5">
                    {creatorTrustTier === 'pi_kyc_verified' ? (
                      <>
                        <ShoppingBag className="w-3.5 h-3.5 text-[#F6D87E]" />
                        <span>💎 ปลดล็อกแล้ว: ตะกร้าขายของ &amp; รับโอน Pi P2P</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 text-[#FF85CE]" />
                        <span>🔒 ปลดล็อกเมื่อผ่าน Pi KYC</span>
                      </>
                    )}
                  </p>
                  <p className="mt-1 text-[10.5px] leading-relaxed">
                    {creatorTrustTier === 'pi_kyc_verified'
                      ? 'คุณสามารถปักตะกร้าขายสินค้ามูลค่าสูงและรับโอนเหรียญ Pi แบบ P2P ตรงเข้ากระเป๋า Pi Wallet ของคุณโดยตรง (แอปไม่ถือเงินและไม่มี Escrow)'
                      : 'การปักตะกร้าขายสินค้ามูลค่าสูงและการโอนเหรียญ Pi แบบ P2P ตรงจะปลดล็อกอัตโนมัติทันทีเมื่อบัญชีผ่าน Pi KYC ใน Pi Browser โดยไม่ต้องพักเงินในระบบ'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCommerceModalOpen(false)}
                className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#FF85CE] via-[#F6D87E] to-[#D4AF37] text-[#102E21] text-xs font-black cursor-pointer"
              >
                เข้าใจแล้ว · กลับสู่ห้องไลฟ์
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
