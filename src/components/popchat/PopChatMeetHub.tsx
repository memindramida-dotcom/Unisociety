import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Captions,
  Check,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  FolderArchive,
  Hand,
  Hash,
  Image as ImageIcon,
  Images,
  Link2,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  Mic,
  MicOff,
  MonitorUp,
  Paperclip,
  Pin,
  Plus,
  Send,
  Sparkles,
  StickyNote,
  Trash2,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';
import {
  PINK_TIKKY_STICKERS,
  PinkTikkyAvatar,
  PinkTikkySticker,
  type PinkTikkyPose,
} from '../messenger/PinkTikkySticker';
import { MeetingProfileModal } from './MeetingProfileModal';
import {
  INITIAL_MEET_PARTICIPANTS,
  INITIAL_MEETING_SUB_PROFILES,
  INITIAL_POPCHAT_ALBUMS,
  INITIAL_POPCHAT_CHANNELS,
  INITIAL_POPCHAT_MESSAGES,
  INITIAL_POPCHAT_NOTES,
  INITIAL_POPCHAT_POLLS,
  INITIAL_POPCHAT_TEAMS,
  INITIAL_POPCHAT_VAULT,
  LIVE_CAPTION_SCRIPT,
  MEMBER_RANK_META,
  POPCHAT_STORAGE_KEYS,
  formatPopChatTime,
  loadPopChatStorage,
  type MeetingSubProfile,
  type PopChatAlbum,
  type PopChatAttachment,
  type PopChatChannel,
  type PopChatMessage,
  type PopChatPoll,
  type PopChatTeamNote,
  type PopMeetParticipant,
} from './popChatTypes';
import { RealtimeRoomClient } from '../../utils/realtimeSignaling';
import {
  enterRealTimeSession,
  exitRealTimeSession,
  getAdaptiveRealTimeConstraints,
} from '../../utils/p2pRelayPool';
import { enqueueDtnBundle } from '../../utils/dtnBlackBox';
import { updateLiveSystemContext } from '../../utils/liveSystemContext';

interface PopChatMeetHubProps {
  currentUserName?: string;
  initialLaunchMeeting?: boolean;
  onReturnToHub: () => void;
}

type WorkspaceTab = 'chat' | 'vault' | 'albums' | 'notes_polls';
type VaultFilter = 'all' | 'document' | 'image' | 'link';
type CaptionMode = 'both' | 'th' | 'en';

const SCREEN_SHARE_SLIDES = [
  {
    title: 'UniSociety · แผนเปิดตัว PopChat & PopMeet Q4',
    subtitle: 'ผสานความเป็นระเบียบของ Discord เข้ากับคลังไฟล์ถาวรของ LINE',
    bullets: [
      'แยกห้องประกาศ ห้องวางแผน และห้องส่งงาน ชัดเจนไม่ไหลปนกัน',
      'คลังไฟล์ถาวร (Zero-Expiration Vault) เก็บไฟล์ เอกสาร รูปภาพ ลิงก์ ตลอดกาล',
      'รองรับผู้พิการทางการได้ยินด้วยคำบรรยายสดสองภาษา (ไทย / อังกฤษ)',
    ],
  },
  {
    title: 'มาตรฐานความปลอดภัย & การเข้าถึงสำหรับทุกคน',
    subtitle: 'Universal Accessibility & Luxury Emerald-Gold Design',
    bullets: [
      'ป้ายยศชัดเจน: 👑 แม่ทัพสูงสุด · 🛡️ ผู้ดูแล · ✨ สมาชิกยืนยันตัวตน',
      'วงแหวนไฟสีทองแชมเปญ (#D4AF37) แสดงสถานะผู้กำลังพูดแบบเรียลไทม์',
      'สรุปการประชุม AI อัตโนมัติและปักหมุดเข้าโน้ตทีมได้ในคลิกเดียว',
    ],
  },
];

export const PopChatMeetHub: React.FC<PopChatMeetHubProps> = ({
  currentUserName = 'รมิดา มูลชัย',
  initialLaunchMeeting = false,
  onReturnToHub,
}) => {
  // Persistent workspace state (safe localStorage)
  const [messagesByChannel, setMessagesByChannel] = useState<
    Record<string, PopChatMessage[]>
  >(() =>
    loadPopChatStorage(POPCHAT_STORAGE_KEYS.messages, INITIAL_POPCHAT_MESSAGES)
  );
  const [notesByTeam, setNotesByTeam] = useState<Record<string, PopChatTeamNote[]>>(() =>
    loadPopChatStorage(POPCHAT_STORAGE_KEYS.notes, INITIAL_POPCHAT_NOTES)
  );
  const [polls, setPolls] = useState<PopChatPoll[]>(() =>
    loadPopChatStorage(POPCHAT_STORAGE_KEYS.polls, INITIAL_POPCHAT_POLLS)
  );
  const [vaultByTeam, setVaultByTeam] = useState<Record<string, PopChatAttachment[]>>(
    () => loadPopChatStorage(POPCHAT_STORAGE_KEYS.vault, INITIAL_POPCHAT_VAULT)
  );
  const [albumsByTeam, setAlbumsByTeam] = useState<Record<string, PopChatAlbum[]>>(() =>
    loadPopChatStorage(POPCHAT_STORAGE_KEYS.albums, INITIAL_POPCHAT_ALBUMS)
  );
  // LINE-style Meeting Multi-Profile state (persisted in localStorage)
  const [subProfiles, setSubProfiles] = useState<MeetingSubProfile[]>(() =>
    loadPopChatStorage(POPCHAT_STORAGE_KEYS.subProfiles, INITIAL_MEETING_SUB_PROFILES)
  );
  const [roomProfileMap, setRoomProfileMap] = useState<Record<string, string>>(() =>
    loadPopChatStorage(POPCHAT_STORAGE_KEYS.roomProfileMap, {})
  );
  const [profileModalRoomId, setProfileModalRoomId] = useState<string | null>(null);
  const [meetChatOpen, setMeetChatOpen] = useState(false);
  const [meetChatInput, setMeetChatInput] = useState('');

  // Navigation state
  const [activeTeamId, setActiveTeamId] = useState<string>(INITIAL_POPCHAT_TEAMS[0].id);
  const [activeChannelId, setActiveChannelId] = useState<string>(
    initialLaunchMeeting ? 'us_popmeet_main' : 'us_planning'
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Chat composer & sticker drawer
  const [chatInput, setChatInput] = useState('');
  const [stickerDrawerOpen, setStickerDrawerOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; caption?: string } | null>(
    null
  );
  const [inlineBanner, setInlineBanner] = useState<string | null>(null);

  // Vault state
  const [vaultFilter, setVaultFilter] = useState<VaultFilter>('all');
  const [newVaultLink, setNewVaultLink] = useState('');

  // Albums state
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [creatingAlbum, setCreatingAlbum] = useState(false);
  const [newAlbumTitle, setNewAlbumTitle] = useState('');
  const [newAlbumDesc, setNewAlbumDesc] = useState('');

  // Notes & Polls state
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteContent, setNewNoteContent] = useState('');
  const [confirmDeleteNoteId, setConfirmDeleteNoteId] = useState<string | null>(null);
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsDraft, setPollOptionsDraft] = useState<string[]>(['', '']);

  // Drop-in Voice state
  const [voiceConnectedChannelId, setVoiceConnectedChannelId] = useState<string | null>(
    null
  );
  const [voiceMuted, setVoiceMuted] = useState(false);

  // PopMeet Conference state
  const [meetingTitle, setMeetingTitle] = useState('ห้องประชุมใหญ่ PopMeet Conference');
  const [meetParticipants, setMeetParticipants] = useState<PopMeetParticipant[]>(() =>
    INITIAL_MEET_PARTICIPANTS.map((p) =>
      p.isSelf ? { ...p, name: `${currentUserName} (คุณ)` } : p
    )
  );
  const [meetMicOn, setMeetMicOn] = useState(true);
  const [meetCamOn, setMeetCamOn] = useState(true);
  const [meetScreenShare, setMeetScreenShare] = useState(false);
  const [screenSlideIdx, setScreenSlideIdx] = useState(0);
  const [meetHandRaised, setMeetHandRaised] = useState(false);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [captionMode, setCaptionMode] = useState<CaptionMode>('both');
  const [captionLargeText, setCaptionLargeText] = useState(false);
  const [captionIdx, setCaptionIdx] = useState(0);
  const [aiSummaryOpen, setAiSummaryOpen] = useState(false);
  const [meetElapsedSec, setMeetElapsedSec] = useState(0);

  // Real-Time WebSocket + WebRTC state for PopChat & PopMeet
  const [onlinePeerCount, setOnlinePeerCount] = useState<number>(1);
  const [localMeetStream, setLocalMeetStream] = useState<MediaStream | null>(null);
  const [remoteMeetStreams, setRemoteMeetStreams] = useState<
    Record<string, { stream: MediaStream; name: string }>
  >({});
  const realtimeClientRef = useRef<RealtimeRoomClient | null>(null);
  const localMeetStreamRef = useRef<MediaStream | null>(null);
  const seenRealtimeMsgIdsRef = useRef<Set<string>>(new Set());

  const chatFileInputRef = useRef<HTMLInputElement | null>(null);
  const vaultFileInputRef = useRef<HTMLInputElement | null>(null);
  const albumPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const flashBanner = (msg: string) => {
    setInlineBanner(msg);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setInlineBanner(null), 2800);
  };

  // Safe localStorage persistence effects
  useEffect(() => {
    try {
      localStorage.setItem(
        POPCHAT_STORAGE_KEYS.messages,
        JSON.stringify(messagesByChannel)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [messagesByChannel]);

  useEffect(() => {
    try {
      localStorage.setItem(POPCHAT_STORAGE_KEYS.notes, JSON.stringify(notesByTeam));
    } catch {
      // ignore
    }
  }, [notesByTeam]);

  useEffect(() => {
    try {
      localStorage.setItem(POPCHAT_STORAGE_KEYS.polls, JSON.stringify(polls));
    } catch {
      // ignore
    }
  }, [polls]);

  useEffect(() => {
    try {
      localStorage.setItem(POPCHAT_STORAGE_KEYS.vault, JSON.stringify(vaultByTeam));
    } catch {
      // ignore
    }
  }, [vaultByTeam]);

  useEffect(() => {
    try {
      localStorage.setItem(POPCHAT_STORAGE_KEYS.albums, JSON.stringify(albumsByTeam));
    } catch {
      // ignore
    }
  }, [albumsByTeam]);

  useEffect(() => {
    try {
      localStorage.setItem(POPCHAT_STORAGE_KEYS.subProfiles, JSON.stringify(subProfiles));
    } catch {
      // ignore
    }
  }, [subProfiles]);

  useEffect(() => {
    try {
      localStorage.setItem(
        POPCHAT_STORAGE_KEYS.roomProfileMap,
        JSON.stringify(roomProfileMap)
      );
    } catch {
      // ignore
    }
  }, [roomProfileMap]);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const activeTeam = useMemo(
    () =>
      INITIAL_POPCHAT_TEAMS.find((t) => t.id === activeTeamId) ||
      INITIAL_POPCHAT_TEAMS[0],
    [activeTeamId]
  );

  const teamChannels = useMemo(
    () => INITIAL_POPCHAT_CHANNELS.filter((c) => c.teamId === activeTeamId),
    [activeTeamId]
  );

  const textChannels = useMemo(
    () => teamChannels.filter((c) => c.kind === 'announcement' || c.kind === 'text'),
    [teamChannels]
  );

  const voiceMeetingChannels = useMemo(
    () => teamChannels.filter((c) => c.kind === 'voice' || c.kind === 'meeting'),
    [teamChannels]
  );

  const activeChannel: PopChatChannel = useMemo(
    () =>
      teamChannels.find((c) => c.id === activeChannelId) ||
      textChannels[0] ||
      teamChannels[0],
    [teamChannels, textChannels, activeChannelId]
  );

  const isMeetingView = activeChannel.kind === 'meeting';
  const isVoiceView = activeChannel.kind === 'voice';

  // Resolve the active identity (Main Profile OR Sub-Profile) for any given room
  const resolveRoomProfile = (roomId: string) => {
    const mappedId = roomProfileMap[roomId] || 'main';
    if (mappedId !== 'main') {
      const found = subProfiles.find((sp) => sp.id === mappedId);
      if (found) {
        return {
          id: found.id,
          isSubProfile: true,
          displayName: found.displayName,
          initials: found.displayName.slice(0, 2) || '🎭',
          roleLabel: found.roleLabel,
          avatarGradient: found.avatarGradient,
          avatarImageUrl: found.avatarType === 'image' ? found.avatarImageUrl : undefined,
          avatarSymbol: found.avatarType === 'symbol' ? found.avatarSymbol : undefined,
          usePinkTikkyAvatar: found.avatarType === 'pink_tikky',
        };
      }
    }
    return {
      id: 'main',
      isSubProfile: false,
      displayName: currentUserName,
      initials: currentUserName.slice(0, 2) || 'คุณ',
      roleLabel: 'โปรไฟล์หลัก · แม่ทัพสูงสุด',
      avatarGradient: 'from-[#0E4D34] to-[#D4AF37]',
      avatarImageUrl: undefined,
      avatarSymbol: undefined,
      usePinkTikkyAvatar: false,
    };
  };

  const activeRoomProfile = useMemo(
    () => resolveRoomProfile(activeChannel.id),
    [activeChannel.id, roomProfileMap, subProfiles, currentUserName]
  );

  const profileModalTargetChannel = useMemo(
    () =>
      profileModalRoomId
        ? INITIAL_POPCHAT_CHANNELS.find((c) => c.id === profileModalRoomId) || activeChannel
        : null,
    [profileModalRoomId, activeChannel]
  );

  const channelMessages = useMemo(
    () => messagesByChannel[activeChannel.id] || [],
    [messagesByChannel, activeChannel.id]
  );

  const teamNotes = useMemo(
    () => notesByTeam[activeTeamId] || [],
    [notesByTeam, activeTeamId]
  );

  const pinnedNotes = useMemo(
    () => teamNotes.filter((n) => n.pinned),
    [teamNotes]
  );

  const teamPolls = useMemo(
    () => polls.filter((p) => p.teamId === activeTeamId),
    [polls, activeTeamId]
  );

  const teamVault = useMemo(
    () => vaultByTeam[activeTeamId] || [],
    [vaultByTeam, activeTeamId]
  );

  const filteredVault = useMemo(() => {
    if (vaultFilter === 'all') return teamVault;
    return teamVault.filter((item) => item.kind === vaultFilter);
  }, [teamVault, vaultFilter]);

  const teamAlbums = useMemo(
    () => albumsByTeam[activeTeamId] || [],
    [albumsByTeam, activeTeamId]
  );

  const selectedAlbum = useMemo(
    () => teamAlbums.find((a) => a.id === selectedAlbumId) || null,
    [teamAlbums, selectedAlbumId]
  );

  // Scroll chat to bottom when messages arrive
  useEffect(() => {
    if (activeTab !== 'chat' || isMeetingView || isVoiceView) return;
    const raf = window.requestAnimationFrame(() => {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [channelMessages.length, activeChannel.id, activeTab, isMeetingView, isVoiceView]);

  // Live meeting timer + Real-Time WebSocket Room & WebRTC Media Engine
  useEffect(() => {
    const channelId = activeChannel.id;
    const client = new RealtimeRoomClient({
      roomId: `popchat:${channelId}`,
      displayName: activeRoomProfile.displayName,
      role: 'participant',
      callbacks: {
        onRoomJoined: ({ viewerCount, chatHistory, selfPeerId }) => {
          setOnlinePeerCount(Math.max(1, viewerCount));
          updateLiveSystemContext({
            chatActiveRoom: activeChannel.name,
            chatOnlinePeers: Math.max(1, viewerCount),
          });
          if (chatHistory.length > 0) {
            const incoming: PopChatMessage[] = [];
            for (const entry of chatHistory) {
              if (seenRealtimeMsgIdsRef.current.has(entry.id)) continue;
              seenRealtimeMsgIdsRef.current.add(entry.id);
              incoming.push({
                id: entry.id,
                channelId,
                authorName: entry.fromPeerId === selfPeerId ? activeRoomProfile.displayName : entry.senderName,
                authorInitials: entry.senderName.slice(0, 2) || 'US',
                authorAvatarGradient: 'from-[#0E4D34] to-[#10B981]',
                authorRank: 'verified',
                kind: 'text',
                text: entry.text,
                timestamp: formatPopChatTime(),
              });
            }
            if (incoming.length > 0) {
              setMessagesByChannel((prev) => {
                const existingIds = new Set((prev[channelId] || []).map((m) => m.id));
                const fresh = incoming.filter((m) => !existingIds.has(m.id));
                if (fresh.length === 0) return prev;
                return { ...prev, [channelId]: [...(prev[channelId] || []), ...fresh] };
              });
            }
          }
        },
        onPeersUpdated: (_peers, count) => {
          setOnlinePeerCount(Math.max(1, count));
          updateLiveSystemContext({
            chatActiveRoom: activeChannel.name,
            chatOnlinePeers: Math.max(1, count),
          });
        },
        onChatMessage: (entry) => {
          if (seenRealtimeMsgIdsRef.current.has(entry.id)) return;
          seenRealtimeMsgIdsRef.current.add(entry.id);
          const incomingMsg: PopChatMessage = {
            id: entry.id,
            channelId,
            authorName: entry.senderName,
            authorInitials: entry.senderName.slice(0, 2) || 'US',
            authorAvatarGradient: 'from-[#0E4D34] to-[#10B981]',
            authorRank: 'verified',
            kind: 'text',
            text: entry.text,
            timestamp: formatPopChatTime(),
          };
          setMessagesByChannel((prev) => {
            const existing = prev[channelId] || [];
            if (existing.some((m) => m.id === entry.id)) return prev;
            return { ...prev, [channelId]: [...existing, incomingMsg] };
          });
        },
        onRemoteStream: (peerId, stream, displayName) => {
          setRemoteMeetStreams((prev) => ({
            ...prev,
            [peerId]: { stream, name: displayName || 'ผู้ร่วมประชุม' },
          }));
        },
        onRemoteStreamEnded: (peerId) => {
          setRemoteMeetStreams((prev) => {
            if (!prev[peerId]) return prev;
            const next = { ...prev };
            delete next[peerId];
            return next;
          });
        },
      },
    });
    realtimeClientRef.current = client;
    client.connect();

    return () => {
      client.dispose();
      if (realtimeClientRef.current === client) {
        realtimeClientRef.current = null;
      }
      setRemoteMeetStreams({});
    };
  }, [activeChannel.id, activeChannel.name, activeRoomProfile.displayName]);

  // Real-Time WebRTC Media Capture + P2P Real-Time Priority when in PopMeet or Voice room
  useEffect(() => {
    const inMediaRoom = isMeetingView || isVoiceView;
    if (!inMediaRoom) {
      setMeetElapsedSec(0);
      if (localMeetStreamRef.current) {
        localMeetStreamRef.current.getTracks().forEach((t) => t.stop());
        localMeetStreamRef.current = null;
        setLocalMeetStream(null);
      }
      realtimeClientRef.current?.setLocalStream(null);
      realtimeClientRef.current?.closeAllPeerConnections();
      updateLiveSystemContext({ inRealTimeCall: false, activeCallType: 'none' });
      return;
    }

    const rtId = enterRealTimeSession(isMeetingView ? 'meeting' : 'call', `popmeet_${activeChannel.id}`);
    updateLiveSystemContext({
      inRealTimeCall: true,
      activeCallType: isMeetingView ? 'meeting' : 'voice',
    });

    let cancelled = false;
    const startMedia = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
      try {
        const constraints = getAdaptiveRealTimeConstraints(isMeetingView ? 'meeting' : 'call');
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.getAudioTracks().forEach((t) => {
          t.enabled = isMeetingView ? meetMicOn : !voiceMuted;
        });
        stream.getVideoTracks().forEach((t) => {
          t.enabled = isMeetingView ? meetCamOn : false;
        });
        localMeetStreamRef.current = stream;
        setLocalMeetStream(stream);
        realtimeClientRef.current?.setLocalStream(stream);
        void realtimeClientRef.current?.connectToAllPeers();
      } catch {
        // Gracefully stay in audio-less / avatar meeting mode if user denies camera/mic permission
      }
    };
    void startMedia();

    const timer = window.setInterval(() => {
      setMeetElapsedSec((prev) => prev + 1);
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      exitRealTimeSession(rtId);
      if (localMeetStreamRef.current) {
        localMeetStreamRef.current.getTracks().forEach((t) => t.stop());
        localMeetStreamRef.current = null;
        setLocalMeetStream(null);
      }
      realtimeClientRef.current?.setLocalStream(null);
      realtimeClientRef.current?.closeAllPeerConnections();
      updateLiveSystemContext({ inRealTimeCall: false, activeCallType: 'none' });
    };
  }, [isMeetingView, isVoiceView, activeChannel.id]);

  // Sync live Mic/Camera track mute states cleanly
  useEffect(() => {
    const stream = localMeetStreamRef.current;
    if (!stream) return;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = isMeetingView ? meetMicOn : !voiceMuted;
    });
    stream.getVideoTracks().forEach((t) => {
      t.enabled = isMeetingView ? meetCamOn : false;
    });
  }, [meetMicOn, meetCamOn, voiceMuted, isMeetingView]);

  useEffect(() => {
    if (!isMeetingView) return;
    const cycle = window.setInterval(() => {
      setCaptionIdx((prev) => {
        const nextIdx = (prev + 1) % LIVE_CAPTION_SCRIPT.length;
        const nextSpeaker = LIVE_CAPTION_SCRIPT[nextIdx].speaker;
        setMeetParticipants((parts) =>
          parts.map((p) => {
            if (p.isSelf) {
              return {
                ...p,
                isSpeaking: meetMicOn && nextSpeaker.includes('คุณ'),
              };
            }
            return {
              ...p,
              isSpeaking: !p.isMuted && nextSpeaker.includes(p.name.split(' ')[0]),
            };
          })
        );
        return nextIdx;
      });
    }, 4500);
    return () => window.clearInterval(cycle);
  }, [isMeetingView, meetMicOn]);

  // Sync self mic/cam/hand AND active room sub-profile live into participants grid
  useEffect(() => {
    setMeetParticipants((prev) =>
      prev.map((p) =>
        p.isSelf
          ? {
              ...p,
              name: activeRoomProfile.isSubProfile
                ? activeRoomProfile.displayName
                : `${activeRoomProfile.displayName} (คุณ)`,
              initials: activeRoomProfile.initials,
              avatarGradient: activeRoomProfile.avatarGradient,
              avatarImageUrl: activeRoomProfile.avatarImageUrl,
              avatarSymbol: activeRoomProfile.avatarSymbol,
              usePinkTikkyAvatar: activeRoomProfile.usePinkTikkyAvatar,
              isSubProfile: activeRoomProfile.isSubProfile,
              roleTitle: activeRoomProfile.roleLabel,
              isMuted: !meetMicOn,
              cameraOn: meetCamOn,
              handRaised: meetHandRaised,
              isSpeaking: meetMicOn ? p.isSpeaking : false,
            }
          : p
      )
    );
  }, [activeRoomProfile, meetMicOn, meetCamOn, meetHandRaised]);

  // Multi-Profile CRUD & Room Switching handlers
  const handleSelectRoomProfile = (roomId: string, profileId: string) => {
    setRoomProfileMap((prev) => ({ ...prev, [roomId]: profileId }));
    if (profileId === 'main') {
      flashBanner(`สลับกลับมาใช้โปรไฟล์หลัก "${currentUserName}" ในห้องนี้แล้ว`);
    } else {
      const target = subProfiles.find((s) => s.id === profileId);
      if (target) {
        flashBanner(
          `🎭 สลับใช้โปรไฟล์ย่อย "${target.displayName}" ในห้องนี้เรียบร้อย (ไม่กระทบโปรไฟล์หลัก)`
        );
      }
    }
  };

  const handleSaveSubProfile = (
    payload: Omit<MeetingSubProfile, 'id' | 'createdAt'>,
    editId?: string,
    activateImmediately = true
  ) => {
    const targetRoomId = profileModalRoomId || activeChannel.id;
    if (editId) {
      setSubProfiles((prev) =>
        prev.map((sp) => (sp.id === editId ? { ...sp, ...payload } : sp))
      );
      if (activateImmediately) {
        setRoomProfileMap((prev) => ({ ...prev, [targetRoomId]: editId }));
      }
      flashBanner(`✏️ อัปเดตโปรไฟล์ย่อย "${payload.displayName}" เรียบร้อยแล้ว`);
    } else {
      const newId = `sub_${Date.now()}`;
      const created: MeetingSubProfile = {
        ...payload,
        id: newId,
        createdAt: `วันนี้ ${formatPopChatTime()}`,
      };
      setSubProfiles((prev) => [created, ...prev]);
      if (activateImmediately) {
        setRoomProfileMap((prev) => ({ ...prev, [targetRoomId]: newId }));
      }
      flashBanner(
        `🎭 สร้างและใช้งานโปรไฟล์ย่อย "${payload.displayName}" ในห้องนี้ทันทีแล้วค่ะ`
      );
    }
  };

  const handleDeleteSubProfile = (profileId: string) => {
    setSubProfiles((prev) => prev.filter((sp) => sp.id !== profileId));
    setRoomProfileMap((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((roomKey) => {
        if (next[roomKey] === profileId) {
          next[roomKey] = 'main';
        }
      });
      return next;
    });
    flashBanner('ลบโปรไฟล์ย่อยเรียบร้อยแล้ว (ห้องที่เคยใช้สลับกลับเป็นโปรไฟล์หลัก)');
  };

  const handleSendMeetingChatMessage = () => {
    const trimmed = meetChatInput.trim();
    if (!trimmed) return;
    const msgId = `meet_msg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    seenRealtimeMsgIdsRef.current.add(msgId);
    const newMsg: PopChatMessage = {
      id: msgId,
      channelId: activeChannel.id,
      authorName: activeRoomProfile.displayName,
      authorInitials: activeRoomProfile.initials,
      authorAvatarGradient: activeRoomProfile.avatarGradient,
      authorAvatarImageUrl: activeRoomProfile.avatarImageUrl,
      authorAvatarSymbol: activeRoomProfile.avatarSymbol,
      authorUsePinkTikky: activeRoomProfile.usePinkTikkyAvatar,
      authorIsSubProfile: activeRoomProfile.isSubProfile,
      authorRank: 'commander',
      kind: 'text',
      text: trimmed,
      timestamp: formatPopChatTime(),
    };
    setMessagesByChannel((prev) => ({
      ...prev,
      [activeChannel.id]: [...(prev[activeChannel.id] || []), newMsg],
    }));
    const sentWs = realtimeClientRef.current?.sendChatMessage(trimmed, 'text', undefined, msgId);
    if (!sentWs && typeof navigator !== 'undefined' && navigator.onLine === false) {
      void enqueueDtnBundle({
        kind: 'message',
        data: { channelId: activeChannel.id, text: trimmed, author: activeRoomProfile.displayName },
        idempotencyKey: msgId,
      });
    }
    setMeetChatInput('');
  };

  // Team switching
  const handleSelectTeam = (teamId: string) => {
    setActiveTeamId(teamId);
    const firstPlanning =
      INITIAL_POPCHAT_CHANNELS.find(
        (c) => c.teamId === teamId && c.kind === 'text'
      ) || INITIAL_POPCHAT_CHANNELS.find((c) => c.teamId === teamId);
    if (firstPlanning) setActiveChannelId(firstPlanning.id);
    setActiveTab('chat');
    setSelectedAlbumId(null);
    setMobileDrawerOpen(false);
  };

  const handleSelectChannel = (channel: PopChatChannel) => {
    setActiveChannelId(channel.id);
    setMobileDrawerOpen(false);
    setStickerDrawerOpen(false);
    if (channel.kind === 'voice') {
      setVoiceConnectedChannelId(channel.id);
      flashBanner(`เชื่อมต่อ ${channel.name} แล้ว พูดคุยได้เลย!`);
    } else if (channel.kind === 'meeting') {
      setMeetingTitle(`${activeTeam.name} · ห้องประชุมใหญ่ PopMeet`);
      setActiveTab('chat');
    } else {
      setActiveTab('chat');
    }
  };

  const handleInstantCreateMeeting = () => {
    const meetingChan = teamChannels.find((c) => c.kind === 'meeting');
    if (meetingChan) {
      setActiveChannelId(meetingChan.id);
      setMeetingTitle(`ประชุมด่วน · ${activeTeam.name} (${formatPopChatTime()})`);
      setMeetMicOn(true);
      setMeetCamOn(true);
      setCaptionsEnabled(true);
      setMobileDrawerOpen(false);
      flashBanner('เปิดห้องประชุม PopMeet ทันทีพร้อมคำบรรยายสด ไทย/อังกฤษ แล้วค่ะ');
    }
  };

  // Send text message (broadcasts live via WebSocket across devices + DTN Black Box fallback if offline)
  const handleSendTextMessage = () => {
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    const msgId = `pc_msg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    seenRealtimeMsgIdsRef.current.add(msgId);
    const newMsg: PopChatMessage = {
      id: msgId,
      channelId: activeChannel.id,
      authorName: activeRoomProfile.displayName,
      authorInitials: activeRoomProfile.initials,
      authorAvatarGradient: activeRoomProfile.avatarGradient,
      authorAvatarImageUrl: activeRoomProfile.avatarImageUrl,
      authorAvatarSymbol: activeRoomProfile.avatarSymbol,
      authorUsePinkTikky: activeRoomProfile.usePinkTikkyAvatar,
      authorIsSubProfile: activeRoomProfile.isSubProfile,
      authorRank: 'commander',
      kind: 'text',
      text: trimmed,
      timestamp: formatPopChatTime(),
    };
    setMessagesByChannel((prev) => ({
      ...prev,
      [activeChannel.id]: [...(prev[activeChannel.id] || []), newMsg],
    }));
    const sentWs = realtimeClientRef.current?.sendChatMessage(trimmed, 'text', undefined, msgId);
    if (!sentWs && typeof navigator !== 'undefined' && navigator.onLine === false) {
      void enqueueDtnBundle({
        kind: 'message',
        data: { channelId: activeChannel.id, text: trimmed, author: activeRoomProfile.displayName },
        idempotencyKey: msgId,
      });
    }

    // Auto-extract URLs into Zero-Expiration Vault if user shares a link
    const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
    if (urlMatch) {
      const linkItem: PopChatAttachment = {
        id: `vault_link_${Date.now()}`,
        name: urlMatch[0],
        kind: 'link',
        url: urlMatch[0],
        sizeLabel: 'ลิงก์ถาวรจากห้องแชท',
        uploadedBy: activeRoomProfile.displayName,
        uploadedAt: `วันนี้ ${formatPopChatTime()}`,
        channelId: activeChannel.id,
      };
      setVaultByTeam((prev) => ({
        ...prev,
        [activeTeamId]: [linkItem, ...(prev[activeTeamId] || [])],
      }));
    }

    setChatInput('');
  };

  // Send real 3D Pink Tikky sticker into group chat
  const handleSendPinkTikkySticker = (pose: PinkTikkyPose, label: string) => {
    const newMsg: PopChatMessage = {
      id: `pc_stk_${Date.now()}`,
      channelId: activeChannel.id,
      authorName: activeRoomProfile.displayName,
      authorInitials: activeRoomProfile.initials,
      authorAvatarGradient: activeRoomProfile.avatarGradient,
      authorAvatarImageUrl: activeRoomProfile.avatarImageUrl,
      authorAvatarSymbol: activeRoomProfile.avatarSymbol,
      authorUsePinkTikky: activeRoomProfile.usePinkTikkyAvatar,
      authorIsSubProfile: activeRoomProfile.isSubProfile,
      authorRank: 'commander',
      kind: 'sticker',
      stickerPose: pose,
      stickerLabel: label,
      timestamp: formatPopChatTime(),
    };
    setMessagesByChannel((prev) => ({
      ...prev,
      [activeChannel.id]: [...(prev[activeChannel.id] || []), newMsg],
    }));
    setStickerDrawerOpen(false);
  };

  // Upload real file/image from device (registers in BOTH chat AND Zero-Expiration Vault!)
  const handleUploadFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    postToChat: boolean
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel =
      sizeKb >= 1024
        ? `${(sizeKb / 1024).toFixed(1)} MB · ถาวร`
        : `${sizeKb} KB · ถาวร`;

    const commitAttachment = (url: string) => {
      const attachment: PopChatAttachment = {
        id: `att_${Date.now()}`,
        name: file.name,
        kind: isImage ? 'image' : 'document',
        url,
        sizeLabel,
        uploadedBy: currentUserName,
        uploadedAt: `วันนี้ ${formatPopChatTime()}`,
        channelId: activeChannel.id,
      };
      setVaultByTeam((prev) => ({
        ...prev,
        [activeTeamId]: [attachment, ...(prev[activeTeamId] || [])],
      }));
      if (postToChat) {
        const msg: PopChatMessage = {
          id: `pc_file_${Date.now()}`,
          channelId: activeChannel.id,
          authorName: currentUserName,
          authorInitials: currentUserName.slice(0, 2) || 'คุณ',
          authorAvatarGradient: 'from-[#0E4D34] to-[#D4AF37]',
          authorRank: 'commander',
          kind: isImage ? 'image' : 'file',
          text: isImage
            ? `ส่งรูปภาพ "${file.name}" (บันทึกเข้าคลังไฟล์ถาวรแล้ว)`
            : `แนบเอกสาร "${file.name}" (เก็บถาวรไม่มีวันหมดอายุ)`,
          attachment,
          timestamp: formatPopChatTime(),
        };
        setMessagesByChannel((prev) => ({
          ...prev,
          [activeChannel.id]: [...(prev[activeChannel.id] || []), msg],
        }));
      }
      flashBanner(`บันทึก "${file.name}" เข้าคลังไฟล์ถาวรเรียบร้อยแล้ว`);
    };

    if (isImage) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') commitAttachment(reader.result);
      };
      reader.readAsDataURL(file);
    } else {
      const blobUrl = URL.createObjectURL(file);
      commitAttachment(blobUrl);
    }
  };

  // Add permanent link to Vault
  const handleAddVaultLink = () => {
    const trimmed = newVaultLink.trim();
    if (!trimmed) return;
    const normalizedUrl = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const item: PopChatAttachment = {
      id: `vl_${Date.now()}`,
      name: normalizedUrl,
      kind: 'link',
      url: normalizedUrl,
      sizeLabel: 'ลิงก์ถาวร',
      uploadedBy: currentUserName,
      uploadedAt: `วันนี้ ${formatPopChatTime()}`,
      channelId: activeChannel.id,
    };
    setVaultByTeam((prev) => ({
      ...prev,
      [activeTeamId]: [item, ...(prev[activeTeamId] || [])],
    }));
    setNewVaultLink('');
    flashBanner('บันทึกลิงก์เข้าคลังไฟล์ถาวรเรียบร้อยแล้ว');
  };

  // Albums: create album & upload photo into album
  const handleCreateAlbum = () => {
    const title = newAlbumTitle.trim();
    if (!title) return;
    const album: PopChatAlbum = {
      id: `alb_${Date.now()}`,
      teamId: activeTeamId,
      title,
      description: newAlbumDesc.trim() || 'อัลบั้มเก็บรูปภาพงานของทีม (ไม่มีวันหมดอายุ)',
      createdBy: currentUserName,
      createdAt: `วันนี้ ${formatPopChatTime()}`,
      photos: [],
    };
    setAlbumsByTeam((prev) => ({
      ...prev,
      [activeTeamId]: [album, ...(prev[activeTeamId] || [])],
    }));
    setNewAlbumTitle('');
    setNewAlbumDesc('');
    setCreatingAlbum(false);
    setSelectedAlbumId(album.id);
    flashBanner(`สร้างอัลบั้ม "${title}" เรียบร้อยแล้ว`);
  };

  const handleAddAlbumPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedAlbumId) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      const newPhoto = {
        id: `ph_${Date.now()}`,
        url: dataUrl,
        caption: file.name.replace(/\.[^.]+$/, ''),
        uploadedBy: currentUserName,
        uploadedAt: `วันนี้ ${formatPopChatTime()}`,
      };
      setAlbumsByTeam((prev) => ({
        ...prev,
        [activeTeamId]: (prev[activeTeamId] || []).map((alb) =>
          alb.id === selectedAlbumId
            ? { ...alb, photos: [newPhoto, ...alb.photos] }
            : alb
        ),
      }));
      // Also archive in Zero-Expiration Vault
      setVaultByTeam((prev) => ({
        ...prev,
        [activeTeamId]: [
          {
            id: `v_alb_${Date.now()}`,
            name: file.name,
            kind: 'image',
            url: dataUrl,
            sizeLabel: 'รูปในอัลบั้ม · ถาวร',
            uploadedBy: currentUserName,
            uploadedAt: `วันนี้ ${formatPopChatTime()}`,
            channelId: activeChannel.id,
          },
          ...(prev[activeTeamId] || []),
        ],
      }));
      flashBanner('เพิ่มรูปภาพลงอัลบั้มและคลังไฟล์ถาวรแล้ว');
    };
    reader.readAsDataURL(file);
  };

  // Team Notes CRUD
  const handleAddTeamNote = () => {
    const title = newNoteTitle.trim();
    const content = newNoteContent.trim();
    if (!title || !content) return;
    const note: PopChatTeamNote = {
      id: `tn_${Date.now()}`,
      teamId: activeTeamId,
      title,
      content,
      authorName: currentUserName,
      authorRank: 'commander',
      createdAt: `วันนี้ ${formatPopChatTime()}`,
      pinned: true,
    };
    setNotesByTeam((prev) => ({
      ...prev,
      [activeTeamId]: [note, ...(prev[activeTeamId] || [])],
    }));
    setNewNoteTitle('');
    setNewNoteContent('');
    flashBanner('ปักหมุดโน้ตประกาศกลุ่มเรียบร้อยแล้ว');
  };

  const handleTogglePinNote = (noteId: string) => {
    setNotesByTeam((prev) => ({
      ...prev,
      [activeTeamId]: (prev[activeTeamId] || []).map((n) =>
        n.id === noteId ? { ...n, pinned: !n.pinned } : n
      ),
    }));
  };

  const handleDeleteNote = (noteId: string) => {
    setNotesByTeam((prev) => ({
      ...prev,
      [activeTeamId]: (prev[activeTeamId] || []).filter((n) => n.id !== noteId),
    }));
    setConfirmDeleteNoteId(null);
  };

  // Team Polls: Create & Vote
  const handleCreatePoll = () => {
    const q = pollQuestion.trim();
    const cleanedOptions = pollOptionsDraft.map((o) => o.trim()).filter(Boolean);
    if (!q || cleanedOptions.length < 2) {
      flashBanner('กรุณากรอกคำถามและตัวเลือกอย่างน้อย 2 ข้อ');
      return;
    }
    const targetChannelId =
      activeChannel.kind === 'text' || activeChannel.kind === 'announcement'
        ? activeChannel.id
        : textChannels[1]?.id || textChannels[0].id;

    const newPoll: PopChatPoll = {
      id: `poll_${Date.now()}`,
      teamId: activeTeamId,
      channelId: targetChannelId,
      question: q,
      createdBy: currentUserName,
      createdAt: `วันนี้ ${formatPopChatTime()}`,
      options: cleanedOptions.map((label, idx) => ({
        id: `opt_${Date.now()}_${idx}`,
        label,
        votes: 0,
      })),
    };
    setPolls((prev) => [newPoll, ...prev]);
    // Post poll card right into the active text channel!
    const pollMsg: PopChatMessage = {
      id: `pc_poll_${Date.now()}`,
      channelId: targetChannelId,
      authorName: currentUserName,
      authorInitials: currentUserName.slice(0, 2) || 'คุณ',
      authorAvatarGradient: 'from-[#0E4D34] to-[#D4AF37]',
      authorRank: 'commander',
      kind: 'poll',
      pollId: newPoll.id,
      timestamp: formatPopChatTime(),
    };
    setMessagesByChannel((prev) => ({
      ...prev,
      [targetChannelId]: [...(prev[targetChannelId] || []), pollMsg],
    }));

    setPollQuestion('');
    setPollOptionsDraft(['', '']);
    setCreatingPoll(false);
    flashBanner('สร้างโพลโหวตและส่งเข้าห้องแชทกลุ่มแล้ว');
  };

  const handleVotePoll = (pollId: string, optionId: string) => {
    setPolls((prev) =>
      prev.map((poll) => {
        if (poll.id !== pollId) return poll;
        return {
          ...poll,
          options: poll.options.map((opt) => {
            if (opt.id === optionId) {
              if (opt.votedByMe) {
                return { ...opt, votes: Math.max(0, opt.votes - 1), votedByMe: false };
              }
              return { ...opt, votes: opt.votes + 1, votedByMe: true };
            }
            if (opt.votedByMe) {
              return { ...opt, votes: Math.max(0, opt.votes - 1), votedByMe: false };
            }
            return opt;
          }),
        };
      })
    );
  };

  // Reactions on group messages
  const handleToggleMsgReaction = (msgId: string, emoji: string) => {
    setMessagesByChannel((prev) => ({
      ...prev,
      [activeChannel.id]: (prev[activeChannel.id] || []).map((m) => {
        if (m.id !== msgId) return m;
        const nextReactions = { ...(m.reactions || {}) };
        nextReactions[emoji] = (nextReactions[emoji] || 0) + 1;
        return { ...m, reactions: nextReactions };
      }),
    }));
  };

  // Save AI Meeting Summary directly to Team Pinned Notes
  const handleSaveAiSummaryToNotes = () => {
    const topPoll = teamPolls[0];
    const leadingOption = topPoll
      ? [...topPoll.options].sort((a, b) => b.votes - a.votes)[0]
      : null;
    const summaryText = [
      `• ห้องประชุม: ${meetingTitle}`,
      `• ผู้เข้าร่วม: ${meetParticipants.length} คน (บันทึกคำบรรยายสด ไทย/อังกฤษ ครบถ้วน)`,
      `• ประเด็นสำคัญ: ยืนยันโครงสร้างห้องงานแยกหมวดหมู่ + คลังไฟล์ถาวรไม่มีวันหมดอายุ`,
      leadingOption
        ? `• มติโพลล่าสุด (${topPoll.question}): นำโดย "${leadingOption.label}" (${leadingOption.votes} โหวต)`
        : `• มติที่ประชุม: เดินหน้าเปิดใช้งาน PopChat & PopMeet เต็มรูปแบบ`,
      `• Action Items: 1) อัปโหลดไฟล์สเปกเข้าคลังถาวร 2) ทดสอบ Drop-in Voice 3) แชร์สรุปให้ทีมงาน`,
    ].join('\n');

    const newNote: PopChatTeamNote = {
      id: `ai_sum_${Date.now()}`,
      teamId: activeTeamId,
      title: `📝 สรุปประชุม AI · ${meetingTitle} (${formatPopChatTime()})`,
      content: summaryText,
      authorName: 'น้องพิงค์ ทิกกี้ AI',
      authorRank: 'verified',
      createdAt: `วันนี้ ${formatPopChatTime()}`,
      pinned: true,
    };

    setNotesByTeam((prev) => ({
      ...prev,
      [activeTeamId]: [newNote, ...(prev[activeTeamId] || [])],
    }));
    flashBanner('บันทึกสรุปการประชุม AI ลงในโน้ตปักหมุดของทีมเรียบร้อยแล้ว');
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const currentCaption = LIVE_CAPTION_SCRIPT[captionIdx % LIVE_CAPTION_SCRIPT.length];

  // Reusable inline Poll Card
  const renderPollCard = (poll: PopChatPoll) => {
    const totalVotes = poll.options.reduce((sum, o) => sum + o.votes, 0);
    return (
      <div
        key={poll.id}
        className="w-full max-w-md rounded-2xl bg-white border-2 border-[#D4AF37]/80 p-3.5 shadow-sm space-y-2.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#B68816]">
            <BarChart3 className="w-4 h-4 text-[#D4AF37]" />
            <span>โพลโหวตลงมติทีม · {totalVotes} โหวต</span>
          </div>
          <span className="text-[10px] font-semibold text-[#7A8C84]">{poll.createdAt}</span>
        </div>
        <h4 className="text-sm font-extrabold text-[#0E4D34] leading-snug">
          {poll.question}
        </h4>
        <div className="space-y-1.5">
          {poll.options.map((opt) => {
            const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleVotePoll(poll.id, opt.id)}
                className={`relative w-full text-left rounded-xl border p-2.5 overflow-hidden transition-all cursor-pointer ${
                  opt.votedByMe
                    ? 'border-[#0E4D34] bg-[#FFF5F6]'
                    : 'border-[#F0D5DF] bg-[#FFFDFD] hover:border-[#D4AF37]'
                }`}
              >
                <div
                  style={{ width: `${pct}%` }}
                  className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                    opt.votedByMe ? 'bg-[#FFE4EC]' : 'bg-[#F6EDE0]/75'
                  }`}
                />
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0E4D34] flex items-center gap-1.5">
                    {opt.votedByMe && (
                      <span className="w-4 h-4 rounded-full bg-[#0E4D34] text-[#F6D87E] inline-flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                    <span>{opt.label}</span>
                  </span>
                  <span className="text-xs font-extrabold text-[#0E4D34] shrink-0 tabular-nums">
                    {pct}% ({opt.votes})
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        <p className="text-[10px] text-[#6B7F76]">
          สร้างโดย {poll.createdBy} · แตะตัวเลือกเพื่อโหวตหรือเปลี่ยนคะแนน
        </p>
      </div>
    );
  };

  // Reusable Sidebar Content (Desktop Left Rail + Mobile Drawer)
  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#FFF5F6] border-r border-[#D4AF37]/45">
      {/* Team Switcher */}
      <div className="p-3 bg-[#0E4D34] text-white border-b-2 border-[#D4AF37]/80 space-y-2">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#F6D87E]/90">
          ทีม & คอมมูนิตี้ของคุณ
        </p>
        <div className="space-y-1.5">
          {INITIAL_POPCHAT_TEAMS.map((team) => {
            const active = team.id === activeTeamId;
            return (
              <button
                key={team.id}
                type="button"
                onClick={() => handleSelectTeam(team.id)}
                className={`w-full p-2 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-white/15 border-[#D4AF37] shadow-sm'
                    : 'bg-white/5 border-transparent hover:bg-white/10'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl bg-gradient-to-br ${team.accentGradient} border border-[#D4AF37]/90 text-white font-extrabold text-xs flex items-center justify-center shrink-0`}
                >
                  {team.shortCode}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-white truncate">{team.name}</p>
                  <p className="text-[10px] text-[#F6D87E] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#10B981] inline-block" />
                    <span>
                      {team.onlineCount} ออนไลน์ · {team.memberCount} คน
                    </span>
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Channels List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* Category 1: Text & Announcement Channels */}
        <div>
          <p className="px-2 mb-1.5 text-[11px] font-extrabold text-[#0E4D34]/80 flex items-center gap-1">
            <span>📋</span>
            <span>ห้องงานและประกาศ</span>
          </p>
          <div className="space-y-1">
            {textChannels.map((ch) => {
              const active = activeChannel.id === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleSelectChannel(ch)}
                  className={`w-full px-2.5 py-2.5 rounded-xl text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#FFE4EC] text-[#0E4D34] border border-[#FF85CE]/80 font-extrabold shadow-2xs'
                      : 'text-[#2C473C] hover:bg-white/80 font-semibold border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 text-xs">
                    {ch.kind === 'announcement' ? (
                      <Megaphone className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    ) : (
                      <Hash className="w-4 h-4 text-[#0E4D34]/70 shrink-0" />
                    )}
                    <span className="truncate">{ch.name}</span>
                  </span>
                  {ch.unreadCount && !active ? (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF85CE] text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
                      {ch.unreadCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category 2: Voice & Meeting Channels + Pre-Join Meeting Profile Controls */}
        <div>
          <div className="px-2 mb-1.5 flex items-center justify-between gap-1">
            <p className="text-[11px] font-extrabold text-[#0E4D34]/80 flex items-center gap-1">
              <span>🔊</span>
              <span>ห้องเสียงและประชุมสด</span>
            </p>
            <button
              type="button"
              onClick={() => {
                const defaultMeet =
                  voiceMeetingChannels.find((c) => c.kind === 'meeting') ||
                  voiceMeetingChannels[0] ||
                  activeChannel;
                setProfileModalRoomId(defaultMeet.id);
              }}
              className="px-2 py-0.5 rounded-full bg-[#FFFBE6] hover:bg-[#FFE4EC] border border-[#D4AF37] text-[10px] font-extrabold text-[#0E4D34] cursor-pointer"
              title="ตั้งค่าโปรไฟล์ย่อยก่อนเข้าห้องประชุม"
            >
              🎭 โปรไฟล์
            </button>
          </div>
          <div className="space-y-1.5">
            {voiceMeetingChannels.map((ch) => {
              const active = activeChannel.id === ch.id;
              const isConnectedVoice = voiceConnectedChannelId === ch.id;
              const chProfile = resolveRoomProfile(ch.id);
              return (
                <div
                  key={ch.id}
                  className={`rounded-xl border transition-all overflow-hidden ${
                    active
                      ? 'bg-[#0E4D34] text-[#F6D87E] border-[#D4AF37] shadow-sm'
                      : isConnectedVoice
                        ? 'bg-[#FFE4EC] text-[#0E4D34] border-[#FF85CE]'
                        : 'bg-white/85 hover:bg-white text-[#0E4D34] border-[#EED6DF]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectChannel(ch)}
                    className="w-full px-2.5 pt-2.5 pb-1.5 text-left cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 min-w-0 text-xs font-extrabold">
                        {ch.kind === 'voice' ? (
                          <Volume2 className="w-4 h-4 shrink-0 text-[#D4AF37]" />
                        ) : (
                          <Video className="w-4 h-4 shrink-0 text-[#FF85CE]" />
                        )}
                        <span className="truncate">{ch.name}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    </div>
                    <p
                      className={`mt-1 text-[10px] ${
                        active ? 'text-white/80' : 'text-[#5C7369]'
                      }`}
                    >
                      {ch.kind === 'voice'
                        ? isConnectedVoice
                          ? '🟢 เชื่อมต่อเสียงอยู่ · 3 คนในห้อง'
                          : 'แตะเพื่อเข้าคุยเสียงทันที · 2 คนกำลังคุย'
                        : '🟢 พร้อมประชุม · คำบรรยายสด TH/EN'}
                    </p>
                  </button>

                  {/* Pre-Join Room Sub-Profile Strip */}
                  <div
                    className={`px-2.5 py-1.5 border-t flex items-center justify-between gap-1.5 ${
                      active
                        ? 'border-white/15 bg-black/15'
                        : 'border-[#F4DCE6] bg-[#FFF8FA]'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold truncate ${
                        active ? 'text-[#F6D87E]' : 'text-[#5B7268]'
                      }`}
                    >
                      {chProfile.isSubProfile
                        ? `🎭 ${chProfile.displayName}`
                        : `👤 ${chProfile.displayName}`}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setProfileModalRoomId(ch.id);
                      }}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#D4AF37] text-[#0E4D34]'
                          : 'bg-[#FFFBE6] hover:bg-[#FFE4EC] border border-[#D4AF37]/70 text-[#0E4D34]'
                      }`}
                    >
                      🎭 โปรไฟล์ห้องประชุม
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Persistent Active Drop-in Voice Bar */}
      {voiceConnectedChannelId && (
        <div className="shrink-0 p-2.5 bg-[#0E4D34] border-t-2 border-[#D4AF37] text-white flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold text-[#F6D87E] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
              <span className="truncate">กำลังคุยเสียง (Drop-in)</span>
            </p>
            <p className="text-[10px] text-white/75 truncate">{activeTeam.name}</p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setVoiceMuted((v) => !v)}
              aria-label="เปิดปิดไมค์"
              className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                voiceMuted ? 'bg-[#E11D48] text-white' : 'bg-white/15 text-[#F6D87E]'
              }`}
            >
              {voiceMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setVoiceConnectedChannelId(null);
                flashBanner('ออกจากห้องเสียง Drop-in Voice แล้ว');
              }}
              aria-label="ออกจากห้องเสียง"
              className="w-8 h-8 rounded-full bg-[#E11D48] hover:bg-[#BE123C] text-white flex items-center justify-center cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <section className="rounded-[26px] overflow-hidden border-2 border-[#D4AF37]/75 bg-[#FFF5F6] shadow-[0_18px_48px_rgba(14,77,52,0.16)] flex flex-col min-h-[76vh] lg:h-[calc(100vh-148px)]">
      {/* =================================================================== */}
      {/* TOP WORKSPACE HEADER                                                */}
      {/* =================================================================== */}
      <header className="shrink-0 bg-[#0E4D34] text-white px-3 sm:px-5 py-3 border-b-2 border-[#D4AF37] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onReturnToHub}
            className="h-9 px-3 rounded-xl bg-white/12 hover:bg-white/20 border border-[#D4AF37]/50 text-[#F6D87E] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">PopSocial Hub</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="เลือกทีมและห้องแชท"
            className="lg:hidden h-9 px-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-[#D4AF37]/50 text-[#F6D87E] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Menu className="w-4 h-4" />
            <span>ห้อง</span>
          </button>

          <div className="min-w-0 pl-1">
            <h1 className="text-sm sm:text-base font-extrabold text-white truncate flex items-center gap-1.5">
              <span>PopChat & PopMeet</span>
              <span className="hidden md:inline text-xs font-semibold text-[#F6D87E]/90">
                · {activeTeam.name}
              </span>
            </h1>
            <p className="text-[11px] text-[#F6D87E]/90 truncate">
              {activeChannel.kind === 'announcement'
                ? '📢 '
                : activeChannel.kind === 'voice'
                  ? '🔊 '
                  : activeChannel.kind === 'meeting'
                    ? '🎥 '
                    : '# '}
              {activeChannel.name}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleInstantCreateMeeting}
          className="h-9 sm:h-10 px-3.5 rounded-xl bg-gradient-to-r from-[#F6D87E] to-[#D4AF37] hover:brightness-105 text-[#0E4D34] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.8]" />
          <span>สร้างห้องประชุมทันที</span>
        </button>
      </header>

      {/* Inline status notification banner */}
      {inlineBanner && (
        <div className="shrink-0 bg-[#FFFBE6] border-b border-[#D4AF37] px-4 py-2 text-xs font-extrabold text-[#0E4D34] flex items-center justify-between gap-2">
          <span>✨ {inlineBanner}</span>
          <button
            type="button"
            onClick={() => setInlineBanner(null)}
            className="text-[#0E4D34]/60 hover:text-[#0E4D34] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* MAIN 2-PANE BODY (Sidebar + Active Channel / Meeting Stage)         */}
      {/* =================================================================== */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop Persistent Sidebar */}
        <aside className="hidden lg:block w-[276px] shrink-0 h-full">
          {renderSidebarContent()}
        </aside>

        {/* Mobile Slide-Over Channel Drawer */}
        {mobileDrawerOpen && (
          <div
            className="lg:hidden fixed inset-0 z-[130] bg-black/45 flex"
            onClick={() => setMobileDrawerOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-[82%] max-w-[310px] h-full shadow-2xl relative"
            >
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="ปิดรายการห้อง"
                className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              {renderSidebarContent()}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* RIGHT PANE A: POPMEET CONFERENCE ROOM                             */}
        {/* ================================================================= */}
        {isMeetingView ? (
          <div className="flex-1 flex flex-col min-w-0 bg-gradient-to-b from-[#0C3F2B] via-[#0A3222] to-[#072318] text-white overflow-hidden">
            {/* Conference Top Bar */}
            <div className="shrink-0 px-4 py-3 border-b border-[#D4AF37]/35 flex flex-wrap items-center justify-between gap-2 bg-black/20">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-[#FF85CE] text-white text-[10px] font-extrabold">
                    LIVE MEET
                  </span>
                  <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                    {meetingTitle}
                  </h2>
                </div>
                <p className="text-[11px] text-[#F6D87E]/90 mt-0.5 tabular-nums">
                  ผู้เข้าร่วม {meetParticipants.length} คน · เวลาประชุม{' '}
                  {formatTimer(meetElapsedSec)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Meeting Multi-Profile Top Button (Before/During Meeting) */}
                <button
                  type="button"
                  onClick={() => setProfileModalRoomId(activeChannel.id)}
                  className={`h-9 px-3 rounded-full border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all shadow-xs ${
                    activeRoomProfile.isSubProfile
                      ? 'bg-gradient-to-r from-[#FFFBE6] to-[#FFE4EC] border-[#D4AF37] text-[#0E4D34]'
                      : 'bg-white/12 hover:bg-white/20 border-[#D4AF37]/80 text-[#F6D87E]'
                  }`}
                  title="ตั้งค่าโปรไฟล์เฉพาะห้องประชุม (ไม่กระทบโปรไฟล์หลัก)"
                >
                  <span>🎭 โปรไฟล์ห้องประชุม</span>
                  {activeRoomProfile.isSubProfile && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#0E4D34] text-[#F6D87E] text-[10px] max-w-[110px] truncate">
                      {activeRoomProfile.displayName}
                    </span>
                  )}
                </button>
                {captionsEnabled && (
                  <span className="px-2.5 py-1 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/75 text-[#F6D87E] text-[11px] font-bold">
                    💬 คำบรรยายสด TH/EN เปิดอยู่
                  </span>
                )}
              </div>
            </div>

            {/* Conference Content Area (Optional Screen Share + Participant Grid + Optional AI Summary) */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4">
              {/* Screen Share Deck */}
              {meetScreenShare && (
                <div className="rounded-2xl bg-[#FFF5F6] text-[#0E4D34] border-2 border-[#D4AF37] p-4 sm:p-5 shadow-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D4AF37]/40">
                    <div className="flex items-center gap-2">
                      <MonitorUp className="w-4 h-4 text-[#0E4D34]" />
                      <span className="text-xs font-extrabold">
                        กำลังแชร์หน้าจอโดย {activeRoomProfile.displayName} (สไลด์{' '}
                        {screenSlideIdx + 1}/{SCREEN_SHARE_SLIDES.length})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setScreenSlideIdx(
                            (i) =>
                              (i - 1 + SCREEN_SHARE_SLIDES.length) %
                              SCREEN_SHARE_SLIDES.length
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#FFE4EC] text-[#0E4D34] text-xs font-bold cursor-pointer"
                      >
                        ก่อนหน้า
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setScreenSlideIdx((i) => (i + 1) % SCREEN_SHARE_SLIDES.length)
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#0E4D34] text-[#F6D87E] text-xs font-bold cursor-pointer"
                      >
                        สไลด์ถัดไป
                      </button>
                    </div>
                  </div>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#0E4D34]">
                    {SCREEN_SHARE_SLIDES[screenSlideIdx].title}
                  </h3>
                  <p className="text-xs font-semibold text-[#8F6510]">
                    {SCREEN_SHARE_SLIDES[screenSlideIdx].subtitle}
                  </p>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-[#1E3B2F] list-disc pl-5">
                    {SCREEN_SHARE_SLIDES[screenSlideIdx].bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* AI Meeting Summary Drawer Card */}
              {aiSummaryOpen && (
                <div className="rounded-2xl bg-[#FFFBE6] text-[#0E4D34] border-2 border-[#D4AF37] p-4 shadow-xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#B68816]" />
                      <h3 className="text-sm font-extrabold">
                        📝 สรุปการประชุมอัตโนมัติ (PopMeet AI Summary)
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAiSummaryOpen(false)}
                      className="text-xs font-bold text-[#0E4D34]/70 hover:text-[#0E4D34] cursor-pointer"
                    >
                      ซ่อน
                    </button>
                  </div>
                  <div className="text-xs leading-relaxed space-y-1.5 text-[#1F3A2F]">
                    <p>
                      <strong>ประเด็นหลัก:</strong> สรุปโครงสร้างห้องแชทกลุ่มสไตล์ LINE ผสม Discord
                      พร้อมเปิดคลังไฟล์ถาวรไม่มีวันหมดอายุและคำบรรยายสดสองภาษา ไทย/อังกฤษ
                    </p>
                    <p>
                      <strong>มติที่ประชุม & Action Items:</strong> 1) ย้ายเอกสารหลักทั้งหมดเข้า Zero-Expiration
                      Vault · 2) ปักหมุดโพลโหวตวันเปิดตัว · 3) ใช้ห้อง Drop-in Voice สำหรับอัปเดตงานด่วน
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleSaveAiSummaryToNotes}
                      className="px-3.5 py-2 rounded-xl bg-[#0E4D34] hover:bg-[#0B3B28] text-[#F6D87E] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pin className="w-3.5 h-3.5" />
                      <span>บันทึกลงโน้ตปักหมุดของทีม</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Participant Grid View with Gold Speaking Halo & Rank Badges */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {meetParticipants.map((p) => {
                  const rankMeta = MEMBER_RANK_META[p.rank];
                  return (
                    <div
                      key={p.id}
                      className={`relative rounded-2xl p-3.5 flex flex-col items-center justify-between min-h-[175px] sm:min-h-[196px] border-2 transition-all ${
                        p.isSpeaking
                          ? 'bg-[#12553B] border-[#D4AF37] shadow-[0_0_26px_rgba(212,175,55,0.5)]'
                          : 'bg-white/8 border-white/15'
                      }`}
                    >
                      {/* Top row: Rank badge + Raised hand */}
                      <div className="w-full flex items-center justify-between gap-1">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold truncate max-w-[78%] ${rankMeta.pillClass}`}
                        >
                          {rankMeta.icon} {rankMeta.label}
                        </span>
                        {p.handRaised && (
                          <span
                            title="ยกมือขอพูด"
                            className="px-1.5 py-0.5 rounded-full bg-[#FF85CE] text-white text-[10px] font-extrabold animate-bounce"
                          >
                            ✋
                          </span>
                        )}
                      </div>

                      {/* Live WebRTC Self Camera or Avatar with Glowing Metallic Gold Speaking Ring */}
                      {p.isSelf && localMeetStream && meetCamOn ? (
                        <div className="relative my-2 w-full h-28 sm:h-32 rounded-xl overflow-hidden border-2 border-[#D4AF37]/80 bg-black">
                          <video
                            autoPlay
                            playsInline
                            muted
                            ref={(el) => {
                              if (el && el.srcObject !== localMeetStream) {
                                el.srcObject = localMeetStream;
                                void el.play().catch(() => {});
                              }
                            }}
                            className="w-full h-full object-cover scale-x-[-1]"
                          />
                          <span className="absolute bottom-1 right-1.5 px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-bold text-emerald-300">
                            WebRTC สด · {onlinePeerCount} คนในห้อง
                          </span>
                        </div>
                      ) : (
                        <div className="relative my-2 flex items-center justify-center">
                          {p.isSpeaking && (
                            <span className="absolute -inset-2 rounded-full border-2 border-[#D4AF37] animate-ping opacity-55" />
                          )}
                          <div
                            className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br ${p.avatarGradient} flex items-center justify-center text-lg sm:text-xl font-extrabold text-white overflow-hidden transition-all ${
                              p.isSpeaking
                                ? 'ring-4 ring-[#D4AF37] shadow-[0_0_24px_rgba(212,175,55,0.85)]'
                                : 'ring-2 ring-white/25'
                            }`}
                          >
                            {p.avatarImageUrl ? (
                              <img
                                src={p.avatarImageUrl}
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                            ) : p.isAI || p.usePinkTikkyAvatar ? (
                              <PinkTikkyAvatar size={80} />
                            ) : p.avatarSymbol ? (
                              <span className="text-2xl sm:text-3xl">{p.avatarSymbol}</span>
                            ) : (
                              <span>{p.initials}</span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Footer: Name + Sub-Profile Badge + Speaking/Mute indicator */}
                      <div className="w-full text-center">
                        <p className="text-xs sm:text-sm font-extrabold text-white truncate flex items-center justify-center gap-1">
                          <span className="truncate">{p.name}</span>
                          {p.isSubProfile && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#FF85CE] text-white text-[9px] font-extrabold shrink-0">
                              🎭 ย่อย
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-[#F6D87E]/85 flex items-center justify-center gap-1 mt-0.5">
                          {p.isMuted ? (
                            <>
                              <MicOff className="w-3 h-3 text-[#FF85CE]" />
                              <span>ปิดไมค์</span>
                            </>
                          ) : p.isSpeaking ? (
                            <>
                              <Volume2 className="w-3 h-3 text-[#F6D87E]" />
                              <span className="font-bold">กำลังพูด...</span>
                            </>
                          ) : (
                            <span className="truncate">{p.roleTitle}</span>
                          )}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {Object.entries(remoteMeetStreams).map(([peerId, remote]) => (
                  <div
                    key={`rtc_${peerId}`}
                    className="relative rounded-2xl p-2.5 flex flex-col items-center justify-between min-h-[175px] sm:min-h-[196px] border-2 border-[#D4AF37] bg-[#12553B] shadow-[0_0_24px_rgba(212,175,55,0.4)] overflow-hidden"
                  >
                    <div className="w-full flex items-center justify-between gap-1 mb-1">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/30 text-emerald-100 border border-emerald-300/40 truncate">
                        🔴 WebRTC สด
                      </span>
                    </div>
                    <div className="w-full h-28 sm:h-32 rounded-xl overflow-hidden bg-black border border-[#D4AF37]/60">
                      <video
                        autoPlay
                        playsInline
                        ref={(el) => {
                          if (el && el.srcObject !== remote.stream) {
                            el.srcObject = remote.stream;
                            void el.play().catch(() => {});
                          }
                        }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="mt-1.5 text-xs font-extrabold text-white truncate w-full text-center">
                      {remote.name}
                    </p>
                  </div>
                ))}
              </div>

              {/* In-Meeting Live Chat Panel (Uses Active Meeting Sub-Profile Immediately) */}
              {meetChatOpen && (
                <div className="rounded-2xl bg-[#FFF5F6] text-[#0E4D34] border-2 border-[#D4AF37] shadow-xl overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-[#0E4D34] text-white flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <MessageCircle className="w-4 h-4 text-[#F6D87E] shrink-0" />
                      <span className="text-xs font-extrabold truncate">
                        แชทในห้องประชุม · ส่งในชื่อ:{' '}
                        <span className="text-[#F6D87E]">
                          {activeRoomProfile.displayName}
                        </span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMeetChatOpen(false)}
                      className="text-xs font-bold text-[#F6D87E] hover:underline cursor-pointer shrink-0"
                    >
                      ซ่อน
                    </button>
                  </div>

                  <div className="max-h-48 overflow-y-auto p-3 space-y-2.5">
                    {channelMessages.length === 0 ? (
                      <p className="text-xs text-[#60766C] text-center py-3">
                        ยังไม่มีข้อความในห้องประชุมนี้ ลองส่งข้อความด้วยโปรไฟล์ย่อยของคุณได้เลยค่ะ
                      </p>
                    ) : (
                      channelMessages.map((msg) => (
                        <div key={msg.id} className="flex items-start gap-2">
                          <div
                            className={`w-8 h-8 rounded-full bg-gradient-to-br ${msg.authorAvatarGradient} border border-[#D4AF37] text-white text-[11px] font-extrabold flex items-center justify-center overflow-hidden shrink-0`}
                          >
                            {msg.authorAvatarImageUrl ? (
                              <img
                                src={msg.authorAvatarImageUrl}
                                alt={msg.authorName}
                                className="w-full h-full object-cover"
                              />
                            ) : msg.isAI || msg.authorUsePinkTikky ? (
                              <PinkTikkyAvatar size={32} />
                            ) : msg.authorAvatarSymbol ? (
                              <span className="text-sm">{msg.authorAvatarSymbol}</span>
                            ) : (
                              msg.authorInitials
                            )}
                          </div>
                          <div className="min-w-0 flex-1 bg-white rounded-xl px-3 py-1.5 border border-[#F0D3DF]">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] font-extrabold text-[#0E4D34]">
                                {msg.authorName}
                              </span>
                              {msg.authorIsSubProfile && (
                                <span className="px-1.5 py-0.5 rounded-full bg-[#FFE4EC] text-[#B82D65] text-[9px] font-extrabold">
                                  🎭 โปรไฟล์ย่อย
                                </span>
                              )}
                              <span className="text-[10px] text-[#7A8C84]">
                                {msg.timestamp}
                              </span>
                            </div>
                            <p className="text-xs text-[#1D3A2E] mt-0.5 break-words">
                              {msg.text}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="p-2.5 bg-white border-t border-[#F0D3DF] flex items-center gap-2">
                    <input
                      type="text"
                      value={meetChatInput}
                      onChange={(e) => setMeetChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendMeetingChatMessage();
                        }
                      }}
                      placeholder={`พิมพ์แชทในนาม "${activeRoomProfile.displayName}"...`}
                      className="flex-1 h-9 px-3 rounded-xl bg-[#FFF5F6] border border-[#D4AF37]/60 text-xs text-[#0E4D34] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSendMeetingChatMessage}
                      className="h-9 px-3 rounded-xl bg-[#0E4D34] text-[#F6D87E] border border-[#D4AF37] text-xs font-extrabold cursor-pointer shrink-0"
                    >
                      ส่ง
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Universal Accessibility Live Captions Panel (Thai / English) */}
            {captionsEnabled && (
              <div className="shrink-0 mx-3 sm:mx-4 mb-2.5 rounded-2xl bg-black/75 border-2 border-[#D4AF37]/80 px-4 py-3 shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-extrabold text-[#F6D87E] flex items-center gap-1.5">
                    <Captions className="w-4 h-4" />
                    <span>
                      คำบรรยายสด (Live Captions) ·{' '}
                      {currentCaption.speaker.includes('คุณ')
                        ? activeRoomProfile.displayName
                        : currentCaption.speaker}
                    </span>
                  </span>
                  <div className="flex items-center gap-1">
                    {(['both', 'th', 'en'] as CaptionMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setCaptionMode(mode)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold cursor-pointer ${
                          captionMode === mode
                            ? 'bg-[#D4AF37] text-[#0E4D34]'
                            : 'bg-white/10 text-white/80 hover:bg-white/20'
                        }`}
                      >
                        {mode === 'both' ? 'ไทย+EN' : mode === 'th' ? 'ไทย' : 'EN'}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setCaptionLargeText((v) => !v)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold cursor-pointer ${
                        captionLargeText
                          ? 'bg-[#FF85CE] text-white'
                          : 'bg-white/10 text-white/80'
                      }`}
                    >
                      {captionLargeText ? 'ก+ ใหญ่' : 'ก ปกติ'}
                    </button>
                  </div>
                </div>

                {(captionMode === 'both' || captionMode === 'th') && (
                  <p
                    className={`font-bold text-white leading-snug ${
                      captionLargeText ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'
                    }`}
                  >
                    🇹🇭 {currentCaption.th}
                  </p>
                )}
                {(captionMode === 'both' || captionMode === 'en') && (
                  <p
                    className={`text-[#F6D87E] leading-snug mt-0.5 ${
                      captionLargeText ? 'text-sm sm:text-base' : 'text-[11px] sm:text-xs'
                    }`}
                  >
                    🇬🇧 {currentCaption.en}
                  </p>
                )}
              </div>
            )}

            {/* Bottom Meeting Controls Bar */}
            <div className="shrink-0 bg-[#082419] border-t border-[#D4AF37]/45 px-2.5 sm:px-4 py-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setMeetMicOn((v) => !v)}
                className={`h-10 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  meetMicOn
                    ? 'bg-white/12 hover:bg-white/20 text-white border border-white/20'
                    : 'bg-[#E11D48] text-white'
                }`}
              >
                {meetMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span>{meetMicOn ? 'ปิดไมค์' : 'เปิดไมค์'}</span>
              </button>

              <button
                type="button"
                onClick={() => setMeetCamOn((v) => !v)}
                className={`h-10 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  meetCamOn
                    ? 'bg-white/12 hover:bg-white/20 text-white border border-white/20'
                    : 'bg-[#E11D48] text-white'
                }`}
              >
                {meetCamOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                <span>{meetCamOn ? 'ปิดกล้อง' : 'เปิดกล้อง'}</span>
              </button>

              {/* Meeting Sub-Profile Switcher Control (Right Next to Mic & Camera!) */}
              <button
                type="button"
                onClick={() => setProfileModalRoomId(activeChannel.id)}
                className={`h-10 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeRoomProfile.isSubProfile
                    ? 'bg-gradient-to-r from-[#FFFBE6] to-[#FFE4EC] text-[#0E4D34] border-2 border-[#D4AF37] shadow-xs'
                    : 'bg-white/12 hover:bg-white/20 text-[#F6D87E] border border-[#D4AF37]/70'
                }`}
                title="สลับหรือแก้ไขโปรไฟล์ย่อยเฉพาะห้องประชุมนี้ได้ทันที"
              >
                <span>🎭 โปรไฟล์ห้องประชุม</span>
              </button>

              <button
                type="button"
                onClick={() => setMeetChatOpen((v) => !v)}
                className={`h-10 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  meetChatOpen
                    ? 'bg-[#FF85CE] text-white'
                    : 'bg-white/12 hover:bg-white/20 text-white border border-white/20'
                }`}
              >
                <MessageCircle className="w-4 h-4" />
                <span>แชทห้องประชุม</span>
              </button>

              <button
                type="button"
                onClick={() => setMeetScreenShare((v) => !v)}
                className={`h-10 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  meetScreenShare
                    ? 'bg-[#D4AF37] text-[#0E4D34]'
                    : 'bg-white/12 hover:bg-white/20 text-white border border-white/20'
                }`}
              >
                <MonitorUp className="w-4 h-4" />
                <span>{meetScreenShare ? 'หยุดแชร์จอ' : 'แชร์หน้าจอ'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMeetHandRaised((v) => !v);
                  flashBanner(
                    !meetHandRaised
                      ? 'ยกมือขอพูดแล้ว แจ้งเตือนเจ้าภาพห้องประชุมเรียบร้อย'
                      : 'ลดมือลงแล้ว'
                  );
                }}
                className={`h-10 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  meetHandRaised
                    ? 'bg-[#FF85CE] text-white'
                    : 'bg-white/12 hover:bg-white/20 text-white border border-white/20'
                }`}
              >
                <Hand className="w-4 h-4" />
                <span>ยกมือ</span>
              </button>

              <button
                type="button"
                onClick={() => setCaptionsEnabled((v) => !v)}
                className={`h-10 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  captionsEnabled
                    ? 'bg-[#FFFBE6] text-[#0E4D34] border border-[#D4AF37]'
                    : 'bg-white/12 hover:bg-white/20 text-white border border-white/20'
                }`}
              >
                <Captions className="w-4 h-4" />
                <span>คำบรรยายสด</span>
              </button>

              <button
                type="button"
                onClick={() => setAiSummaryOpen((v) => !v)}
                className={`h-10 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  aiSummaryOpen
                    ? 'bg-gradient-to-r from-[#F6D87E] to-[#D4AF37] text-[#0E4D34]'
                    : 'bg-white/12 hover:bg-white/20 text-[#F6D87E] border border-[#D4AF37]/60'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>สรุปประชุม AI</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const fallbackText = textChannels[1] || textChannels[0];
                  if (fallbackText) setActiveChannelId(fallbackText.id);
                  flashBanner('ออกจากห้องประชุม PopMeet แล้ว');
                }}
                className="h-10 px-3.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>ออกจากห้องประชุม</span>
              </button>
            </div>
          </div>
        ) : isVoiceView ? (
          /* =============================================================== */
          /* RIGHT PANE B: DROP-IN VOICE LOUNGE                              */
          /* =============================================================== */
          <div className="flex-1 flex flex-col items-center justify-center p-6 bg-gradient-to-b from-[#FFF5F6] to-[#FFEAF1] text-center space-y-5 overflow-y-auto">
            {/* Top Bar of Voice Lounge with Meeting Multi-Profile Button */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0E4D34] text-[#F6D87E] border border-[#D4AF37] text-xs font-extrabold">
                <Volume2 className="w-4 h-4" />
                <span>Drop-in Voice · เชื่อมต่อเสียงแล้ว</span>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalRoomId(activeChannel.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border-2 text-xs font-extrabold cursor-pointer transition-all shadow-2xs ${
                  activeRoomProfile.isSubProfile
                    ? 'bg-gradient-to-r from-[#FFFBE6] to-[#FFE4EC] border-[#D4AF37] text-[#0E4D34]'
                    : 'bg-white hover:bg-[#FFFBE6] border-[#D4AF37] text-[#0E4D34]'
                }`}
              >
                <span>🎭 โปรไฟล์ห้องประชุม</span>
                {activeRoomProfile.isSubProfile && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#0E4D34] text-[#F6D87E] text-[10px]">
                    {activeRoomProfile.displayName}
                  </span>
                )}
              </button>
            </div>

            <div>
              <h2 className="text-xl font-extrabold text-[#0E4D34]">{activeChannel.name}</h2>
              <p className="text-xs text-[#4C665B] mt-1">{activeChannel.description}</p>
            </div>

            <div className="grid grid-cols-3 gap-4 max-w-md w-full">
              {meetParticipants.slice(0, 3).map((p, idx) => (
                <div
                  key={p.id}
                  className="p-3.5 rounded-2xl bg-white border-2 border-[#D4AF37]/65 flex flex-col items-center gap-2 shadow-sm"
                >
                  <div
                    className={`w-14 h-14 rounded-full bg-gradient-to-br ${p.avatarGradient} text-white font-extrabold flex items-center justify-center overflow-hidden ${
                      idx === 0 && !voiceMuted
                        ? 'ring-4 ring-[#D4AF37] shadow-[0_0_16px_rgba(212,175,55,0.65)]'
                        : ''
                    }`}
                  >
                    {p.avatarImageUrl ? (
                      <img
                        src={p.avatarImageUrl}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                    ) : p.isAI || p.usePinkTikkyAvatar ? (
                      <PinkTikkyAvatar size={56} />
                    ) : p.avatarSymbol ? (
                      <span className="text-2xl">{p.avatarSymbol}</span>
                    ) : (
                      p.initials
                    )}
                  </div>
                  <p className="text-xs font-extrabold text-[#0E4D34] truncate w-full">
                    {p.name}
                  </p>
                  <span className="text-[10px] font-bold text-[#8F6510] truncate w-full">
                    {idx === 0 && voiceMuted
                      ? 'ปิดไมค์'
                      : p.isSubProfile
                        ? `🎭 ${p.roleTitle}`
                        : 'กำลังคุย'}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setVoiceMuted((v) => !v)}
                className={`h-11 px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                  voiceMuted
                    ? 'bg-[#E11D48] text-white'
                    : 'bg-[#0E4D34] text-[#F6D87E] border border-[#D4AF37]'
                }`}
              >
                {voiceMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{voiceMuted ? 'เปิดไมค์' : 'ปิดไมค์ชั่วคราว'}</span>
              </button>

              <button
                type="button"
                onClick={() => setProfileModalRoomId(activeChannel.id)}
                className="h-11 px-4 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD4E2] border-2 border-[#D4AF37] text-[#0E4D34] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>🎭 โปรไฟล์ห้องประชุม</span>
              </button>

              <button
                type="button"
                onClick={handleInstantCreateMeeting}
                className="h-11 px-4 rounded-xl bg-gradient-to-r from-[#F6D87E] to-[#D4AF37] text-[#0E4D34] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Video className="w-4 h-4" />
                <span>ยกระดับเป็นห้องประชุมใหญ่ PopMeet</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setVoiceConnectedChannelId(null);
                  const fallback = textChannels[1] || textChannels[0];
                  if (fallback) setActiveChannelId(fallback.id);
                }}
                className="h-11 px-4 rounded-xl bg-white border border-[#E5B8C9] text-[#B82D65] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>วางสาย</span>
              </button>
            </div>
          </div>
        ) : (
          /* =============================================================== */
          /* RIGHT PANE C: TEXT CHANNEL + VAULT + ALBUMS + NOTES & POLLS     */
          /* =============================================================== */
          <div className="flex-1 flex flex-col min-w-0 bg-[#FFF5F6] overflow-hidden">
            {/* Channel Info & LINE-Style Top Tabs */}
            <div className="shrink-0 bg-white border-b border-[#EED2DC] px-3 sm:px-5 pt-3 pb-2 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0E4D34] flex items-center gap-1.5 truncate">
                    {activeChannel.kind === 'announcement' ? (
                      <Megaphone className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    ) : (
                      <Hash className="w-4 h-4 text-[#0E4D34]/75 shrink-0" />
                    )}
                    <span className="truncate">{activeChannel.name}</span>
                  </h2>
                  <p className="text-[11px] text-[#5B7268] truncate">
                    {activeChannel.description}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setProfileModalRoomId(activeChannel.id)}
                    className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full border cursor-pointer transition-all ${
                      activeRoomProfile.isSubProfile
                        ? 'bg-[#FFE4EC] border-[#FF85CE] text-[#0E4D34]'
                        : 'bg-[#FFFBE6] hover:bg-[#FFE4EC] border-[#D4AF37]/80 text-[#0E4D34]'
                    }`}
                  >
                    🎭{' '}
                    {activeRoomProfile.isSubProfile
                      ? activeRoomProfile.displayName
                      : 'โปรไฟล์ห้องนี้'}
                  </button>
                  <span className="text-[11px] font-bold text-[#0E4D34] px-2.5 py-1 rounded-full bg-[#FFFBE6] border border-[#D4AF37]/65 shrink-0">
                    <Users className="w-3.5 h-3.5 inline mr-1 text-[#B68816]" />
                    {activeTeam.onlineCount} ออนไลน์
                  </span>
                </div>
              </div>

              {/* 4 Workspace Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {[
                  { id: 'chat' as const, label: 'แชทกลุ่ม', icon: Hash },
                  {
                    id: 'vault' as const,
                    label: `คลังไฟล์ถาวร (${teamVault.length})`,
                    icon: FolderArchive,
                  },
                  {
                    id: 'albums' as const,
                    label: `อัลบั้มงาน (${teamAlbums.length})`,
                    icon: Images,
                  },
                  {
                    id: 'notes_polls' as const,
                    label: `โน้ต & โพล (${teamNotes.length + teamPolls.length})`,
                    icon: StickyNote,
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`h-9 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                        selected
                          ? 'bg-[#0E4D34] text-[#F6D87E] shadow-xs'
                          : 'bg-[#FFF5F6] hover:bg-[#FFE4EC] text-[#0E4D34] border border-[#F2D5E0]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ------------------------------------------------------------- */}
            {/* TAB 1: GROUP CHAT STREAM                                      */}
            {/* ------------------------------------------------------------- */}
            {activeTab === 'chat' && (
              <>
                {/* Pinned Note Strip at Top of Chat */}
                {pinnedNotes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('notes_polls')}
                    className="shrink-0 mx-3 sm:mx-4 mt-2.5 px-3 py-2 rounded-xl bg-[#FFFBE6] hover:bg-[#FFF5CC] border border-[#D4AF37] text-left flex items-center justify-between gap-2 cursor-pointer shadow-2xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Pin className="w-3.5 h-3.5 text-[#B68816] shrink-0" />
                      <p className="text-xs font-extrabold text-[#0E4D34] truncate">
                        ปักหมุด: {pinnedNotes[0].title}
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-[#B68816] shrink-0">
                      ดูทั้งหมด ({pinnedNotes.length}) →
                    </span>
                  </button>
                )}

                {/* Messages Feed */}
                <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-4">
                  {channelMessages.map((msg) => {
                    const rankMeta = MEMBER_RANK_META[msg.authorRank];
                    const linkedPoll = msg.pollId
                      ? polls.find((p) => p.id === msg.pollId)
                      : undefined;

                    return (
                      <div key={msg.id} className="flex items-start gap-2.5 sm:gap-3">
                        <div
                          className={`w-10 h-10 rounded-full bg-gradient-to-br ${msg.authorAvatarGradient} border-2 border-[#D4AF37]/80 text-white font-extrabold text-xs flex items-center justify-center shrink-0 overflow-hidden shadow-xs`}
                        >
                          {msg.authorAvatarImageUrl ? (
                            <img
                              src={msg.authorAvatarImageUrl}
                              alt={msg.authorName}
                              className="w-full h-full object-cover"
                            />
                          ) : msg.isAI || msg.authorUsePinkTikky ? (
                            <PinkTikkyAvatar size={40} />
                          ) : msg.authorAvatarSymbol ? (
                            <span className="text-lg">{msg.authorAvatarSymbol}</span>
                          ) : (
                            msg.authorInitials
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs sm:text-sm font-extrabold text-[#0E4D34]">
                              {msg.authorName}
                            </span>
                            {msg.authorIsSubProfile && (
                              <span className="px-2 py-0.5 rounded-full bg-[#FFE4EC] border border-[#FF85CE] text-[#B82D65] text-[10px] font-extrabold">
                                🎭 โปรไฟล์ย่อย
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${rankMeta.pillClass}`}
                            >
                              {rankMeta.icon} {rankMeta.label}
                            </span>
                            <span className="text-[10px] font-semibold text-[#7A8C84]">
                              {msg.timestamp}
                            </span>
                            {msg.isPinned && (
                              <span className="text-[10px] font-extrabold text-[#B68816]">
                                📌 ปักหมุด
                              </span>
                            )}
                          </div>

                          {/* Sticker Message (Real 3D Pink Tikky 130x130) */}
                          {msg.kind === 'sticker' && msg.stickerPose && (
                            <div className="inline-flex flex-col items-center">
                              <div className="animate-heart-pop">
                                <PinkTikkySticker pose={msg.stickerPose} size={130} />
                              </div>
                              {msg.stickerLabel && (
                                <span className="mt-1 px-2.5 py-0.5 rounded-full bg-white border border-[#F5C6D9] text-[11px] font-extrabold text-[#B82D65]">
                                  {msg.stickerLabel}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Text content */}
                          {msg.text && (
                            <div
                              className={`inline-block max-w-2xl px-3.5 py-2.5 rounded-2xl rounded-tl-md text-xs sm:text-sm leading-relaxed shadow-2xs ${
                                msg.isPinned
                                  ? 'bg-[#FFFBE6] border-2 border-[#D4AF37] text-[#0E4D34] font-semibold'
                                  : 'bg-white border border-[#F2D5E0] text-[#173528]'
                              }`}
                            >
                              {msg.text}
                            </div>
                          )}

                          {/* Image Attachment */}
                          {msg.kind === 'image' && msg.attachment && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewImage({
                                  url: msg.attachment!.url,
                                  caption: msg.attachment!.name,
                                })
                              }
                              className="block max-w-[260px] rounded-2xl overflow-hidden border-2 border-[#D4AF37]/75 bg-white shadow-sm cursor-pointer"
                            >
                              <img
                                src={msg.attachment.url}
                                alt={msg.attachment.name}
                                className="w-full max-h-[240px] object-contain bg-[#FFF9FB]"
                              />
                              <div className="px-3 py-1.5 bg-[#0E4D34] text-[#F6D87E] text-[10px] font-bold flex items-center justify-between gap-2">
                                <span className="truncate">{msg.attachment.name}</span>
                                <span className="shrink-0">ถาวร</span>
                              </div>
                            </button>
                          )}

                          {/* File Attachment Card */}
                          {msg.kind === 'file' && msg.attachment && (
                            <div className="max-w-md p-3 rounded-2xl bg-white border-2 border-[#D4AF37]/70 flex items-center justify-between gap-3 shadow-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-[#0E4D34] text-[#F6D87E] flex items-center justify-center shrink-0">
                                  <FileText className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-extrabold text-[#0E4D34] truncate">
                                    {msg.attachment.name}
                                  </p>
                                  <p className="text-[10px] font-semibold text-[#8F6510]">
                                    🗄️ คลังไฟล์ถาวร · {msg.attachment.sizeLabel}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveTab('vault')}
                                className="px-2.5 py-1.5 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD4E2] text-[#0E4D34] text-[11px] font-extrabold shrink-0 cursor-pointer"
                              >
                                เปิดคลัง
                              </button>
                            </div>
                          )}

                          {/* Inline Team Poll Card */}
                          {msg.kind === 'poll' && linkedPoll && renderPollCard(linkedPoll)}

                          {/* Message Reactions Row */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {Object.entries(msg.reactions || {}).map(([emoji, count]) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => handleToggleMsgReaction(msg.id, emoji)}
                                className="px-2 py-0.5 rounded-full bg-white hover:bg-[#FFE4EC] border border-[#F0D3DF] text-[11px] font-bold text-[#0E4D34] cursor-pointer"
                              >
                                {emoji} {count}
                              </button>
                            ))}
                            {['❤️', '👏', '🔥'].map((emoji) =>
                              msg.reactions?.[emoji] ? null : (
                                <button
                                  key={`add_${emoji}`}
                                  type="button"
                                  onClick={() => handleToggleMsgReaction(msg.id, emoji)}
                                  className="px-1.5 py-0.5 rounded-full bg-white/60 hover:bg-[#FFE4EC] text-[11px] opacity-65 hover:opacity-100 cursor-pointer"
                                >
                                  {emoji}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>

                {/* Real 3D Pink Tikky 12-Pose Sticker Drawer */}
                {stickerDrawerOpen && (
                  <div className="shrink-0 bg-white border-t-2 border-[#D4AF37]/80 px-3.5 py-3 max-h-[240px] overflow-y-auto">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-extrabold text-[#0E4D34]">
                        🐯 สติกเกอร์น้องพิงค์ ทิกกี้ 3D (ส่งเข้าห้องแชททีม)
                      </span>
                      <button
                        type="button"
                        onClick={() => setStickerDrawerOpen(false)}
                        className="text-xs font-bold text-[#B82D65] cursor-pointer"
                      >
                        ปิด
                      </button>
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {PINK_TIKKY_STICKERS.map((st) => (
                        <button
                          key={st.pose}
                          type="button"
                          onClick={() => handleSendPinkTikkySticker(st.pose, st.label)}
                          className="p-1.5 rounded-2xl bg-[#FFF5F6] hover:bg-[#FFE4EC] border border-[#F3D2DF] hover:border-[#D4AF37] flex flex-col items-center cursor-pointer transition-transform hover:scale-105"
                        >
                          <PinkTikkySticker pose={st.pose} size={58} />
                          <span className="mt-0.5 text-[10px] font-extrabold text-[#0E4D34]">
                            {st.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Bottom Chat Composer */}
                <div className="shrink-0 bg-white border-t border-[#EED2DC] px-3 py-2.5 flex items-center gap-2">
                  <input
                    ref={chatFileInputRef}
                    type="file"
                    onChange={(e) => handleUploadFile(e, true)}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => chatFileInputRef.current?.click()}
                    title="แนบไฟล์หรือรูปภาพ (เก็บถาวรอัตโนมัติ)"
                    className="w-10 h-10 rounded-xl bg-[#FFF5F6] hover:bg-[#FFE4EC] border border-[#F0D3DF] text-[#0E4D34] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setStickerDrawerOpen((v) => !v)}
                    title="สติกเกอร์น้อง Pink Tikky"
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer ${
                      stickerDrawerOpen
                        ? 'bg-[#FFE4EC] border-[#D4AF37]'
                        : 'bg-[#FFF5F6] hover:bg-[#FFE4EC] border-[#F0D3DF]'
                    }`}
                  >
                    <span className="text-lg leading-none">🐯</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('notes_polls');
                      setCreatingPoll(true);
                    }}
                    title="สร้างโพลโหวตลงมติทีม"
                    className="w-10 h-10 rounded-xl bg-[#FFFBE6] hover:bg-[#FFF2BF] border border-[#D4AF37]/75 text-[#8F6510] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <BarChart3 className="w-4 h-4" />
                  </button>

                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendTextMessage();
                      }
                    }}
                    placeholder={`พิมพ์ข้อความใน #${activeChannel.name}...`}
                    className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[#FFF5F6] border border-[#D4AF37]/55 text-xs sm:text-sm text-[#0E4D34] placeholder:text-[#788C83] focus:outline-none focus:border-[#0E4D34]"
                  />

                  <button
                    type="button"
                    onClick={handleSendTextMessage}
                    className="h-10 px-4 rounded-xl bg-[#0E4D34] hover:bg-[#0B3B28] border border-[#D4AF37] text-[#F6D87E] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">ส่ง</span>
                  </button>
                </div>
              </>
            )}

            {/* ------------------------------------------------------------- */}
            {/* TAB 2: ZERO-EXPIRATION VAULT (คลังไฟล์ถาวรไม่มีวันหมดอายุ)    */}
            {/* ------------------------------------------------------------- */}
            {activeTab === 'vault' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <div className="rounded-2xl bg-gradient-to-r from-[#0E4D34] to-[#176847] border-2 border-[#D4AF37] p-4 text-white flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#F6D87E] flex items-center gap-1.5">
                      <FolderArchive className="w-4 h-4" />
                      <span>คลังไฟล์และรูปภาพถาวร (Zero-Expiration Vault)</span>
                    </h3>
                    <p className="text-xs text-white/85 mt-0.5">
                      ทุกไฟล์เอกสาร รูปภาพ และลิงก์ของทีม {activeTeam.name}{' '}
                      เปิดดูย้อนหลังได้ตลอดกาลไม่มีวันหมดอายุ
                    </p>
                  </div>
                  <div>
                    <input
                      ref={vaultFileInputRef}
                      type="file"
                      onChange={(e) => handleUploadFile(e, false)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => vaultFileInputRef.current?.click()}
                      className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#F6D87E] to-[#D4AF37] text-[#0E4D34] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>อัปโหลดเข้าคลังถาวร</span>
                    </button>
                  </div>
                </div>

                {/* Add Permanent Link + Category Filter */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="flex-1 flex gap-2">
                    <input
                      type="text"
                      value={newVaultLink}
                      onChange={(e) => setNewVaultLink(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddVaultLink();
                      }}
                      placeholder="วางลิงก์สำคัญของทีมเพื่อเก็บถาวร (เช่น https://...)"
                      className="flex-1 h-10 px-3 rounded-xl bg-white border border-[#D4AF37]/60 text-xs text-[#0E4D34] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddVaultLink}
                      className="h-10 px-3.5 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-xs font-extrabold shrink-0 cursor-pointer"
                    >
                      + เก็บลิงก์
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'all', label: 'ทั้งหมด' },
                        { id: 'document', label: 'เอกสาร' },
                        { id: 'image', label: 'รูปภาพ' },
                        { id: 'link', label: 'ลิงก์' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setVaultFilter(f.id)}
                        className={`h-10 px-3 rounded-xl text-xs font-extrabold cursor-pointer ${
                          vaultFilter === f.id
                            ? 'bg-[#FFE4EC] text-[#0E4D34] border border-[#FF85CE]'
                            : 'bg-white text-[#526B60] border border-[#F0D4DF]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Vault Items Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredVault.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-2xl bg-white border border-[#EED3DF] hover:border-[#D4AF37] flex items-center gap-3 shadow-2xs"
                    >
                      {item.kind === 'image' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewImage({ url: item.url, caption: item.name })
                          }
                          className="w-14 h-14 rounded-xl overflow-hidden border border-[#D4AF37]/60 bg-[#FFF5F6] shrink-0 cursor-pointer"
                        >
                          <img
                            src={item.url}
                            alt={item.name}
                            className="w-full h-full object-contain"
                          />
                        </button>
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-[#0E4D34] text-[#F6D87E] flex items-center justify-center shrink-0">
                          {item.kind === 'link' ? (
                            <Link2 className="w-5 h-5" />
                          ) : (
                            <FileText className="w-5 h-5" />
                          )}
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-extrabold text-[#0E4D34] truncate">
                          {item.name}
                        </p>
                        <p className="text-[10px] font-semibold text-[#8F6510] mt-0.5">
                          ∞ {item.sizeLabel || 'เก็บถาวร'} · โดย {item.uploadedBy}
                        </p>
                        <p className="text-[10px] text-[#7A8C84]">{item.uploadedAt}</p>
                      </div>

                      {item.kind === 'image' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewImage({ url: item.url, caption: item.name })
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-[#FFE4EC] text-[#0E4D34] text-[11px] font-extrabold shrink-0 cursor-pointer"
                        >
                          ดูภาพ
                        </button>
                      ) : item.kind === 'link' ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-xl bg-[#FFFBE6] border border-[#D4AF37] text-[#0E4D34] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>เปิด</span>
                        </a>
                      ) : (
                        <a
                          href={item.url}
                          download={item.name}
                          onClick={(e) => {
                            if (item.url.startsWith('#')) {
                              e.preventDefault();
                              flashBanner(`เปิดอ่านไฟล์ถาวร "${item.name}" เรียบร้อย`);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0"
                        >
                          <Download className="w-3 h-3" />
                          <span>โหลด</span>
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* TAB 3: TEAM ALBUMS (อัลบั้มงาน)                               */}
            {/* ------------------------------------------------------------- */}
            {activeTab === 'albums' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {selectedAlbum ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedAlbumId(null)}
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0E4D34] hover:underline cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>กลับไปรายการอัลบั้มทั้งหมด</span>
                      </button>

                      <div>
                        <input
                          ref={albumPhotoInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleAddAlbumPhoto}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => albumPhotoInputRef.current?.click()}
                          className="h-9 px-3.5 rounded-xl bg-[#0E4D34] text-[#F6D87E] border border-[#D4AF37] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ImageIcon className="w-4 h-4" />
                          <span>+ เพิ่มรูปเข้าอัลบั้มนี้</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-white border border-[#D4AF37]/60">
                      <h3 className="text-base font-extrabold text-[#0E4D34]">
                        {selectedAlbum.title}
                      </h3>
                      <p className="text-xs text-[#597066] mt-0.5">
                        {selectedAlbum.description} · {selectedAlbum.photos.length} รูป
                      </p>
                    </div>

                    {selectedAlbum.photos.length === 0 ? (
                      <div className="py-10 text-center rounded-2xl bg-white border border-dashed border-[#D4AF37]">
                        <p className="text-xs font-bold text-[#0E4D34]">
                          ยังไม่มีรูปภาพในอัลบั้มนี้ กดปุ่ม "+ เพิ่มรูปเข้าอัลบั้มนี้" ได้เลยค่ะ
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {selectedAlbum.photos.map((photo) => (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() =>
                              setPreviewImage({ url: photo.url, caption: photo.caption })
                            }
                            className="rounded-2xl overflow-hidden bg-white border border-[#F0D3DF] hover:border-[#D4AF37] text-left shadow-xs cursor-pointer"
                          >
                            <img
                              src={photo.url}
                              alt={photo.caption}
                              className="w-full h-36 object-contain bg-[#FFF8FA] p-2"
                            />
                            <div className="p-2 border-t border-[#F7E3EC]">
                              <p className="text-xs font-bold text-[#0E4D34] truncate">
                                {photo.caption}
                              </p>
                              <p className="text-[10px] text-[#7A8C84]">
                                {photo.uploadedBy}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm sm:text-base font-extrabold text-[#0E4D34]">
                          🖼️ อัลบั้มรูปภาพงานของทีม ({teamAlbums.length})
                        </h3>
                        <p className="text-xs text-[#5B7268]">
                          จัดหมวดหมู่รูปภาพงานเป็นชุดๆ เก็บถาวรเปิดดูง่ายสไตล์ LINE
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCreatingAlbum((v) => !v)}
                        className="h-9 px-3.5 rounded-xl bg-[#0E4D34] text-[#F6D87E] border border-[#D4AF37] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        <span>สร้างอัลบั้มใหม่</span>
                      </button>
                    </div>

                    {creatingAlbum && (
                      <div className="p-4 rounded-2xl bg-[#FFFBE6] border-2 border-[#D4AF37] space-y-2.5">
                        <input
                          type="text"
                          value={newAlbumTitle}
                          onChange={(e) => setNewAlbumTitle(e.target.value)}
                          placeholder="ชื่ออัลบั้มงาน (เช่น ภาพถ่ายเปิดตัวแคมเปญเดือนนี้)..."
                          className="w-full h-10 px-3 rounded-xl bg-white border border-[#D4AF37]/70 text-xs text-[#0E4D34] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={newAlbumDesc}
                          onChange={(e) => setNewAlbumDesc(e.target.value)}
                          placeholder="คำอธิบายสั้นๆ (ไม่บังคับ)"
                          className="w-full h-10 px-3 rounded-xl bg-white border border-[#D4AF37]/50 text-xs text-[#0E4D34] focus:outline-none"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={handleCreateAlbum}
                            className="px-4 py-2 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-xs font-extrabold cursor-pointer"
                          >
                            บันทึกอัลบั้ม
                          </button>
                          <button
                            type="button"
                            onClick={() => setCreatingAlbum(false)}
                            className="px-3 py-2 rounded-xl bg-white text-[#5B7268] text-xs font-bold cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {teamAlbums.map((alb) => (
                        <button
                          key={alb.id}
                          type="button"
                          onClick={() => setSelectedAlbumId(alb.id)}
                          className="rounded-2xl overflow-hidden bg-white border-2 border-[#F0D3DF] hover:border-[#D4AF37] text-left shadow-xs transition-all cursor-pointer"
                        >
                          <div className="h-36 bg-[#FFF8FA] grid grid-cols-3 gap-1 p-1.5">
                            {alb.photos.slice(0, 3).map((ph) => (
                              <img
                                key={ph.id}
                                src={ph.url}
                                alt={ph.caption}
                                className="w-full h-full object-contain rounded-lg bg-white"
                              />
                            ))}
                            {alb.photos.length === 0 && (
                              <div className="col-span-3 flex items-center justify-center text-xs text-[#889B92]">
                                แตะเพื่อเพิ่มรูปภาพแรก
                              </div>
                            )}
                          </div>
                          <div className="p-3 border-t border-[#F5DDE7]">
                            <p className="text-sm font-extrabold text-[#0E4D34] truncate">
                              {alb.title}
                            </p>
                            <p className="text-[11px] text-[#5F756B] mt-0.5 line-clamp-1">
                              {alb.description}
                            </p>
                            <p className="text-[10px] font-bold text-[#B68816] mt-1">
                              {alb.photos.length} รูป · สร้างโดย {alb.createdBy}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* TAB 4: PINNED NOTES & TEAM POLLS (โน้ตประกาศ & โพลโหวต)        */}
            {/* ------------------------------------------------------------- */}
            {activeTab === 'notes_polls' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-6">
                {/* Section A: Team Polls */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-extrabold text-[#0E4D34] flex items-center gap-1.5">
                      <BarChart3 className="w-4 h-4 text-[#D4AF37]" />
                      <span>โพลโหวตลงมติทีม ({teamPolls.length})</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setCreatingPoll((v) => !v)}
                      className="h-9 px-3.5 rounded-xl bg-[#0E4D34] text-[#F6D87E] border border-[#D4AF37] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>สร้างโพลโหวต</span>
                    </button>
                  </div>

                  {creatingPoll && (
                    <div className="p-4 rounded-2xl bg-[#FFFBE6] border-2 border-[#D4AF37] space-y-2.5">
                      <p className="text-xs font-extrabold text-[#0E4D34]">
                        สร้างโพลลงมติใหม่ (จะส่งเข้าห้องแชทให้อัตโนมัติด้วย)
                      </p>
                      <input
                        type="text"
                        value={pollQuestion}
                        onChange={(e) => setPollQuestion(e.target.value)}
                        placeholder="หัวข้อคำถามที่ต้องการให้ทีมโหวต..."
                        className="w-full h-10 px-3 rounded-xl bg-white border border-[#D4AF37]/75 text-xs text-[#0E4D34] focus:outline-none"
                      />
                      <div className="space-y-1.5">
                        {pollOptionsDraft.map((opt, idx) => (
                          <input
                            key={idx}
                            type="text"
                            value={opt}
                            onChange={(e) =>
                              setPollOptionsDraft((prev) =>
                                prev.map((v, i) => (i === idx ? e.target.value : v))
                              )
                            }
                            placeholder={`ตัวเลือกที่ ${idx + 1}`}
                            className="w-full h-9 px-3 rounded-xl bg-white border border-[#D4AF37]/50 text-xs text-[#0E4D34] focus:outline-none"
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {pollOptionsDraft.length < 5 && (
                          <button
                            type="button"
                            onClick={() => setPollOptionsDraft((prev) => [...prev, ''])}
                            className="px-3 py-1.5 rounded-xl bg-white border border-[#D4AF37]/70 text-xs font-bold text-[#0E4D34] cursor-pointer"
                          >
                            + เพิ่มตัวเลือก
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleCreatePoll}
                          className="px-4 py-1.5 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-xs font-extrabold cursor-pointer"
                        >
                          โพสต์โพลโหวต
                        </button>
                        <button
                          type="button"
                          onClick={() => setCreatingPoll(false)}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#5C7369] cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {teamPolls.map((poll) => renderPollCard(poll))}
                  </div>
                </div>

                {/* Section B: Pinned Team Notes */}
                <div className="space-y-3 pt-2 border-t border-[#EED2DC]">
                  <h3 className="text-sm sm:text-base font-extrabold text-[#0E4D34] flex items-center gap-1.5">
                    <Pin className="w-4 h-4 text-[#D4AF37]" />
                    <span>โน้ตประกาศกลุ่ม ({teamNotes.length})</span>
                  </h3>

                  {/* Add Note Form */}
                  <div className="p-3.5 rounded-2xl bg-[#FFFBE6] border border-[#D4AF37] space-y-2">
                    <input
                      type="text"
                      value={newNoteTitle}
                      onChange={(e) => setNewNoteTitle(e.target.value)}
                      placeholder="หัวข้อโน้ตประกาศกลุ่ม..."
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D4AF37]/60 text-xs font-bold text-[#0E4D34] focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={newNoteContent}
                      onChange={(e) => setNewNoteContent(e.target.value)}
                      placeholder="รายละเอียดโน้ตสำคัญสำหรับทีม..."
                      className="w-full p-2.5 rounded-xl bg-white border border-[#D4AF37]/60 text-xs text-[#0E4D34] focus:outline-none resize-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddTeamNote}
                      className="px-4 py-2 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-xs font-extrabold cursor-pointer"
                    >
                      + เพิ่มและปักหมุดโน้ตทีม
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {teamNotes.map((note) => {
                      const rankMeta = MEMBER_RANK_META[note.authorRank];
                      const confirming = confirmDeleteNoteId === note.id;
                      return (
                        <div
                          key={note.id}
                          className={`p-3.5 rounded-2xl border-2 space-y-2 ${
                            note.pinned
                              ? 'bg-[#FFFBE6] border-[#D4AF37]'
                              : 'bg-white border-[#F0D3DF]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-extrabold text-[#0E4D34] flex items-center gap-1.5">
                                {note.pinned && <span>📌</span>}
                                <span>{note.title}</span>
                              </h4>
                              <p className="text-[10px] text-[#667C72] mt-0.5">
                                {rankMeta.icon} {note.authorName} · {note.createdAt}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleTogglePinNote(note.id)}
                                className="px-2.5 py-1 rounded-lg bg-white border border-[#D4AF37]/70 text-[11px] font-bold text-[#0E4D34] cursor-pointer"
                              >
                                {note.pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}
                              </button>
                              {confirming ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteNote(note.id)}
                                    className="px-2 py-1 rounded-lg bg-[#E11D48] text-white text-[10px] font-extrabold cursor-pointer"
                                  >
                                    ยืนยันลบ
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteNoteId(null)}
                                    className="px-2 py-1 rounded-lg bg-white text-[#0E4D34] text-[10px] font-bold cursor-pointer"
                                  >
                                    ยกเลิก
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteNoteId(note.id)}
                                  aria-label="ลบโน้ตกลุ่ม"
                                  className="w-7 h-7 rounded-lg hover:bg-[#FFE4EC] text-[#B82D65] flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="text-xs text-[#223F32] whitespace-pre-line leading-relaxed">
                            {note.content}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Image Lightbox Preview */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-[140] bg-black/85 flex flex-col items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            aria-label="ปิดภาพตัวอย่าง"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewImage.url}
            alt={previewImage.caption || 'ภาพตัวอย่าง'}
            className="max-w-full max-h-[78vh] rounded-2xl border-2 border-[#D4AF37] bg-[#FFF5F6] object-contain"
          />
          {previewImage.caption && (
            <p className="mt-3 text-sm font-bold text-[#F6D87E]">{previewImage.caption}</p>
          )}
        </div>
      )}
      {/* LINE-Style Meeting Multi-Profile Manager Modal */}
      {profileModalRoomId && profileModalTargetChannel && (
        <MeetingProfileModal
          roomId={profileModalRoomId}
          roomName={profileModalTargetChannel.name}
          mainAccountName={currentUserName}
          subProfiles={subProfiles}
          activeProfileId={roomProfileMap[profileModalRoomId] || 'main'}
          onSelectProfile={(profileId) =>
            handleSelectRoomProfile(profileModalRoomId, profileId)
          }
          onSaveSubProfile={handleSaveSubProfile}
          onDeleteSubProfile={handleDeleteSubProfile}
          onClose={() => setProfileModalRoomId(null)}
        />
      )}
    </section>
  );
};
