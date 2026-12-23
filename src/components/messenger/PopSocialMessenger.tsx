import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Ban,
  Bell,
  Camera,
  Check,
  CheckSquare,
  ChevronRight,
  Copy,
  EyeOff,
  Flag,
  Info,
  Link2,
  Lock,
  LogOut,
  Menu,
  MessageSquarePlus,
  Mic,
  MicOff,
  Minimize2,
  MoreHorizontal,
  Phone,
  PhoneOff,
  Plus,
  QrCode,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Smile,
  Sparkles,
  StickyNote,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';
import {
  ANIMATED_EMOJIS,
  PINK_TIKKY_STICKERS,
  PinkTikkyAvatar,
  PinkTikkySticker,
  type PinkTikkyPose,
} from './PinkTikkySticker';
import {
  CreateGroupChatModal,
  ReportSafetyModal,
} from './MessengerSafetyAndGroupModals';
import {
  INITIAL_BLOCKED_IDS,
  INITIAL_FRIEND_REQUESTS,
  INITIAL_FRIENDS_IDS,
  INITIAL_MESSAGE_REQUESTS,
  INITIAL_MESSENGER_CONTACTS,
  INITIAL_UNBLOCK_REQUESTS,
  MESSAGE_REACTION_OPTIONS,
  MESSENGER_BLOCKED_KEY,
  MESSENGER_FRIENDS_KEY,
  MESSENGER_GROUPS_KEY,
  MESSENGER_MESSAGES_KEY,
  MESSENGER_NOTES_KEY,
  MESSENGER_PERMANENT_BLOCKED_KEY,
  MESSENGER_REPORTS_KEY,
  MESSENGER_UNBLOCK_REQUESTS_KEY,
  NOTE_CATEGORY_META,
  formatNowTime,
  loadStoredJson,
  loadStoredMessages,
  loadStoredNotes,
  type GroupAvatarPreset,
  type MessengerContact,
  type MessengerFriendRequest,
  type MessengerMessage,
  type MessengerMessageRequest,
  type MessengerNoteItem,
  type NoteCategory,
  type ReportCategoryId,
  type SafetyReportRecord,
  type SharedFeedPostCard,
  type UnblockRequestItem,
} from './messengerTypes';
import {
  getSharedPinkTikkyBrain,
  type PinkTikkyBrain,
  type PowerMode,
} from '../../services/PinkTikkyBrain';
import type { EvolutionState } from '../../services/PinkTikkyEvolutionEngine';
import { useAppLanguage } from '../../context/AppLanguageContext';
import {
  PinkTikkyVoiceEngine,
  resolveDynamicSpeechLang,
  type VoiceEngineSnapshot,
} from '../../services/PinkTikkyVoiceEngine';
import {
  applyPinkTikkySettingIntent,
  getLangPrefix,
  matchPinkTikkyVoiceIntent,
  notifyPinkTikkyMicReleased,
  pinkTikkyVoiceSettings,
} from '../../services/PinkTikkyVoiceSettings';
import {
  activateNightShiftOverride,
  evaluateSleepCurfew,
  parseVoiceNavigationCommand,
  type VoiceGpsCommandResult,
} from '../../services/PinkTikkyCompanionLifecycle';
import { RealtimeRoomClient } from '../../utils/realtimeSignaling';
import {
  enterRealTimeSession,
  exitRealTimeSession,
  getAdaptiveRealTimeConstraints,
} from '../../utils/p2pRelayPool';
import { enqueueDtnBundle } from '../../utils/dtnBlackBox';
import { updateLiveSystemContext } from '../../utils/liveSystemContext';
import { copyTextWithFallback } from '../../utils/clipboard';

interface PopSocialMessengerProps {
  isOpen: boolean;
  isMinimized: boolean;
  currentUserName: string;
  pendingSharedPost: SharedFeedPostCard | null;
  onOpen: () => void;
  onMinimize: () => void;
  onClose: () => void;
  onClearPendingSharedPost: () => void;
  onUnreadCountChange?: (totalUnread: number) => void;
}

type DrawerSection =
  | null
  | 'settings'
  | 'qr'
  | 'community'
  | 'message_requests'
  | 'archived'
  | 'friend_requests'
  | 'unblock_requests';

type ActiveCallState = {
  type: 'voice' | 'video';
  contactId: string;
  startedAt: number;
  muted: boolean;
  cameraOff: boolean;
  speakerOn: boolean;
} | null;

interface ReportModalTarget {
  chatId: string;
  targetName: string;
  isGroup?: boolean;
  messageId?: string;
  messageExcerpt?: string;
}

const GROUP_PRESET_STYLE: Record<
  GroupAvatarPreset,
  { gradient: string; emoji?: string }
> = {
  pink_tikky: { gradient: 'from-[#FF85CE] to-[#D4AF37]' },
  family_rose: { gradient: 'from-[#FF85CE] to-[#B82D65]', emoji: '🏡' },
  emerald_gold: { gradient: 'from-[#0E4D34] to-[#D4AF37]', emoji: '👑' },
  team_mint: { gradient: 'from-[#1B6B4D] to-[#237A57]', emoji: '🌿' },
};

const buildAiReply = (
  userMessage: MessengerMessage
): { text?: string; stickerPose?: PinkTikkyPose; stickerLabel?: string } => {
  if (userMessage.kind === 'sticker') {
    const label = userMessage.stickerLabel || 'น่ารักมาก';
    const counterPoses: Array<{ pose: PinkTikkyPose; label: string; reply: string }> = [
      { pose: 'love', label: 'รักนะ', reply: `ส่ง "${label}" มา น้องพิงค์ ทิกกี้ใจละลายเลยค่ะ 💖` },
      { pose: 'dance', label: 'เต้นรำ', reply: 'เย้! สติกเกอร์น่ารักมาก มาแดนซ์ด้วยกันเลยนะคะ 🐯✨' },
      { pose: 'laugh', label: 'ขำมาก', reply: 'ฮ่าๆๆ น่ารักสุดๆ เลยค่ะ จินนี่กับพิงค์ ทิกกี้ชอบมาก!' },
    ];
    const pick = counterPoses[Math.floor(Math.random() * counterPoses.length)];
    return { text: pick.reply, stickerPose: pick.pose, stickerLabel: pick.label };
  }
  if (userMessage.kind === 'emoji') {
    return {
      text: `ได้รับ ${userMessage.emoji} แล้วนะคะ! มีอะไรให้จินนี่หรือน้องพิงค์ ทิกกี้ช่วยจดโน้ตไหมคะ ✨`,
    };
  }
  if (userMessage.kind === 'image') {
    return {
      text: 'รูปสวยมากเลยค่ะ! บันทึกไว้ในห้องแชทเรียบร้อยแล้ว อยากให้ช่วยตั้งแคปชันหรือจดโน้ตเพิ่มเติมบอกได้เลยนะคะ 📸',
      stickerPose: 'ok',
      stickerLabel: 'โอเคเลย',
    };
  }
  if (userMessage.kind === 'shared_post') {
    return {
      text: `ได้รับโพสต์จาก ${userMessage.sharedPost?.authorName ?? 'หน้าฟีด'} แล้วค่ะ น่าสนใจมากเลย ✨`,
    };
  }
  const lower = (userMessage.text || '').toLowerCase();
  if (lower.includes('สวัสดี') || lower.includes('หวัดดี') || lower.includes('hi')) {
    return {
      text: 'สวัสดีค่ะ! น้องพิงค์ ทิกกี้ & จินนี่ ยินดีต้อนรับสู่ PopSocial Messenger นะคะ 🌸',
      stickerPose: 'hi',
      stickerLabel: 'สวัสดีจ้า',
    };
  }
  if (lower.includes('โน้ต') || lower.includes('นัด') || lower.includes('เงิน') || lower.includes('ลืม')) {
    return {
      text: 'กดปุ่ม "📝 โน้ต" ด้านบนขวาเพื่อจดโน้ตกันลืมแยกตามห้องแชทหรือใช้ร่วมกันทั้งกลุ่มได้เลยนะคะ!',
    };
  }
  if (lower.includes('คิดถึง') || lower.includes('รัก')) {
    return {
      text: 'น้องพิงค์ ทิกกี้ก็คิดถึงคุณเหมือนกันค่ะ ส่งหัวใจให้รัวๆ เลย 💗',
      stickerPose: 'miss',
      stickerLabel: 'คิดถึงจัง',
    };
  }
  if (lower.includes('สู้') || lower.includes('เหนื่อย') || lower.includes('หิว') || lower.includes('กิน')) {
    return {
      text: 'สู้ๆ นะคะ! น้องพิงค์ ทิกกี้ส่งกำลังใจและแสงวิ้งวับให้เต็มที่เลย ⭐✨',
      stickerPose: 'cheer',
      stickerLabel: 'สู้ๆ นะ',
    };
  }
  return {
    text: 'รับทราบเลยค่ะ! จินนี่กับน้องพิงค์ ทิกกี้อยู่เป็นเพื่อนคุยและช่วยจัดการโน้ตใน UniSociety ให้เสมอนะคะ 🐯💛',
  };
};

const getMessagePreviewText = (msg?: MessengerMessage): string => {
  if (!msg) return 'เริ่มการสนทนา...';
  switch (msg.kind) {
    case 'sticker':
      return `🐯 ส่งสติกเกอร์พิงค์ ทิกกี้ (${msg.stickerLabel || 'น่ารัก'})`;
    case 'emoji':
      return `ส่งอีโมจิ ${msg.emoji || '✨'}`;
    case 'image':
      return '📷 ส่งรูปภาพ';
    case 'shared_post':
      return `🔗 แชร์โพสต์ของ ${msg.sharedPost?.authorName || 'เพื่อน'}`;
    case 'note_alert':
      return msg.text || '📝 เพิ่มโน้ตใหม่แล้วนะ';
    default:
      return msg.text || '';
  }
};

export const PopSocialMessenger: React.FC<PopSocialMessengerProps> = ({
  isOpen,
  isMinimized,
  currentUserName,
  pendingSharedPost,
  onOpen,
  onMinimize,
  onClose,
  onClearPendingSharedPost,
  onUnreadCountChange,
}) => {
  const { langMeta } = useAppLanguage();
  // Persisted Group Chats, Friends List, Blocked Users, Permanent Blocks, Unblock Requests & Reports
  const [groupChats, setGroupChats] = useState<MessengerContact[]>(() =>
    loadStoredJson<MessengerContact[]>(MESSENGER_GROUPS_KEY, [])
  );
  const [friendsList, setFriendsList] = useState<string[]>(() => {
    const stored = loadStoredJson<string[]>(MESSENGER_FRIENDS_KEY, INITIAL_FRIENDS_IDS);
    return Array.from(new Set([...INITIAL_FRIENDS_IDS, ...stored]));
  });
  const [blockedUsers, setBlockedUsers] = useState<string[]>(() =>
    loadStoredJson<string[]>(MESSENGER_BLOCKED_KEY, INITIAL_BLOCKED_IDS)
  );
  const [permanentBlockedIds, setPermanentBlockedIds] = useState<string[]>(() =>
    loadStoredJson<string[]>(MESSENGER_PERMANENT_BLOCKED_KEY, [])
  );
  const [unblockRequests, setUnblockRequests] = useState<UnblockRequestItem[]>(() =>
    loadStoredJson<UnblockRequestItem[]>(
      MESSENGER_UNBLOCK_REQUESTS_KEY,
      INITIAL_UNBLOCK_REQUESTS
    )
  );
  const [safetyReports, setSafetyReports] = useState<SafetyReportRecord[]>(() =>
    loadStoredJson<SafetyReportRecord[]>(MESSENGER_REPORTS_KEY, [])
  );

  // Direct contacts + messages + per-room notes
  const [directContacts, setDirectContacts] = useState<MessengerContact[]>(
    INITIAL_MESSENGER_CONTACTS
  );
  const [allMessages, setAllMessages] = useState<Record<string, MessengerMessage[]>>(() =>
    loadStoredMessages()
  );
  const [notesByChat, setNotesByChat] = useState<Record<string, MessengerNoteItem[]>>(() =>
    loadStoredNotes()
  );
  const [friendRequests, setFriendRequests] =
    useState<MessengerFriendRequest[]>(INITIAL_FRIEND_REQUESTS);
  const [messageRequests, setMessageRequests] =
    useState<MessengerMessageRequest[]>(INITIAL_MESSAGE_REQUESTS);

  // Navigation & overlay states
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [lastActiveChatId, setLastActiveChatId] = useState<string>('chat_ai_tikky');
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSection, setDrawerSection] = useState<DrawerSection>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [safetyMenuOpen, setSafetyMenuOpen] = useState(false);
  const [rowMenuContactId, setRowMenuContactId] = useState<string | null>(null);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportModalTarget | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallState>(null);
  const [callElapsedSec, setCallElapsedSec] = useState(0);

  // Group edit / leave / multi-invite state
  const [editingGroupName, setEditingGroupName] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [confirmLeaveGroup, setConfirmLeaveGroup] = useState(false);
  const [addingGroupMembers, setAddingGroupMembers] = useState(false);
  const [selectedInviteIds, setSelectedInviteIds] = useState<string[]>([]);

  // Blocked user's Unblock Request test/sender state (Zero Read-Receipt)
  const [showBlockedPerspective, setShowBlockedPerspective] = useState(false);
  const [unblockDraft, setUnblockDraft] = useState('');
  const [openUnblockReqId, setOpenUnblockReqId] = useState<string | null>(null);

  // Active Now own note
  const [myActiveNote, setMyActiveNote] = useState('กำลังชิลบน PopSocial ✨');
  const [editingMyNote, setEditingMyNote] = useState(false);
  const [myNoteDraft, setMyNoteDraft] = useState(myActiveNote);

  // Messenger Settings toggles (Friends-Only Call Shield defaults TRUE!)
  const [friendsOnlyCalls, setFriendsOnlyCalls] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showOnlineStatus, setShowOnlineStatus] = useState(true);
  const [readReceipts, setReadReceipts] = useState(true);
  const [inlineToast, setInlineToast] = useState<string | null>(null);

  // Per-room Notes state
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [noteCategory, setNoteCategory] = useState<NoteCategory>('todo');
  const [confirmDeleteNoteId, setConfirmDeleteNoteId] = useState<string | null>(null);

  // Composer & pickers state
  const [messageInput, setMessageInput] = useState('');
  const [activeTray, setActiveTray] = useState<'none' | 'sticker' | 'emoji'>('none');
  const [reactionTargetId, setReactionTargetId] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [chatSearchQuery, setChatSearchQuery] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const aiReplyTimerRef = useRef<number | null>(null);
  const tikkyBrainRef = useRef<PinkTikkyBrain | null>(null);
  if (!tikkyBrainRef.current) {
    tikkyBrainRef.current = getSharedPinkTikkyBrain();
  }

  const [tikkyEvolution, setTikkyEvolution] = useState<EvolutionState>(() =>
    tikkyBrainRef.current!.evolution.getState()
  );
  const [tikkyPowerMode, setTikkyPowerMode] = useState<PowerMode>(() =>
    tikkyBrainRef.current!.getPowerMode()
  );
  const [tikkyIsOnline, setTikkyIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [tikkyLastSource, setTikkyLastSource] = useState<'online' | 'offline_local'>(() =>
    typeof navigator !== 'undefined' && navigator.onLine ? 'online' : 'offline_local'
  );
  const [tikkyFeedbackByMsg, setTikkyFeedbackByMsg] = useState<
    Record<string, 'success' | 'correction'>
  >({});
  const [tikkyThinking, setTikkyThinking] = useState(false);
  const tikkyVoiceRef = useRef<PinkTikkyVoiceEngine | null>(null);
  if (!tikkyVoiceRef.current) {
    tikkyVoiceRef.current = new PinkTikkyVoiceEngine({
      lang: resolveDynamicSpeechLang(langMeta.speechLocale),
      handsFreeMode: true,
      bargeInEnabled: true,
      proactiveKeepAlive: true,
    });
  }
  const [tikkyVoiceState, setTikkyVoiceState] = useState<VoiceEngineSnapshot>(() =>
    tikkyVoiceRef.current!.getSnapshot()
  );
  const [tikkyGpsRoute, setTikkyGpsRoute] = useState<VoiceGpsCommandResult | null>(null);
  const tikkyIsOnlineRef = useRef(tikkyIsOnline);
  const tikkyPowerModeRef = useRef<PowerMode>(tikkyPowerMode);
  tikkyIsOnlineRef.current = tikkyIsOnline;
  tikkyPowerModeRef.current = tikkyPowerMode;

  useEffect(() => {
    const voice = tikkyVoiceRef.current;
    const brain = tikkyBrainRef.current;
    if (!voice || !brain) return;

    voice.setCallbacks({
      onStateChange: (snapshot) => {
        setTikkyVoiceState(snapshot);
      },
      onWakeWordDetected: () => {
        if (evaluateSleepCurfew().isCurfewWindow) {
          activateNightShiftOverride();
        }
        flashToast('🎙️ Pink Tikky พร้อมฟังแล้วค่ะ เชิญพูดคุยหรือสั่งงานได้เลย');
      },
      onBargeInDetected: () => {
        flashToast('⚡ Pink Tikky หยุดพูดและรับฟังคำสั่งใหม่ของคุณทันทีค่ะ');
      },
      onMicError: () => {
        // Keep background voice recovery quiet without nagging toast banners
      },
      onProactivePromptSpoken: (promptText) => {
        const keepAliveMsg: MessengerMessage = {
          id: `ai_keepalive_${Date.now()}`,
          sender: 'them',
          kind: 'text',
          text: promptText,
          timestamp: formatNowTime(),
        };
        setAllMessages((prev) => ({
          ...prev,
          chat_ai_tikky: [...(prev.chat_ai_tikky || []), keepAliveMsg],
        }));
      },
      onSleepCommandDetected: (_cmd, farewellText) => {
        const farewellMsg: MessengerMessage = {
          id: `ai_stop_${Date.now()}`,
          sender: 'them',
          kind: 'text',
          text: farewellText,
          timestamp: formatNowTime(),
        };
        setAllMessages((prev) => ({
          ...prev,
          chat_ai_tikky: [...(prev.chat_ai_tikky || []), farewellMsg],
        }));
        flashToast('🔇 รับทราบค่ะ! Pink Tikky ขอพักรอตรงนี้นะคะ');
      },
      onTranscriptReady: async (spokenTranscript, handsBusyContext) => {
        const nowTime = formatNowTime();
        const userVoiceMsg: MessengerMessage = {
          id: `usr_voice_${Date.now()}`,
          sender: 'me',
          kind: 'text',
          text: spokenTranscript,
          timestamp: nowTime,
        };
        setAllMessages((prev) => ({
          ...prev,
          chat_ai_tikky: [...(prev.chat_ai_tikky || []), userVoiceMsg],
        }));

        // Global Flexible Voice Settings & Stop Command Router
        const voiceIntent = matchPinkTikkyVoiceIntent(spokenTranscript);
        if (voiceIntent && voiceIntent.type === 'STOP_CONVERSATION') {
          voice.stopConversationWithFarewell(spokenTranscript);
          return;
        }
        if (voiceIntent && voiceIntent.type !== 'NAVIGATE') {
          const applied = applyPinkTikkySettingIntent(voiceIntent);
          if (applied) {
            const confirmMsg: MessengerMessage = {
              id: `ai_voice_setting_${Date.now() + 1}`,
              sender: 'them',
              kind: 'text',
              text: applied.confirmationText,
              timestamp: formatNowTime(),
            };
            setAllMessages((prev) => ({
              ...prev,
              chat_ai_tikky: [...(prev.chat_ai_tikky || []), confirmMsg],
            }));
            if (applied.shouldSpeak) {
              voice.speak(applied.confirmationText, applied.nextSettings.lang);
            }
            return;
          }
        }

        // Voice GPS Co-Pilot Command Router (Hands-Busy safe, instant Google Maps Deep Link)
        const gpsCmd = parseVoiceNavigationCommand(spokenTranscript);
        if (gpsCmd) {
          if (evaluateSleepCurfew().isCurfewWindow) {
            activateNightShiftOverride();
          }
          setTikkyGpsRoute(gpsCmd);
          const gpsReplyMsg: MessengerMessage = {
            id: `ai_gps_${Date.now() + 1}`,
            sender: 'them',
            kind: 'text',
            text: gpsCmd.cardSummary,
            timestamp: formatNowTime(),
          };
          setAllMessages((prev) => ({
            ...prev,
            chat_ai_tikky: [...(prev.chat_ai_tikky || []), gpsReplyMsg],
          }));
          voice.speak(gpsCmd.spokenConfirmation);
          return;
        }

        setTikkyThinking(true);
        try {
          const result = await brain.ask(spokenTranscript, {
            isOnline: tikkyIsOnlineRef.current,
            powerModeOverride: tikkyPowerModeRef.current,
            extraSystemContext: handsBusyContext,
            allowExternalAi: true,
            allowExternalSearch: true,
            outOfScopeContext: 'messenger',
          });
          setTikkyEvolution(result.evolutionState);
          setTikkyPowerMode(result.powerMode);
          const hasFallbackFailure =
            result.fallbackReason === 'offline' ||
            result.fallbackReason === 'solar_saver' ||
            result.fallbackReason === 'provider_cooldown' ||
            result.fallbackReason === 'no_provider_configured' ||
            result.fallbackReason === 'upstream_busy' ||
            result.fallbackReason === 'consent_required';
          setTikkyLastSource(hasFallbackFailure ? 'offline_local' : 'online');

          const replyMsg: MessengerMessage = {
            id: `ai_voice_${Date.now() + 1}`,
            sender: 'them',
            kind: 'text',
            text: result.reply,
            timestamp: formatNowTime(),
          };
          setAllMessages((prev) => ({
            ...prev,
            chat_ai_tikky: [...(prev.chat_ai_tikky || []), replyMsg],
          }));

          // Auto-sync global BCP-47 voice language to match the user's detected language
          const currentPrefix = getLangPrefix(pinkTikkyVoiceSettings.getSettings().lang);
          if (getLangPrefix(result.detectedLang) !== currentPrefix) {
            pinkTikkyVoiceSettings.setLang(result.detectedLang, { cancelSpeech: false });
          }

          voice.speak(result.reply, result.detectedLang);
        } catch {
          brain.bioSense.reportInternalError();
          setTikkyLastSource('offline_local');
        } finally {
          setTikkyThinking(false);
        }
      },
    });

    return () => {
      voice.dispose();
    };
  }, []);

  // Keep Pink Tikky Speech-to-Text language dynamically synced to current app language (with navigator.language fallback)
  useEffect(() => {
    const dynamicLang = resolveDynamicSpeechLang(langMeta.speechLocale);
    tikkyVoiceRef.current?.setLanguage(dynamicLang);
  }, [langMeta.speechLocale]);

  // Auto-arm continuous hands-free listening inside Pink Tikky's chat room, and release cleanly on exit
  useEffect(() => {
    const voice = tikkyVoiceRef.current;
    if (!voice) return;
    if (activeChatId === 'chat_ai_tikky') {
      voice.setLanguage(resolveDynamicSpeechLang(langMeta.speechLocale));
      voice.startBackgroundAutoArm({ proactiveKeepAlive: true });
      return () => {
        voice.muteAndStopAll();
        notifyPinkTikkyMicReleased('messenger_tikky_chat');
      };
    }
    return undefined;
  }, [activeChatId, langMeta.speechLocale]);

  const handleStartTikkyHandsFree = () => {
    const voice = tikkyVoiceRef.current;
    if (!voice) return;
    if (!voice.isSupported()) {
      flashToast('เบราว์เซอร์นี้ยังไม่รองรับระบบรับเสียงฟรี (Web Speech API) กรุณาเปิดผ่าน Chrome / Safari ค่ะ', 4000);
      return;
    }

    // Call startManualMic SYNCHRONOUSLY inside click/tap so mobile browsers keep UserActivation
    // and bind directly to the phone's voice-recognition microphone with zero Audio HAL lock.
    const activeSpeechLocale = resolveDynamicSpeechLang(langMeta.speechLocale);
    voice.setLanguage(activeSpeechLocale);
    const ok = voice.startManualMic({ handsFreeMode: true, proactiveKeepAlive: true });
    if (ok) {
      flashToast(`🎙️ เปิดไมค์รับเสียง (${activeSpeechLocale}) แล้วค่ะ พูดคุยได้เลย หรือพูด "หยุด" เพื่อพัก`);
    } else {
      flashToast('⚠️ ไม่สามารถเริ่มรับเสียงได้ในขณะนี้ กรุณาลองแตะไมค์อีกครั้งค่ะ', 3500);
    }
  };

  const handleHardMuteTikkyVoice = () => {
    const voice = tikkyVoiceRef.current;
    if (!voice) return;
    voice.muteAndStopAll();
    flashToast('🔇 ปิดไมค์และหยุดเสียง Pink Tikky เรียบร้อยแล้วค่ะ');
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setTikkyIsOnline(true);
      setTikkyLastSource((prev) => (tikkyPowerMode === 'normal' ? 'online' : prev));
    };
    const handleOffline = () => {
      setTikkyIsOnline(false);
      setTikkyLastSource('offline_local');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [tikkyPowerMode]);

  const handleToggleTikkyPowerMode = () => {
    const brain = tikkyBrainRef.current;
    if (!brain) return;
    const nextMode = brain.togglePowerMode();
    setTikkyPowerMode(nextMode);
    setTikkyLastSource(nextMode === 'solar_saver' || !tikkyIsOnline ? 'offline_local' : 'online');
    flashToast(
      nextMode === 'solar_saver'
        ? '☀️ สลับเป็นโหมด solar_saver (Offline Local ประหยัดพลังงาน)'
        : '⚡ สลับเป็นโหมด normal พร้อมทำงานเต็มที่'
    );
  };

  const handleTikkyFeedbackSuccess = (msgId: string, replyText: string) => {
    const brain = tikkyBrainRef.current;
    if (!brain) return;
    const shortSummary = (replyText || 'คำตอบที่เป็นประโยชน์จาก Pink Tikky')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100);
    const updated = brain.evolution.recordSuccess(shortSummary);
    setTikkyEvolution(updated);
    setTikkyFeedbackByMsg((prev) => ({ ...prev, [msgId]: 'success' }));
    flashToast(`💖 ขอบคุณค่ะ! Pink Tikky เติบโตเป็น Lv.${updated.level} (${updated.resonanceScore} pts)`);
  };

  const handleTikkyFeedbackCorrection = (msgId: string) => {
    const brain = tikkyBrainRef.current;
    if (!brain) return;
    const updated = brain.evolution.recordSoftCorrection('ผู้ใช้ต้องการคำตอบที่ตรงใจกว่านี้');
    setTikkyEvolution(updated);
    setTikkyFeedbackByMsg((prev) => ({ ...prev, [msgId]: 'correction' }));
    flashToast('🌱 รับทราบค่ะ! Tikky จดจำบทเรียนนี้ไว้ปรับปรุงคำตอบให้ดีขึ้นแล้วค่ะ');
  };

  const flashToast = (msg: string, durationMs = 3000) => {
    setInlineToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setInlineToast(null), durationMs);
  };

  // Unified contacts list (Groups + Direct Contacts with synced isFriend flag)
  const contacts = useMemo<MessengerContact[]>(() => {
    const syncedDirect = directContacts.map((c) => ({
      ...c,
      isFriend: c.isAI ? true : friendsList.includes(c.id),
    }));
    return [...groupChats, ...syncedDirect];
  }, [groupChats, directContacts, friendsList]);

  // Safe localStorage persistence
  useEffect(() => {
    try {
      localStorage.setItem(MESSENGER_MESSAGES_KEY, JSON.stringify(allMessages));
    } catch {
      // ignore
    }
  }, [allMessages]);

  useEffect(() => {
    try {
      localStorage.setItem(MESSENGER_NOTES_KEY, JSON.stringify(notesByChat));
    } catch {
      // ignore
    }
  }, [notesByChat]);

  useEffect(() => {
    try {
      localStorage.setItem(MESSENGER_GROUPS_KEY, JSON.stringify(groupChats));
    } catch {
      // ignore
    }
  }, [groupChats]);

  useEffect(() => {
    try {
      localStorage.setItem(MESSENGER_FRIENDS_KEY, JSON.stringify(friendsList));
    } catch {
      // ignore
    }
  }, [friendsList]);

  useEffect(() => {
    try {
      localStorage.setItem(MESSENGER_BLOCKED_KEY, JSON.stringify(blockedUsers));
    } catch {
      // ignore
    }
  }, [blockedUsers]);

  useEffect(() => {
    try {
      localStorage.setItem(
        MESSENGER_PERMANENT_BLOCKED_KEY,
        JSON.stringify(permanentBlockedIds)
      );
    } catch {
      // ignore
    }
  }, [permanentBlockedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        MESSENGER_UNBLOCK_REQUESTS_KEY,
        JSON.stringify(unblockRequests)
      );
    } catch {
      // ignore
    }
  }, [unblockRequests]);

  useEffect(() => {
    try {
      localStorage.setItem(MESSENGER_REPORTS_KEY, JSON.stringify(safetyReports));
    } catch {
      // ignore
    }
  }, [safetyReports]);

  // Report total unread count back to Feed badge
  const totalUnread = useMemo(
    () =>
      contacts
        .filter((c) => !c.archived && !c.hidden && !blockedUsers.includes(c.id))
        .reduce((acc, c) => acc + (c.unreadCount || 0), 0),
    [contacts, blockedUsers]
  );

  useEffect(() => {
    onUnreadCountChange?.(totalUnread);
  }, [totalUnread, onUnreadCountChange]);

  // Show recipient selector when a Feed post is shared
  useEffect(() => {
    if (pendingSharedPost && isOpen) {
      setActiveChatId(null);
      setDrawerOpen(false);
      setDrawerSection(null);
    }
  }, [pendingSharedPost, isOpen]);

  const activeMessages = useMemo(
    () => (activeChatId ? allMessages[activeChatId] || [] : []),
    [activeChatId, allMessages]
  );

  useEffect(() => {
    if (!isOpen || !activeChatId) return;
    const raf = window.requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, activeChatId, activeMessages.length]);

  // Real-Time WebSocket + WebRTC Call refs/state for cross-device Messenger chats & Voice/Video calls
  const messengerWsRef = useRef<RealtimeRoomClient | null>(null);
  const messengerWsConnectedRef = useRef<boolean>(false);
  const callLocalStreamRef = useRef<MediaStream | null>(null);
  const [callLocalStream, setCallLocalStream] = useState<MediaStream | null>(null);
  const [callRemoteStream, setCallRemoteStream] = useState<MediaStream | null>(null);
  const seenWsChatIdsRef = useRef<Set<string>>(new Set());

  // Connect active human chat room to real WebSocket Signaling Hub
  useEffect(() => {
    if (!isOpen || !activeChatId || activeChatId === 'chat_ai_tikky') {
      messengerWsConnectedRef.current = false;
      messengerWsRef.current?.dispose();
      messengerWsRef.current = null;
      return;
    }

    const client = new RealtimeRoomClient({
      roomId: `messenger:${activeChatId}`,
      displayName: currentUserName,
      role: 'participant',
      callbacks: {
        onConnectionChange: (connected) => {
          messengerWsConnectedRef.current = connected;
        },
        onChatMessage: (entry) => {
          if (seenWsChatIdsRef.current.has(entry.id)) return;
          seenWsChatIdsRef.current.add(entry.id);
          if (entry.fromPeerId === client.getSelfPeerId()) return;
          const incoming: MessengerMessage = {
            id: entry.id,
            sender: 'them',
            kind: 'text',
            text: entry.text,
            timestamp: formatNowTime(),
          };
          setAllMessages((prev) => {
            const list = prev[activeChatId] || [];
            if (list.some((m) => m.id === entry.id)) return prev;
            return { ...prev, [activeChatId]: [...list, incoming] };
          });
        },
        onIncomingCall: ({ callType }) => {
          setActiveCall((curr) =>
            curr
              ? curr
              : {
                  type: callType,
                  contactId: activeChatId,
                  startedAt: Date.now(),
                  muted: false,
                  cameraOff: callType === 'voice',
                  speakerOn: true,
                }
          );
        },
        onCallEnded: () => {
          setActiveCall(null);
        },
        onRemoteStream: (_peerId, stream) => {
          setCallRemoteStream(stream);
        },
        onRemoteStreamEnded: () => {
          setCallRemoteStream(null);
        },
      },
    });

    messengerWsRef.current = client;
    client.connect();

    return () => {
      messengerWsConnectedRef.current = false;
      client.dispose();
      if (messengerWsRef.current === client) {
        messengerWsRef.current = null;
      }
      setCallRemoteStream(null);
    };
  }, [isOpen, activeChatId, currentUserName]);

  // Call timer + Real WebRTC Voice/Video Call Media & P2P Real-Time Priority
  useEffect(() => {
    if (!activeCall) {
      setCallElapsedSec(0);
      if (callLocalStreamRef.current) {
        callLocalStreamRef.current.getTracks().forEach((t) => t.stop());
        callLocalStreamRef.current = null;
        setCallLocalStream(null);
      }
      setCallRemoteStream(null);
      messengerWsRef.current?.setLocalStream(null);
      messengerWsRef.current?.closeAllPeerConnections();
      updateLiveSystemContext({ inRealTimeCall: false, activeCallType: 'none' });
      return;
    }

    const rtId = enterRealTimeSession(
      activeCall.type === 'video' ? 'video-call' : 'call',
      `messenger_${activeCall.contactId}`
    );
    updateLiveSystemContext({
      inRealTimeCall: true,
      activeCallType: activeCall.type,
    });

    let cancelled = false;
    const startCallMedia = async () => {
      // Camera & getUserMedia disabled for Zero-PII privacy — stay in signaling/avatar call mode
      if (cancelled) return;
      messengerWsRef.current?.sendCallRequest(activeCall.type);
      void messengerWsRef.current?.connectToAllPeers();
    };
    void startCallMedia();

    const interval = window.setInterval(() => {
      setCallElapsedSec(Math.floor((Date.now() - activeCall.startedAt) / 1000));
    }, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      exitRealTimeSession(rtId);
      if (callLocalStreamRef.current) {
        callLocalStreamRef.current.getTracks().forEach((t) => t.stop());
        callLocalStreamRef.current = null;
        setCallLocalStream(null);
      }
      messengerWsRef.current?.sendCallEnd();
      messengerWsRef.current?.setLocalStream(null);
      messengerWsRef.current?.closeAllPeerConnections();
      updateLiveSystemContext({ inRealTimeCall: false, activeCallType: 'none' });
    };
  }, [activeCall?.contactId, activeCall?.type]);

  // Sync mute & camera-off buttons directly to real WebRTC MediaStreamTracks
  useEffect(() => {
    const stream = callLocalStreamRef.current;
    if (!stream || !activeCall) return;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !activeCall.muted;
    });
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !activeCall.cameraOff;
    });
  }, [activeCall?.muted, activeCall?.cameraOff]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (aiReplyTimerRef.current) window.clearTimeout(aiReplyTimerRef.current);
    };
  }, []);

  const activeContact = useMemo(
    () => contacts.find((c) => c.id === activeChatId) || null,
    [contacts, activeChatId]
  );

  const isActiveBlocked = useMemo(
    () => (activeContact ? blockedUsers.includes(activeContact.id) : false),
    [activeContact, blockedUsers]
  );

  const isActivePermanentBlocked = useMemo(
    () => (activeContact ? permanentBlockedIds.includes(activeContact.id) : false),
    [activeContact, permanentBlockedIds]
  );

  const activeExistingUnblockReq = useMemo(
    () =>
      activeContact
        ? unblockRequests.find((r) => r.senderId === activeContact.id) || null
        : null,
    [activeContact, unblockRequests]
  );

  // Friends-Only Call Shield check
  const isCallAllowedForActive = useMemo(() => {
    if (!activeContact) return false;
    if (blockedUsers.includes(activeContact.id)) return false;
    if (activeContact.isGroup) return true;
    if (!friendsOnlyCalls) return true;
    return activeContact.isFriend;
  }, [activeContact, blockedUsers, friendsOnlyCalls]);

  const floatingHeadContact = useMemo(
    () =>
      contacts.find((c) => c.id === (activeChatId || lastActiveChatId)) ||
      contacts[0],
    [contacts, activeChatId, lastActiveChatId]
  );

  const activeNotes = useMemo(
    () => (activeChatId ? notesByChat[activeChatId] || [] : []),
    [activeChatId, notesByChat]
  );

  const unfinishedNotesCount = useMemo(
    () => activeNotes.filter((n) => !n.done).length,
    [activeNotes]
  );

  const confirmedFriendsForGroup = useMemo(
    () =>
      contacts.filter(
        (c) => !c.isGroup && c.isFriend && !blockedUsers.includes(c.id)
      ),
    [contacts, blockedUsers]
  );

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (c.archived || c.hidden) return false;
      if (!q) return true;
      if (c.name.toLowerCase().includes(q) || c.role.toLowerCase().includes(q)) {
        return true;
      }
      const msgs = allMessages[c.id] || [];
      return msgs.some(
        (m) =>
          (m.text && m.text.toLowerCase().includes(q)) ||
          (m.stickerLabel && m.stickerLabel.toLowerCase().includes(q))
      );
    });
  }, [contacts, allMessages, searchQuery]);

  const archivedContacts = useMemo(
    () => contacts.filter((c) => c.archived),
    [contacts]
  );

  const blockedContactProfiles = useMemo(
    () => contacts.filter((c) => blockedUsers.includes(c.id)),
    [contacts, blockedUsers]
  );

  const visibleGroupChats = useMemo(
    () => groupChats.filter((g) => !g.archived && !g.hidden),
    [groupChats]
  );

  const onlineContacts = useMemo(
    () =>
      contacts.filter(
        (c) =>
          !c.archived &&
          !c.hidden &&
          !c.isGroup &&
          c.online &&
          !blockedUsers.includes(c.id)
      ),
    [contacts, blockedUsers]
  );

  const displayedMessages = useMemo(() => {
    const q = chatSearchQuery.trim().toLowerCase();
    if (!q) return activeMessages;
    return activeMessages.filter(
      (m) =>
        (m.text && m.text.toLowerCase().includes(q)) ||
        (m.stickerLabel && m.stickerLabel.toLowerCase().includes(q)) ||
        (m.sharedPost?.excerpt && m.sharedPost.excerpt.toLowerCase().includes(q))
    );
  }, [activeMessages, chatSearchQuery]);

  const renderContactAvatar = (contact: MessengerContact, px: number) => {
    if (contact.isAI) {
      return (
        <div className="w-full h-full rounded-full overflow-hidden">
          <PinkTikkyAvatar size={px} />
        </div>
      );
    }
    if (contact.isGroup) {
      const preset = contact.groupAvatarPreset || 'pink_tikky';
      if (preset === 'pink_tikky') {
        return (
          <div className="w-full h-full rounded-full overflow-hidden">
            <PinkTikkyAvatar size={px} />
          </div>
        );
      }
      return <span className="text-base">{GROUP_PRESET_STYLE[preset].emoji || '👥'}</span>;
    }
    return <span>{contact.initials}</span>;
  };

  const openChatRoom = (chatId: string) => {
    setActiveChatId(chatId);
    setLastActiveChatId(chatId);
    setDrawerOpen(false);
    setDrawerSection(null);
    setDetailsOpen(false);
    setSafetyMenuOpen(false);
    setRowMenuContactId(null);
    setActiveTray('none');
    setNotesOpen(false);
    setConfirmDeleteNoteId(null);
    setConfirmLeaveGroup(false);
    setEditingGroupName(false);
    setAddingGroupMembers(false);
    setSelectedInviteIds([]);
    setShowBlockedPerspective(false);
    setReactionTargetId(null);
    setChatSearchQuery('');
    setDirectContacts((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0, hidden: false } : c))
    );
    setGroupChats((prev) =>
      prev.map((g) => (g.id === chatId ? { ...g, unreadCount: 0, hidden: false } : g))
    );
  };

  const appendMessage = (chatId: string, msg: MessengerMessage) => {
    setAllMessages((prev) => ({
      ...prev,
      [chatId]: [...(prev[chatId] || []), msg],
    }));

    // Broadcast human chat messages live over WebSocket (or queue in Aerospace DTN Black Box when offline or signaling host is unavailable)
    if (chatId !== 'chat_ai_tikky' && msg.sender === 'me' && msg.kind === 'text' && msg.text) {
      seenWsChatIdsRef.current.add(msg.id);
      const sentWs = messengerWsConnectedRef.current
        ? messengerWsRef.current?.sendChatMessage(msg.text, 'text', undefined, msg.id)
        : false;
      if (!sentWs) {
        void enqueueDtnBundle({
          kind: 'message',
          data: { chatId, text: msg.text, sender: currentUserName },
          idempotencyKey: msg.id,
        }).catch((err) => {
          console.warn('[MessengerDTN] enqueue failed:', err);
        });
      }
    }

    if (chatId === 'chat_ai_tikky' && msg.sender === 'me' && msg.kind !== 'note_alert') {
      if (aiReplyTimerRef.current) window.clearTimeout(aiReplyTimerRef.current);

      if (msg.kind === 'text' && msg.text && tikkyBrainRef.current) {
        const brain = tikkyBrainRef.current;
        const userText = msg.text;

        const gpsCmd = parseVoiceNavigationCommand(userText);
        if (gpsCmd) {
          if (evaluateSleepCurfew().isCurfewWindow) {
            activateNightShiftOverride();
          }
          setTikkyGpsRoute(gpsCmd);
          const gpsReplyMsg: MessengerMessage = {
            id: `ai_gps_${Date.now() + 1}`,
            sender: 'them',
            kind: 'text',
            text: gpsCmd.cardSummary,
            timestamp: formatNowTime(),
          };
          setAllMessages((prev) => ({
            ...prev,
            [chatId]: [...(prev[chatId] || []), gpsReplyMsg],
          }));
          return;
        }

        setTikkyThinking(true);
        void brain
          .ask(userText, {
            isOnline: tikkyIsOnline,
            powerModeOverride: tikkyPowerMode,
            allowExternalAi: true,
            allowExternalSearch: true,
            outOfScopeContext: 'messenger',
          })
          .then((result) => {
            setTikkyEvolution(result.evolutionState);
            setTikkyPowerMode(result.powerMode);
            const hasFallbackFailure =
              result.fallbackReason === 'offline' ||
              result.fallbackReason === 'solar_saver' ||
              result.fallbackReason === 'provider_cooldown' ||
              result.fallbackReason === 'no_provider_configured' ||
              result.fallbackReason === 'upstream_busy' ||
              result.fallbackReason === 'consent_required';
            setTikkyLastSource(hasFallbackFailure ? 'offline_local' : 'online');
            const nowTime = formatNowTime();
            const replyMessage: MessengerMessage = {
              id: `ai_tx_${Date.now() + 1}`,
              sender: 'them',
              kind: 'text',
              text: result.reply,
              timestamp: nowTime,
            };
            setAllMessages((prev) => ({
              ...prev,
              [chatId]: [...(prev[chatId] || []), replyMessage],
            }));
          })
          .catch(() => {
            brain.bioSense.reportInternalError();
            setTikkyLastSource('offline_local');
          })
          .finally(() => {
            setTikkyThinking(false);
          });
      } else {
        aiReplyTimerRef.current = window.setTimeout(() => {
          const reply = buildAiReply(msg);
          const nowTime = formatNowTime();
          const incoming: MessengerMessage[] = [];
          if (reply.stickerPose) {
            incoming.push({
              id: `ai_st_${Date.now()}`,
              sender: 'them',
              kind: 'sticker',
              stickerPose: reply.stickerPose,
              stickerLabel: reply.stickerLabel,
              timestamp: nowTime,
            });
          }
          if (reply.text) {
            incoming.push({
              id: `ai_tx_${Date.now() + 1}`,
              sender: 'them',
              kind: 'text',
              text: reply.text,
              timestamp: nowTime,
            });
          }
          if (incoming.length > 0) {
            setAllMessages((prev) => ({
              ...prev,
              [chatId]: [...(prev[chatId] || []), ...incoming],
            }));
          }
        }, 650);
      }
    }
  };

  // LINE-style Create Group Chat
  const handleCreateGroupChat = (payload: {
    name: string;
    avatarPreset: GroupAvatarPreset;
    memberIds: string[];
  }) => {
    const groupId = `group_${Date.now()}`;
    const memberNames = payload.memberIds
      .map((id) => contacts.find((c) => c.id === id)?.name)
      .filter(Boolean) as string[];
    const allMembers = [currentUserName || 'คุณ', ...memberNames];
    const presetStyle = GROUP_PRESET_STYLE[payload.avatarPreset];

    const newGroup: MessengerContact = {
      id: groupId,
      name: payload.name,
      role: `กลุ่มแชทส่วนตัว · ${allMembers.length} สมาชิก`,
      avatarColor: presetStyle.gradient,
      initials: payload.name.slice(0, 2),
      online: true,
      unreadCount: 0,
      isFriend: true,
      isGroup: true,
      groupMembers: allMembers,
      groupAvatarPreset: payload.avatarPreset,
    };

    setGroupChats((prev) => [newGroup, ...prev]);
    setAllMessages((prev) => ({
      ...prev,
      [groupId]: [
        {
          id: `grp_init_${Date.now()}`,
          sender: 'them',
          senderName: 'ระบบกลุ่ม PopSocial',
          kind: 'text',
          text: `🎉 สร้างกลุ่ม "${payload.name}" สำเร็จ! สมาชิก ${allMembers.length} คน (${allMembers.join(', ')}) สามารถแชท ส่งสติกเกอร์น้อง Pink Tikky และใช้ 📝 โน้ตกันลืมร่วมกันได้ทันทีค่ะ`,
          timestamp: formatNowTime(),
        },
      ],
    }));
    setCreateGroupOpen(false);
    openChatRoom(groupId);
    flashToast(`สร้างกลุ่ม "${payload.name} (${allMembers.length})" เรียบร้อยแล้ว`);
  };

  const handleRenameActiveGroup = () => {
    if (!activeContact?.isGroup) return;
    const trimmed = groupNameDraft.trim();
    if (!trimmed) return;
    setGroupChats((prev) =>
      prev.map((g) => (g.id === activeContact.id ? { ...g, name: trimmed } : g))
    );
    setEditingGroupName(false);
    flashToast(`เปลี่ยนชื่อกลุ่มเป็น "${trimmed}" แล้ว`);
  };

  const handleAddSelectedMembersToGroup = () => {
    if (!activeContact?.isGroup || selectedInviteIds.length === 0) return;
    const currentMembers = activeContact.groupMembers || [];
    const friendsToAdd = confirmedFriendsForGroup.filter(
      (f) => selectedInviteIds.includes(f.id) && !currentMembers.includes(f.name)
    );
    if (friendsToAdd.length === 0) return;
    const addedNames = friendsToAdd.map((f) => f.name);
    const nextMembers = [...currentMembers, ...addedNames];
    setGroupChats((prev) =>
      prev.map((g) =>
        g.id === activeContact.id
          ? {
              ...g,
              groupMembers: nextMembers,
              role: `กลุ่มแชทส่วนตัว · ${nextMembers.length} สมาชิก`,
            }
          : g
      )
    );
    appendMessage(activeContact.id, {
      id: `grp_inv_${Date.now()}`,
      sender: 'them',
      senderName: 'ระบบกลุ่ม PopSocial',
      kind: 'text',
      text: `✨ ${currentUserName} เพิ่ม ${addedNames.join(', ')} เข้ากลุ่มแล้ว (รวม ${nextMembers.length} คน)`,
      timestamp: formatNowTime(),
    });
    setSelectedInviteIds([]);
    setAddingGroupMembers(false);
    flashToast(`เพิ่มสมาชิก ${addedNames.length} คนเข้ากลุ่ม "${activeContact.name}" แล้ว`);
  };

  const handleCopyGroupInviteLink = (group: MessengerContact) => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://unisociety.app';
    const inviteUrl = `${origin}/popsocial/invite/${encodeURIComponent(group.id)}`;
    void copyTextWithFallback(inviteUrl).then((copied) => {
      flashToast(
        copied
          ? `🔗 คัดลอกลิงก์เชิญเข้ากลุ่ม "${group.name}" เรียบร้อยแล้ว`
          : 'ไม่สามารถคัดลอกลิงก์เชิญอัตโนมัติได้ กรุณาคัดลอกด้วยตนเอง',
        3200
      );
    });
  };

  const handleLeaveGroupConfirmed = () => {
    if (!activeContact?.isGroup) return;
    const leavingName = activeContact.name;
    const leavingId = activeContact.id;
    setGroupChats((prev) => prev.filter((g) => g.id !== leavingId));
    setActiveChatId(null);
    setDetailsOpen(false);
    setConfirmLeaveGroup(false);
    flashToast(`ออกจากกลุ่ม "${leavingName}" เรียบร้อยแล้ว`);
  };

  // Friends-Only Call Shield
  const handleAttemptCall = (type: 'voice' | 'video') => {
    if (!activeContact) return;
    if (blockedUsers.includes(activeContact.id)) {
      flashToast(`⛔ ไม่สามารถโทรหา ${activeContact.name} ได้ เนื่องจากคุณบล็อกผู้ใช้นี้อยู่`, 3500);
      return;
    }
    if (!isCallAllowedForActive) {
      flashToast(
        '🔒 เพื่อความปลอดภัย หากยังไม่ได้เป็นเพื่อนกัน ไม่อนุญาตให้โทรเสียงหรือวิดีโอคอล กรุณายืนยันการเป็นเพื่อนก่อน',
        4200
      );
      return;
    }
    setActiveCall({
      type,
      contactId: activeContact.id,
      startedAt: Date.now(),
      muted: false,
      cameraOff: type === 'voice',
      speakerOn: true,
    });
  };

  const handleConfirmFriendship = (chatId: string) => {
    if (!friendsList.includes(chatId)) {
      setFriendsList((prev) => [...prev, chatId]);
    }
    setDirectContacts((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? {
              ...c,
              name: c.name.replace(/\s*\(ยังไม่ได้เป็นเพื่อน\)/g, ''),
              role: 'เพื่อนใน UniSociety · ยืนยันแล้ว',
              isFriend: true,
            }
          : c
      )
    );
    flashToast('✅ รับเป็นเพื่อนเรียบร้อยแล้ว! ปลดล็อกปุ่มโทรเสียงและวิดีโอคอลแล้วค่ะ', 3400);
  };

  // Block / Unblock / Hide / Report handlers
  const handleBlockUser = (chatId: string) => {
    const target = contacts.find((c) => c.id === chatId);
    if (!target || target.isGroup) return;
    if (!blockedUsers.includes(chatId)) {
      setBlockedUsers((prev) => [...prev, chatId]);
    }
    setSafetyMenuOpen(false);
    setRowMenuContactId(null);
    flashToast(`⛔ บล็อก ${target.name} เรียบร้อยแล้ว ปิดกั้นข้อความและการโทรทั้งหมด`);
  };

  const handleUnblockUser = (chatId: string, openRoomAfter = false) => {
    const target = contacts.find((c) => c.id === chatId);
    setBlockedUsers((prev) => prev.filter((id) => id !== chatId));
    setPermanentBlockedIds((prev) => prev.filter((id) => id !== chatId));
    setUnblockRequests((prev) => prev.filter((r) => r.senderId !== chatId));
    setShowBlockedPerspective(false);
    setOpenUnblockReqId(null);
    if (openRoomAfter) {
      openChatRoom(chatId);
    }
    if (target) {
      flashToast(`✅ ปลดบล็อก ${target.name} และกลับมาคุยกันได้แล้วค่ะ`);
    }
  };

  const handleHideChat = (chatId: string) => {
    setDirectContacts((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, hidden: true } : c))
    );
    setGroupChats((prev) =>
      prev.map((g) => (g.id === chatId ? { ...g, hidden: true } : g))
    );
    if (activeChatId === chatId) setActiveChatId(null);
    setRowMenuContactId(null);
    setSafetyMenuOpen(false);
    flashToast('🙈 ซ่อนแชทนี้จากหน้าหลักแล้ว');
  };

  const handleSubmitSafetyReport = (category: ReportCategoryId, details: string) => {
    if (!reportTarget) return;
    const record: SafetyReportRecord = {
      id: `rep_${Date.now()}`,
      targetChatId: reportTarget.chatId,
      targetName: reportTarget.targetName,
      messageId: reportTarget.messageId,
      messageExcerpt: reportTarget.messageExcerpt,
      category,
      details,
      createdAt: formatNowTime(),
    };
    setSafetyReports((prev) => [record, ...prev]);
  };

  // Unblock Request (Sender side: max 1 time, ZERO read receipt)
  const handleSendUnblockRequest = () => {
    if (!activeContact || activeExistingUnblockReq || isActivePermanentBlocked) return;
    const trimmed = unblockDraft.trim();
    if (!trimmed) return;
    const newReq: UnblockRequestItem = {
      id: `ubr_${Date.now()}`,
      senderId: activeContact.id,
      senderName: activeContact.name,
      senderInitials: activeContact.initials,
      senderAvatarColor: activeContact.avatarColor,
      message: trimmed,
      sentAt: `วันนี้ ${formatNowTime()}`,
    };
    setUnblockRequests((prev) => [newReq, ...prev]);
    setUnblockDraft('');
    flashToast('⏳ ส่งคำขอรอปลดบล็อกแล้ว (รอการพิจารณาจากผู้รับ)');
  };

  const handlePermanentBlockRequest = (req: UnblockRequestItem) => {
    setUnblockRequests((prev) => prev.filter((r) => r.id !== req.id));
    if (!permanentBlockedIds.includes(req.senderId)) {
      setPermanentBlockedIds((prev) => [...prev, req.senderId]);
    }
    if (!blockedUsers.includes(req.senderId)) {
      setBlockedUsers((prev) => [...prev, req.senderId]);
    }
    setOpenUnblockReqId(null);
    flashToast(`⛔ คงสถานะบล็อกถาวรสำหรับ ${req.senderName} และลบคำขอแล้ว`);
  };

  // Standard messaging handlers
  const handleSendText = () => {
    if (!activeChatId || isActiveBlocked) return;
    const trimmed = messageInput.trim();
    if (!trimmed) return;
    appendMessage(activeChatId, {
      id: `msg_${Date.now()}`,
      sender: 'me',
      senderName: currentUserName,
      kind: 'text',
      text: trimmed,
      timestamp: formatNowTime(),
    });
    setMessageInput('');
  };

  const handleSendSticker = (pose: PinkTikkyPose, label: string) => {
    if (!activeChatId || isActiveBlocked) return;
    appendMessage(activeChatId, {
      id: `stk_${Date.now()}`,
      sender: 'me',
      senderName: currentUserName,
      kind: 'sticker',
      stickerPose: pose,
      stickerLabel: label,
      timestamp: formatNowTime(),
    });
    setActiveTray('none');
  };

  const handleSendAnimatedEmoji = (emoji: string) => {
    if (!activeChatId || isActiveBlocked) return;
    appendMessage(activeChatId, {
      id: `emj_${Date.now()}`,
      sender: 'me',
      senderName: currentUserName,
      kind: 'emoji',
      emoji,
      timestamp: formatNowTime(),
    });
    setActiveTray('none');
  };

  const handlePickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!activeChatId || isActiveBlocked) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (!result) return;
      appendMessage(activeChatId, {
        id: `img_${Date.now()}`,
        sender: 'me',
        senderName: currentUserName,
        kind: 'image',
        imageUrl: result,
        timestamp: formatNowTime(),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSendSharedPostToContact = (chatId: string) => {
    if (!pendingSharedPost) return;
    if (blockedUsers.includes(chatId)) {
      flashToast('ไม่สามารถส่งโพสต์ให้ผู้ใช้ที่ถูกบล็อกได้');
      return;
    }
    appendMessage(chatId, {
      id: `shared_${Date.now()}`,
      sender: 'me',
      kind: 'shared_post',
      sharedPost: pendingSharedPost,
      timestamp: formatNowTime(),
    });
    onClearPendingSharedPost();
    openChatRoom(chatId);
    flashToast('ส่งโพสต์เข้าห้องแชท Messenger เรียบร้อยแล้ว');
  };

  const handleAddNote = () => {
    if (!activeChatId) return;
    const trimmed = noteInput.trim();
    if (!trimmed) return;
    const newNote: MessengerNoteItem = {
      id: `note_${Date.now()}`,
      text: trimmed,
      category: noteCategory,
      authorName: currentUserName || 'คุณ',
      createdAt: formatNowTime(),
      done: false,
    };
    setNotesByChat((prev) => ({
      ...prev,
      [activeChatId]: [newNote, ...(prev[activeChatId] || [])],
    }));
    appendMessage(activeChatId, {
      id: `note_alert_${Date.now()}`,
      sender: 'me',
      kind: 'note_alert',
      text: `📝 เพิ่มโน้ตใหม่แล้วนะ: ${trimmed}`,
      timestamp: formatNowTime(),
    });
    setNoteInput('');
  };

  const handleToggleNoteDone = (noteId: string) => {
    if (!activeChatId) return;
    setNotesByChat((prev) => ({
      ...prev,
      [activeChatId]: (prev[activeChatId] || []).map((n) =>
        n.id === noteId ? { ...n, done: !n.done } : n
      ),
    }));
  };

  const handleDeleteNoteConfirmed = (noteId: string) => {
    if (!activeChatId) return;
    setNotesByChat((prev) => ({
      ...prev,
      [activeChatId]: (prev[activeChatId] || []).filter((n) => n.id !== noteId),
    }));
    setConfirmDeleteNoteId(null);
  };

  const handleSelectReaction = (msgId: string, emoji: string) => {
    if (!activeChatId) return;
    setAllMessages((prev) => ({
      ...prev,
      [activeChatId]: (prev[activeChatId] || []).map((m) =>
        m.id === msgId
          ? { ...m, reaction: m.reaction === emoji ? undefined : emoji }
          : m
      ),
    }));
    setReactionTargetId(null);
  };

  const startLongPress = (msgId: string) => {
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      setReactionTargetId(msgId);
    }, 380);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleToggleArchiveContact = (chatId: string) => {
    const target = contacts.find((c) => c.id === chatId);
    if (!target) return;
    if (target.isGroup) {
      setGroupChats((prev) =>
        prev.map((g) => (g.id === chatId ? { ...g, archived: !g.archived } : g))
      );
    } else {
      setDirectContacts((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, archived: !c.archived } : c))
      );
    }
    setRowMenuContactId(null);
    if (target.archived) {
      flashToast(`นำแชท ${target.name} กลับสู่หน้าหลักแล้ว`);
    } else {
      flashToast(`จัดเก็บแชท ${target.name} แล้ว`);
      if (activeChatId === chatId) setActiveChatId(null);
    }
  };

  const handleAcceptFriendRequest = (req: MessengerFriendRequest) => {
    const newId = `chat_${req.id}`;
    setFriendRequests((prev) => prev.filter((r) => r.id !== req.id));
    setFriendsList((prev) => (prev.includes(newId) ? prev : [...prev, newId]));
    setDirectContacts((prev) => [
      {
        id: newId,
        name: req.name,
        role: 'เพื่อนใหม่ใน UniSociety',
        avatarColor: req.avatarColor,
        initials: req.initials,
        online: true,
        activeNote: 'เพิ่งเป็นเพื่อนกัน ✨',
        unreadCount: 0,
        isFriend: true,
      },
      ...prev,
    ]);
    setAllMessages((prev) => ({
      ...prev,
      [newId]: [
        {
          id: `welcome_${Date.now()}`,
          sender: 'them',
          kind: 'text',
          text: 'ยินดีที่ได้เป็นเพื่อนกันใน PopSocial Messenger นะคะ!',
          timestamp: formatNowTime(),
        },
      ],
    }));
    flashToast(`ยอมรับ ${req.name} เป็นเพื่อนแล้ว`);
  };

  const handleAcceptMessageRequest = (req: MessengerMessageRequest) => {
    const newId = `chat_${req.id}`;
    setMessageRequests((prev) => prev.filter((r) => r.id !== req.id));
    // Starts as isFriend: false so Friends-Only Call Shield protects automatically!
    setDirectContacts((prev) => [
      {
        id: newId,
        name: req.name,
        role: 'คำขอส่งข้อความ · ยังไม่ได้เป็นเพื่อน',
        avatarColor: req.avatarColor,
        initials: req.initials,
        online: true,
        unreadCount: 0,
        isFriend: false,
      },
      ...prev,
    ]);
    setAllMessages((prev) => ({
      ...prev,
      [newId]: [
        {
          id: `mr_msg_${Date.now()}`,
          sender: 'them',
          kind: 'text',
          text: req.preview,
          timestamp: formatNowTime(),
        },
      ],
    }));
    openChatRoom(newId);
  };

  const formatCallTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // =========================================================================
  // FLOATING CHAT HEAD (Minimized Mode over Feed)
  // =========================================================================
  if (isMinimized && !isOpen) {
    return (
      <div className="fixed bottom-5 right-4 z-[95] flex flex-col items-end gap-2">
        <div className="relative group">
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดปุ่มแชทลอย"
            className="absolute -top-1.5 -left-1.5 z-20 w-5 h-5 rounded-full bg-[#0E4D34] border border-[#D4AF37] text-[#F6D87E] flex items-center justify-center shadow-md hover:scale-110 transition-transform cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={onOpen}
            aria-label="เปิด PopSocial Messenger"
            title={`เปิดแชทกับ ${floatingHeadContact?.name || 'PopSocial Messenger'}`}
            className="relative w-14 h-14 rounded-full border-[3px] border-[#D4AF37] bg-gradient-to-br from-[#0E4D34] to-[#1A6B4A] text-white shadow-[0_10px_28px_rgba(14,77,52,0.45)] flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
          >
            {floatingHeadContact ? (
              renderContactAvatar(floatingHeadContact, 56)
            ) : (
              <span className="text-base font-extrabold">💬</span>
            )}
            <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-[#10B981] border-2 border-[#FFF5F6]" />
            {totalUnread > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#FF85CE] text-white text-[11px] font-extrabold border-2 border-[#FFF5F6] flex items-center justify-center shadow-md">
                {totalUnread > 99 ? '99+' : totalUnread}
              </span>
            )}
          </button>
        </div>
      </div>
    );
  }

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center sm:justify-end sm:p-4 bg-black/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="PopSocial Messenger"
    >
      <div className="relative w-full h-full sm:w-[445px] sm:h-[min(92vh,830px)] bg-[#FFF5F6] sm:rounded-[28px] sm:border-2 sm:border-[#D4AF37] shadow-[0_24px_64px_rgba(14,77,52,0.35)] flex flex-col overflow-hidden">
        {/* Inline Toast Banner */}
        {inlineToast && (
          <div className="absolute top-16 inset-x-4 z-[65] px-4 py-2.5 rounded-2xl bg-[#0E4D34] border-2 border-[#D4AF37] text-[#F6D87E] text-xs font-bold shadow-xl text-center leading-snug">
            {inlineToast}
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 1: MESSENGER HOME                                            */}
        {/* ================================================================= */}
        {!activeChatId && (
          <>
            <div className="shrink-0 bg-[#0E4D34] text-white px-3.5 py-3 border-b-2 border-[#D4AF37]/80 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="เปิดเมนู Messenger"
                  className="relative w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-[#F6D87E] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Menu className="w-5 h-5" />
                  {unblockRequests.length > 0 && (
                    <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-[#FF85CE] border border-[#0E4D34]" />
                  )}
                </button>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
                    PopSocial Messenger
                  </h2>
                  <p className="text-[10px] font-semibold text-[#F6D87E]/90 truncate">
                    UniSociety · {onlineContacts.length} คนออนไลน์
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* LINE-style Create Group Button */}
                <button
                  type="button"
                  onClick={() => setCreateGroupOpen(true)}
                  title="สร้างกลุ่มแชทใหม่ (ส่วนตัว/ครอบครัว)"
                  className="h-9 px-2.5 rounded-full bg-gradient-to-r from-[#F6D87E] to-[#D4AF37] hover:brightness-105 text-[#0E4D34] text-[11px] font-extrabold inline-flex items-center gap-1 shadow-xs cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>+ สร้างกลุ่ม</span>
                </button>

                <button
                  type="button"
                  onClick={() => openChatRoom('chat_ai_tikky')}
                  title="แชทกับ น้องพิงค์ ทิกกี้ AI"
                  className="w-9 h-9 rounded-full bg-[#FFF5F6] hover:scale-105 transition-transform border-2 border-[#FF85CE] overflow-hidden flex items-center justify-center cursor-pointer"
                >
                  <PinkTikkyAvatar size={36} />
                </button>

                <button
                  type="button"
                  onClick={onMinimize}
                  aria-label="ย่อเป็นปุ่มแชทลอย"
                  title="ย่อเป็นแชทลอย (Chat Head)"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#F6D87E] flex items-center justify-center cursor-pointer"
                >
                  <Minimize2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="ปิด Messenger"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Pending Shared Feed Post Banner */}
            {pendingSharedPost && (
              <div className="shrink-0 mx-3 mt-3 p-3 rounded-2xl bg-[#FFFBE6] border-2 border-[#D4AF37] shadow-sm">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E4D34]">
                    <Send className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>เลือกเพื่อนเพื่อส่งโพสต์นี้ใน Messenger</span>
                  </div>
                  <button
                    type="button"
                    onClick={onClearPendingSharedPost}
                    className="text-[11px] font-bold text-[#B82D65] hover:underline cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                </div>
                <div className="flex items-center gap-2.5 bg-white/85 rounded-xl p-2 border border-[#D4AF37]/40">
                  {pendingSharedPost.imageUrl && (
                    <img
                      src={pendingSharedPost.imageUrl}
                      alt=""
                      className="w-11 h-11 rounded-lg object-cover shrink-0 border border-[#D4AF37]/50"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#0E4D34] truncate">
                      โพสต์ของ {pendingSharedPost.authorName}
                    </p>
                    <p className="text-[11px] text-[#4C665B] line-clamp-2">
                      {pendingSharedPost.excerpt || 'เนื้อหามัลติมีเดียจากหน้าฟีด PopSocial'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Search Bar */}
            <div className="shrink-0 px-3.5 pt-3 pb-2">
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-white border border-[#D4AF37]/55 shadow-xs focus-within:border-[#0E4D34]">
                <Search className="w-4 h-4 text-[#0E4D34]/65 shrink-0" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาชื่อเพื่อน กลุ่มแชท หรือข้อความ..."
                  className="flex-1 bg-transparent text-sm text-[#0E4D34] placeholder:text-[#7D8F87] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-[#0E4D34]/60 hover:text-[#0E4D34] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Top Group Quick-Switch Bar + Active Now + Chat List */}
            <div
              className="flex-1 overflow-y-auto px-3 pb-5 space-y-4"
              onClick={() => {
                if (rowMenuContactId) setRowMenuContactId(null);
              }}
            >
              {/* TOP GROUP QUICK-SWITCH BAR (Unlimited Horizontal Scrollable Groups) */}
              <div className="pt-1">
                <div className="flex items-center justify-between px-1 mb-2">
                  <span className="text-[11px] font-extrabold tracking-wide text-[#0E4D34]">
                    👥 กลุ่มแชทของฉัน ({visibleGroupChats.length})
                  </span>
                  <span className="text-[10px] font-bold text-[#B82D65]">
                    {visibleGroupChats.length > 0
                      ? 'เลื่อนซ้าย-ขวาได้ไม่จำกัด · แตะเข้าแชททันที'
                      : 'สร้างกี่กลุ่มก็ได้ไม่จำกัด'}
                  </span>
                </div>

                <div className="flex items-start gap-3 overflow-x-auto pb-2 pt-1 px-1 no-scrollbar">
                  {/* Leftmost Dashed Gold Create Group Circle */}
                  <button
                    type="button"
                    onClick={() => setCreateGroupOpen(true)}
                    className="flex flex-col items-center w-[76px] shrink-0 group cursor-pointer"
                  >
                    <div className="w-14 h-14 rounded-full border-2 border-dashed border-[#D4AF37] bg-gradient-to-br from-[#FFFBE6] to-[#FFE4EC] group-hover:scale-105 transition-transform flex items-center justify-center text-[#0E4D34] shadow-xs">
                      <Plus className="w-6 h-6 stroke-[2.6] text-[#B68816]" />
                    </div>
                    <span className="mt-1.5 text-[11px] font-extrabold text-[#0E4D34] truncate w-full text-center">
                      + สร้างกลุ่ม
                    </span>
                  </button>

                  {/* Unlimited Created Groups */}
                  {visibleGroupChats.map((group) => {
                    const memberCount = group.groupMembers?.length || 1;
                    const isHighlighted = lastActiveChatId === group.id;
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() =>
                          pendingSharedPost
                            ? handleSendSharedPostToContact(group.id)
                            : openChatRoom(group.id)
                        }
                        className="flex flex-col items-center w-[78px] shrink-0 group cursor-pointer"
                      >
                        <div
                          className={`relative w-14 h-14 rounded-full bg-gradient-to-br ${group.avatarColor} flex items-center justify-center text-white font-extrabold text-sm shadow-sm group-hover:scale-105 transition-transform ${
                            isHighlighted
                              ? 'border-[2.5px] border-[#D4AF37] ring-2 ring-[#FF85CE] ring-offset-2 ring-offset-[#FFF5F6]'
                              : 'border-2 border-[#D4AF37]/80'
                          }`}
                        >
                          {renderContactAvatar(group, 56)}
                          <span className="absolute -bottom-1 -right-1 min-w-[22px] h-[20px] px-1 rounded-full bg-[#0E4D34] border-2 border-[#FFF5F6] text-[#F6D87E] text-[10px] font-extrabold flex items-center justify-center shadow-xs">
                            {memberCount}
                          </span>
                        </div>
                        <span
                          className={`mt-1.5 text-[11px] font-extrabold truncate w-full text-center ${
                            isHighlighted ? 'text-[#B82D65]' : 'text-[#0E4D34]'
                          }`}
                          title={`${group.name} (${memberCount})`}
                        >
                          {group.name} ({memberCount})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Now Horizontal Strip */}
              <div>
                <div className="flex items-center justify-between px-1 mb-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E4D34]/75">
                    กำลังใช้งานอยู่ (Active Now)
                  </span>
                  <span className="text-[11px] font-semibold text-[#B82D65]">
                    แตะโน้ตของคุณเพื่อแก้ไข
                  </span>
                </div>

                {editingMyNote && (
                  <div className="mb-2.5 p-2.5 rounded-2xl bg-[#FFFBE6] border border-[#D4AF37] flex items-center gap-2">
                    <input
                      type="text"
                      value={myNoteDraft}
                      onChange={(e) => setMyNoteDraft(e.target.value.slice(0, 36))}
                      placeholder="เขียนโน้ตสั้นๆ ของคุณ..."
                      className="flex-1 bg-white px-2.5 py-1.5 rounded-xl text-xs text-[#0E4D34] border border-[#D4AF37]/50 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setMyActiveNote(myNoteDraft.trim() || 'กำลังชิลบน PopSocial ✨');
                        setEditingMyNote(false);
                        flashToast('อัปเดตโน้ตสถานะของคุณแล้ว');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-xs font-bold cursor-pointer"
                    >
                      บันทึก
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingMyNote(false)}
                      className="px-2 py-1.5 text-xs font-semibold text-[#5E746A] cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-3 overflow-x-auto pb-2 pt-7 px-1 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => {
                      setMyNoteDraft(myActiveNote);
                      setEditingMyNote(true);
                    }}
                    className="relative flex flex-col items-center w-[72px] shrink-0 group cursor-pointer"
                  >
                    <div className="absolute -top-7 left-1/2 -translate-x-1/2 max-w-[92px] px-2 py-1 rounded-2xl bg-white border border-[#D4AF37]/70 shadow-sm text-[10px] font-bold text-[#0E4D34] truncate">
                      {myActiveNote}
                    </div>
                    <div className="relative w-14 h-14 rounded-full bg-gradient-to-br from-[#0E4D34] to-[#1A6B4A] border-2 border-[#D4AF37] flex items-center justify-center text-[#F6D87E] font-extrabold text-sm shadow-sm">
                      คุณ
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#FF85CE] text-white border-2 border-[#FFF5F6] flex items-center justify-center">
                        <Plus className="w-3 h-3 stroke-[3]" />
                      </span>
                    </div>
                    <span className="mt-1.5 text-[11px] font-bold text-[#0E4D34] truncate w-full text-center">
                      โน้ตของคุณ
                    </span>
                  </button>

                  {onlineContacts.map((contact) => (
                    <button
                      key={contact.id}
                      type="button"
                      onClick={() =>
                        pendingSharedPost
                          ? handleSendSharedPostToContact(contact.id)
                          : openChatRoom(contact.id)
                      }
                      className="relative flex flex-col items-center w-[72px] shrink-0 cursor-pointer"
                    >
                      {contact.activeNote && (
                        <div className="absolute -top-7 left-1/2 -translate-x-1/2 max-w-[92px] px-2 py-1 rounded-2xl bg-white border border-[#F5C6D9] shadow-sm text-[10px] font-semibold text-[#0E4D34] truncate">
                          {contact.activeNote}
                        </div>
                      )}
                      <div
                        className={`relative w-14 h-14 rounded-full bg-gradient-to-br ${contact.avatarColor} border-2 border-[#D4AF37]/80 flex items-center justify-center text-white font-extrabold text-sm shadow-sm`}
                      >
                        {renderContactAvatar(contact, 56)}
                        <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-[#10B981] border-2 border-[#FFF5F6]" />
                      </div>
                      <span className="mt-1.5 text-[11px] font-bold text-[#0E4D34] truncate w-full text-center">
                        {contact.name.split(' ')[0]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Chat List with Three-Dot Safety Menu */}
              <div className="space-y-1.5">
                <div className="px-1 flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E4D34]/75">
                    แชทและกลุ่ม ({filteredContacts.length})
                  </span>
                </div>

                {filteredContacts.length === 0 ? (
                  <div className="py-10 text-center bg-white/75 rounded-2xl border border-[#F3D5E0]">
                    <p className="text-sm font-bold text-[#0E4D34]">ไม่พบแชทที่ค้นหา</p>
                  </div>
                ) : (
                  filteredContacts.map((contact) => {
                    const msgs = allMessages[contact.id] || [];
                    const lastMsg = msgs[msgs.length - 1];
                    const roomNotesPending = (notesByChat[contact.id] || []).filter(
                      (n) => !n.done
                    ).length;
                    const isBlocked = blockedUsers.includes(contact.id);
                    const menuOpen = rowMenuContactId === contact.id;

                    return (
                      <div key={contact.id} className="relative">
                        <div
                          onClick={() =>
                            pendingSharedPost
                              ? handleSendSharedPostToContact(contact.id)
                              : openChatRoom(contact.id)
                          }
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              if (pendingSharedPost) {
                                handleSendSharedPostToContact(contact.id);
                              } else {
                                openChatRoom(contact.id);
                              }
                            }
                          }}
                          className={`w-full p-2.5 rounded-2xl border flex items-center gap-2.5 transition-all cursor-pointer shadow-2xs ${
                            isBlocked
                              ? 'bg-[#F7EFF2] border-[#E8C8D4] opacity-80'
                              : 'bg-white/90 hover:bg-white border-[#F5DCE5] hover:border-[#D4AF37]/75'
                          }`}
                        >
                          <div
                            className={`relative w-12 h-12 rounded-full bg-gradient-to-br ${contact.avatarColor} border-2 border-[#D4AF37]/70 flex items-center justify-center text-white font-extrabold text-sm shrink-0`}
                          >
                            {renderContactAvatar(contact, 48)}
                            {contact.online && !isBlocked && (
                              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#10B981] border-2 border-white" />
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="text-sm font-extrabold text-[#0E4D34] truncate flex items-center gap-1">
                                <span className="truncate">
                                  {contact.isGroup
                                    ? `${contact.name} (${contact.groupMembers?.length || 1})`
                                    : contact.name}
                                </span>
                                {contact.isAI && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-[#FFE4EC] text-[#B82D65] text-[9px] font-extrabold shrink-0">
                                    AI
                                  </span>
                                )}
                                {contact.isGroup && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-[#FFFBE6] border border-[#D4AF37] text-[#8F6510] text-[9px] font-extrabold shrink-0">
                                    กลุ่ม
                                  </span>
                                )}
                                {!contact.isGroup && !contact.isFriend && !isBlocked && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[9px] font-bold shrink-0">
                                    🔒 ไม่ใช่เพื่อน
                                  </span>
                                )}
                                {isBlocked && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-[#FFE4EC] text-[#D92D62] text-[9px] font-extrabold shrink-0">
                                    ⛔ บล็อกแล้ว
                                  </span>
                                )}
                              </p>
                              <span className="text-[10px] font-semibold text-[#6F8279] shrink-0">
                                {lastMsg?.timestamp || ''}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-1.5 mt-0.5">
                              <p
                                className={`text-xs truncate ${
                                  contact.unreadCount > 0 && !isBlocked
                                    ? 'font-bold text-[#0E4D34]'
                                    : 'text-[#62776E]'
                                }`}
                              >
                                {isBlocked
                                  ? '⛔ คุณบล็อกผู้ใช้นี้อยู่ แตะเพื่อจัดการ'
                                  : `${lastMsg?.sender === 'me' ? 'คุณ: ' : ''}${getMessagePreviewText(lastMsg)}`}
                              </p>

                              <div className="flex items-center gap-1 shrink-0">
                                {roomNotesPending > 0 && !isBlocked && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-[#FFFBE6] border border-[#D4AF37]/80 text-[10px] font-extrabold text-[#0E4D34]">
                                    📝 {roomNotesPending}
                                  </span>
                                )}
                                {pendingSharedPost ? (
                                  <span className="px-2.5 py-1 rounded-full bg-[#0E4D34] text-[#F6D87E] text-[11px] font-extrabold">
                                    ส่งเลย
                                  </span>
                                ) : (
                                  contact.unreadCount > 0 &&
                                  !isBlocked && (
                                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF85CE] text-white text-[11px] font-extrabold flex items-center justify-center">
                                      {contact.unreadCount}
                                    </span>
                                  )
                                )}

                                {/* Three-Dot Row Menu (Report / Block / Hide / Archive) */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRowMenuContactId(menuOpen ? null : contact.id);
                                  }}
                                  aria-label={`ตัวเลือกเพิ่มเติมสำหรับ ${contact.name}`}
                                  className="w-7 h-7 rounded-full hover:bg-[#FFF5F6] text-[#6B7F76] hover:text-[#0E4D34] flex items-center justify-center cursor-pointer"
                                >
                                  <MoreHorizontal className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Three-Dot Popover */}
                        {menuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-2 top-14 z-30 w-48 rounded-2xl bg-white border-2 border-[#D4AF37] shadow-xl p-1.5 space-y-1"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setRowMenuContactId(null);
                                setReportTarget({
                                  chatId: contact.id,
                                  targetName: contact.name,
                                  isGroup: contact.isGroup,
                                });
                              }}
                              className="w-full px-3 py-2 rounded-xl hover:bg-[#FFE4EC] text-left text-xs font-extrabold text-[#D92D62] flex items-center gap-2 cursor-pointer"
                            >
                              <Flag className="w-3.5 h-3.5" />
                              <span>🚨 รายงาน</span>
                            </button>
                            {!contact.isGroup && (
                              <button
                                type="button"
                                onClick={() =>
                                  isBlocked
                                    ? handleUnblockUser(contact.id)
                                    : handleBlockUser(contact.id)
                                }
                                className="w-full px-3 py-2 rounded-xl hover:bg-[#FFF5F6] text-left text-xs font-extrabold text-[#0E4D34] flex items-center gap-2 cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5 text-[#D92D62]" />
                                <span>{isBlocked ? '✅ เลิกบล็อก' : '⛔ บล็อกผู้ใช้นี้'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleHideChat(contact.id)}
                              className="w-full px-3 py-2 rounded-xl hover:bg-[#FFF5F6] text-left text-xs font-bold text-[#4C665B] flex items-center gap-2 cursor-pointer"
                            >
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>ซ่อนแชทนี้</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleArchiveContact(contact.id)}
                              className="w-full px-3 py-2 rounded-xl hover:bg-[#FFF5F6] text-left text-xs font-bold text-[#4C665B] flex items-center gap-2 cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              <span>จัดเก็บแชท</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </>
        )}

        {/* ================================================================= */}
        {/* VIEW 2: ACTIVE CHAT WINDOW                                        */}
        {/* ================================================================= */}
        {activeChatId && activeContact && (
          <>
            {/* Emerald Chat Header with Friends-Only Call Shield & Safety Shield */}
            <div className="shrink-0 bg-[#0E4D34] text-white px-2 py-2.5 border-b-2 border-[#D4AF37]/80 flex items-center justify-between gap-1">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveChatId(null);
                    setDetailsOpen(false);
                    setSafetyMenuOpen(false);
                    setNotesOpen(false);
                    setActiveTray('none');
                  }}
                  aria-label="กลับไปหน้ารายการแชท"
                  className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-[#F6D87E] cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={onMinimize}
                  aria-label="ย่อเป็นแชทลอย"
                  title="ย่อเป็นแชทลอย"
                  className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-white/85 cursor-pointer shrink-0"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>

                <div
                  className={`relative w-9 h-9 rounded-full bg-gradient-to-br ${activeContact.avatarColor} border border-[#D4AF37] flex items-center justify-center text-white font-extrabold text-xs shrink-0`}
                >
                  {renderContactAvatar(activeContact, 36)}
                  {activeContact.online && !isActiveBlocked && (
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#10B981] border border-[#0E4D34]" />
                  )}
                </div>

                <div className="min-w-0 pl-0.5">
                  <h3 className="text-xs sm:text-sm font-extrabold text-white truncate leading-tight">
                    {activeContact.isGroup
                      ? `${activeContact.name} (${activeContact.groupMembers?.length || 1})`
                      : activeContact.name}
                  </h3>
                  <p className="text-[10px] font-semibold text-[#F6D87E] leading-tight truncate">
                    {isActiveBlocked
                      ? '⛔ บล็อกแล้ว'
                      : activeContact.isGroup
                        ? `กลุ่มเพื่อน · ใช้โน้ตร่วมกันได้`
                        : !activeContact.isFriend
                          ? '🔒 ยังไม่ได้เป็นเพื่อน'
                          : activeContact.online
                            ? 'กำลังใช้งานอยู่'
                            : 'ใช้งานล่าสุดเมื่อสักครู่'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                {/* Per-Room / Group Shared Notes Button */}
                <button
                  type="button"
                  onClick={() => {
                    setNotesOpen((prev) => !prev);
                    setDetailsOpen(false);
                    setSafetyMenuOpen(false);
                  }}
                  className={`relative h-8 px-2 rounded-full border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer ${
                    notesOpen
                      ? 'bg-[#FFFBE6] text-[#0E4D34] border-[#D4AF37]'
                      : 'bg-white/12 hover:bg-white/20 text-[#F6D87E] border-[#D4AF37]/60'
                  }`}
                  title="โน้ตกันลืม"
                >
                  <span>📝</span>
                  {unfinishedNotesCount > 0 && (
                    <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF85CE] text-white text-[9px] font-extrabold flex items-center justify-center">
                      {unfinishedNotesCount}
                    </span>
                  )}
                </button>

                {/* Voice Call Button with Friends-Only Lock Shield */}
                <button
                  type="button"
                  onClick={() => handleAttemptCall('voice')}
                  aria-label="โทรด้วยเสียง"
                  title={
                    isCallAllowedForActive
                      ? 'โทรด้วยเสียง'
                      : 'ล็อกการโทร — อนุญาตเฉพาะเพื่อนเท่านั้น'
                  }
                  className={`relative w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    isCallAllowedForActive
                      ? 'hover:bg-white/15 text-[#F6D87E]'
                      : 'bg-white/5 text-white/35'
                  }`}
                >
                  <Phone className="w-4 h-4" />
                  {!isCallAllowedForActive && (
                    <Lock className="w-2.5 h-2.5 text-[#FF85CE] absolute bottom-1 right-1" />
                  )}
                </button>

                {/* Video Call Button with Friends-Only Lock Shield */}
                <button
                  type="button"
                  onClick={() => handleAttemptCall('video')}
                  aria-label="วิดีโอคอล"
                  title={
                    isCallAllowedForActive
                      ? 'วิดีโอคอล'
                      : 'ล็อกวิดีโอคอล — อนุญาตเฉพาะเพื่อนเท่านั้น'
                  }
                  className={`relative w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    isCallAllowedForActive
                      ? 'hover:bg-white/15 text-[#F6D87E]'
                      : 'bg-white/5 text-white/35'
                  }`}
                >
                  <Video className="w-4 h-4" />
                  {!isCallAllowedForActive && (
                    <Lock className="w-2.5 h-2.5 text-[#FF85CE] absolute bottom-1 right-1" />
                  )}
                </button>

                {/* Safety Shield Button (Report / Block) */}
                <button
                  type="button"
                  onClick={() => {
                    setSafetyMenuOpen((prev) => !prev);
                    setDetailsOpen(false);
                    setNotesOpen(false);
                  }}
                  aria-label="ความปลอดภัย รายงาน และบล็อก"
                  title="ความปลอดภัย (รายงาน / บล็อก)"
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    safetyMenuOpen
                      ? 'bg-[#FF85CE] text-white'
                      : 'hover:bg-white/15 text-[#F6D87E]'
                  }`}
                >
                  <Shield className="w-4 h-4" />
                </button>

                {/* Details / Group Management Button */}
                <button
                  type="button"
                  onClick={() => {
                    setDetailsOpen((prev) => !prev);
                    setNotesOpen(false);
                    setSafetyMenuOpen(false);
                  }}
                  aria-label="รายละเอียดแชทหรือกลุ่ม"
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                    detailsOpen
                      ? 'bg-[#D4AF37] text-[#0E4D34]'
                      : 'hover:bg-white/15 text-[#F6D87E]'
                  }`}
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* PINK TIKKY BRAIN & UNIVERSAL HANDS-FREE STATUS BAR */}
            {activeContact.id === 'chat_ai_tikky' && (
              <div
                data-active-chat-id="chat_ai_tikky"
                className="shrink-0 bg-[#FFFBE6] border-b border-[#D4AF37]/50 px-3 py-1.5 space-y-1.5 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0E4D34] text-[#F6D87E] font-extrabold shrink-0">
                      Lv.{tikkyEvolution.level} · {tikkyEvolution.resonanceScore}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold truncate ${
                        tikkyIsOnline && tikkyPowerMode === 'normal' && tikkyLastSource === 'online'
                          ? 'bg-emerald-100 text-[#0E4D34] border border-emerald-300'
                          : 'bg-amber-100 text-[#8F6510] border border-amber-300'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          tikkyIsOnline && tikkyPowerMode === 'normal' && tikkyLastSource === 'online'
                            ? 'bg-emerald-500'
                            : 'bg-amber-500'
                        }`}
                      />
                      {tikkyIsOnline && tikkyPowerMode === 'normal' && tikkyLastSource === 'online'
                        ? 'Online'
                        : 'Offline Local'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleTikkyPowerMode}
                    title="สลับโหมดพลังงาน normal / solar_saver"
                    className={`shrink-0 px-2 py-0.5 rounded-md border font-extrabold transition-colors cursor-pointer ${
                      tikkyPowerMode === 'solar_saver'
                        ? 'bg-[#FFE4EC] text-[#B82D65] border-[#FF85CE]'
                        : 'bg-white text-[#0E4D34] border-[#D4AF37] hover:bg-[#FFF5F6]'
                    }`}
                  >
                    {tikkyPowerMode === 'solar_saver' ? '☀️ solar_saver' : '⚡ normal'}
                  </button>
                </div>

                {/* Universal Hands-Free Voice & Manual Hard Kill Switch Row */}
                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#D4AF37]/25">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold truncate text-[10px] ${
                        tikkyVoiceState.status === 'listening_command'
                          ? 'bg-[#FFE4EC] text-[#B82D65] border border-[#FF85CE]'
                          : tikkyVoiceState.status === 'standby'
                            ? 'bg-emerald-100 text-[#0E4D34] border border-emerald-300'
                            : tikkyVoiceState.status === 'speaking'
                              ? 'bg-amber-100 text-[#8F6510] border border-amber-300'
                              : 'bg-white text-[#6E8077] border border-[#E6D5B8]'
                      }`}
                    >
                      {tikkyVoiceState.status === 'listening_command'
                        ? tikkyVoiceState.liveTranscript
                          ? `🎙️ "${tikkyVoiceState.liveTranscript}"`
                          : '🎧 กำลังฟังเสียงของคุณ…'
                        : tikkyVoiceState.status === 'standby'
                          ? '🎙️ Standby · เรียก "Tikky"'
                          : tikkyVoiceState.status === 'speaking'
                            ? '🔊 Pink Tikky กำลังพูด…'
                            : tikkyVoiceState.status === 'processing'
                              ? '✨ กำลังประมวลผล…'
                              : tikkyVoiceState.status === 'unsupported'
                                ? '⚠️ ไม่รองรับไมค์เสียง'
                                : '🔇 ปิดไมค์แฮนด์ฟรี'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handleStartTikkyHandsFree}
                      disabled={!tikkyVoiceState.supported || !tikkyVoiceState.manualMuted}
                      title='เปิดไมค์รับเสียงฟรีทุกภาษาและคุยกับ Pink Tikky'
                      className="px-2 py-0.5 rounded-md bg-[#0E4D34] hover:bg-[#146445] disabled:opacity-45 text-[#F6D87E] border border-[#D4AF37] text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:cursor-default"
                    >
                      <Mic className="w-3 h-3" />
                      <span>เปิดแฮนด์ฟรี</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleHardMuteTikkyVoice}
                      disabled={tikkyVoiceState.manualMuted && !tikkyVoiceState.isSpeaking}
                      title="ปุ่มปิดไมค์และหยุดเสียงทันที (Hard Kill Switch)"
                      className="px-2 py-0.5 rounded-md bg-[#FFE4EC] hover:bg-[#FFD4E2] disabled:opacity-45 text-[#B82D65] border border-[#FF85CE] text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:cursor-default"
                    >
                      <MicOff className="w-3 h-3" />
                      <span>ปิดไมค์</span>
                    </button>
                  </div>
                </div>

                {/* Inline Voice GPS Co-Pilot Navigation Card (Google Maps Deep Link) */}
                {tikkyGpsRoute && (
                  <div className="pt-1.5 border-t border-[#D4AF37]/25 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold text-[#0E4D34] truncate">
                        🧭 GPS นำทาง: {tikkyGpsRoute.destination}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <a
                        href={tikkyGpsRoute.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-0.5 rounded-md bg-[#0E4D34] hover:bg-[#146445] text-[#F6D87E] border border-[#D4AF37] text-[10px] font-extrabold"
                      >
                        เปิดแผนที่ GPS
                      </a>
                      <button
                        type="button"
                        onClick={() => setTikkyGpsRoute(null)}
                        aria-label="ปิดการ์ดนำทาง"
                        className="w-5 h-5 rounded-md hover:bg-black/5 text-[#6E8077] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ACTIVE GROUP QUICK-SWITCH BAR (1-Tap Switch Across Unlimited Groups) */}
            {activeContact.isGroup && visibleGroupChats.length > 0 && (
              <div className="shrink-0 bg-white/95 border-b border-[#F2D2DF] px-2.5 py-2">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setCreateGroupOpen(true)}
                    title="สร้างกลุ่มแชทใหม่"
                    className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-full border-2 border-dashed border-[#D4AF37] bg-[#FFFBE6] hover:bg-[#FFE4EC] text-[#0E4D34] text-[11px] font-extrabold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#B68816] stroke-[2.8]" />
                    <span>สร้างกลุ่ม</span>
                  </button>

                  {visibleGroupChats.map((group) => {
                    const isCurrent = group.id === activeContact.id;
                    const memberCount = group.groupMembers?.length || 1;
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => openChatRoom(group.id)}
                        className={`shrink-0 flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full transition-all cursor-pointer ${
                          isCurrent
                            ? 'bg-gradient-to-r from-[#FFFBE6] to-[#FFE4EC] border-2 border-[#D4AF37] ring-2 ring-[#FF85CE]/80 text-[#0E4D34] shadow-xs'
                            : 'bg-[#FFF5F6] hover:bg-[#FFE4EC]/70 border border-[#F0D3DF] text-[#4C665B]'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-full bg-gradient-to-br ${group.avatarColor} border border-[#D4AF37] overflow-hidden flex items-center justify-center text-[10px] text-white font-extrabold shrink-0`}
                        >
                          {renderContactAvatar(group, 24)}
                        </div>
                        <span className="text-[11px] font-extrabold max-w-[110px] truncate">
                          {group.name}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${
                            isCurrent
                              ? 'bg-[#0E4D34] text-[#F6D87E]'
                              : 'bg-white text-[#8F6510] border border-[#D4AF37]/50'
                          }`}
                        >
                          {memberCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* NON-FRIEND STRANGER ACTION BAR */}
            {!activeContact.isGroup && !activeContact.isFriend && !isActiveBlocked && (
              <div className="shrink-0 bg-[#FFFBE6] border-b-2 border-[#D4AF37] px-3 py-2.5 space-y-2">
                <p className="text-[11px] font-bold text-[#0E4D34] leading-snug">
                  🔒 คุณยังไม่ได้เป็นเพื่อนกับ <strong>{activeContact.name}</strong> —
                  ระบบล็อกการโทรเสียง/วิดีโอคอลเพื่อความปลอดภัย
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleConfirmFriendship(activeContact.id)}
                    className="py-1.5 px-2 rounded-xl bg-[#0E4D34] hover:bg-[#0B3B28] text-[#F6D87E] text-[11px] font-extrabold cursor-pointer"
                  >
                    ✅ รับเป็นเพื่อน
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBlockUser(activeContact.id)}
                    className="py-1.5 px-2 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD4E2] border border-[#FF85CE] text-[#D92D62] text-[11px] font-extrabold cursor-pointer"
                  >
                    ⛔ บล็อก
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setReportTarget({
                        chatId: activeContact.id,
                        targetName: activeContact.name,
                      })
                    }
                    className="py-1.5 px-2 rounded-xl bg-white border border-[#D4AF37] text-[#0E4D34] text-[11px] font-extrabold cursor-pointer"
                  >
                    🚨 รายงาน
                  </button>
                </div>
              </div>
            )}

            {/* SAFETY SHIELD QUICK PANEL */}
            {safetyMenuOpen && (
              <div className="shrink-0 bg-white border-b-2 border-[#FF85CE] px-3.5 py-3 space-y-2 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#0E4D34] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#0E4D34]" />
                    <span>ศูนย์ความปลอดภัย White-Zone</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSafetyMenuOpen(false)}
                    className="text-xs font-bold text-[#6E8077] cursor-pointer"
                  >
                    ปิด
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSafetyMenuOpen(false);
                      setReportTarget({
                        chatId: activeContact.id,
                        targetName: activeContact.name,
                        isGroup: activeContact.isGroup,
                      });
                    }}
                    className="py-2 px-3 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD4E2] border border-[#FF85CE] text-[#D92D62] text-xs font-extrabold cursor-pointer"
                  >
                    🚨 รายงานผู้ใช้นี้
                  </button>
                  {!activeContact.isGroup && (
                    <button
                      type="button"
                      onClick={() =>
                        isActiveBlocked
                          ? handleUnblockUser(activeContact.id)
                          : handleBlockUser(activeContact.id)
                      }
                      className="py-2 px-3 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-xs font-extrabold cursor-pointer"
                    >
                      {isActiveBlocked ? '✅ เลิกบล็อก' : '⛔ บล็อกผู้ใช้นี้'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* PER-ROOM / SHARED GROUP MEMO NOTES PANEL */}
            {notesOpen && (
              <div className="shrink-0 bg-[#FFFBE6] border-b-2 border-[#D4AF37] px-3.5 py-3 max-h-[52%] flex flex-col gap-2.5 shadow-inner overflow-hidden">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <StickyNote className="w-4 h-4 text-[#B68816]" />
                    <h4 className="text-xs font-extrabold text-[#0E4D34]">
                      {activeContact.isGroup
                        ? `โน้ตกันลืมร่วมกันทั้งกลุ่ม ${activeContact.name} (${unfinishedNotesCount} ค้าง)`
                        : `โน้ตกันลืมห้อง ${activeContact.name.split(' ')[0]} (${unfinishedNotesCount} ค้าง)`}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotesOpen(false)}
                    className="text-xs font-bold text-[#0E4D34]/70 hover:text-[#0E4D34] cursor-pointer"
                  >
                    ซ่อนโน้ต
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {(['todo', 'money', 'appointment', 'important'] as NoteCategory[]).map(
                    (cat) => {
                      const meta = NOTE_CATEGORY_META[cat];
                      const selected = noteCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setNoteCategory(cat)}
                          className={`py-1.5 px-1 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                            selected
                              ? 'bg-[#0E4D34] text-[#F6D87E] border-[#0E4D34] shadow-xs'
                              : 'bg-white text-[#0E4D34] border-[#D4AF37]/60 hover:bg-[#FFF5F6]'
                          }`}
                        >
                          <span>{meta.icon}</span>
                          <span className="truncate">{meta.label}</span>
                        </button>
                      );
                    }
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddNote();
                    }}
                    placeholder="พิมพ์เรื่องกันลืม (ช่วยกันติ๊กได้ทุกคน)..."
                    className="flex-1 bg-white px-3 py-2 rounded-xl border border-[#D4AF37]/75 text-xs text-[#0E4D34] placeholder:text-[#7E8D85] focus:outline-none focus:border-[#0E4D34]"
                  />
                  <button
                    type="button"
                    onClick={handleAddNote}
                    className="px-3 py-2 rounded-xl bg-[#0E4D34] hover:bg-[#0B3D29] text-[#F6D87E] text-xs font-extrabold whitespace-nowrap cursor-pointer"
                  >
                    + เพิ่มโน้ต
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                  {activeNotes.length === 0 ? (
                    <p className="text-center text-xs text-[#7A6B41] py-3">
                      ยังไม่มีโน้ตในห้องแชทนี้ เพิ่มโน้ตกันลืมด้านบนได้เลย!
                    </p>
                  ) : (
                    activeNotes.map((note) => {
                      const meta = NOTE_CATEGORY_META[note.category];
                      const isConfirming = confirmDeleteNoteId === note.id;
                      return (
                        <div
                          key={note.id}
                          className="p-2.5 rounded-xl bg-white border border-[#D4AF37]/55 flex items-start gap-2 shadow-2xs"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleNoteDone(note.id)}
                            aria-label={note.done ? 'ยกเลิกทำเสร็จ' : 'ทำเครื่องหมายเสร็จแล้ว'}
                            className={`mt-0.5 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 cursor-pointer ${
                              note.done
                                ? 'bg-[#0E4D34] border-[#0E4D34] text-[#F6D87E]'
                                : 'border-[#D4AF37] bg-[#FFFBE6]'
                            }`}
                          >
                            {note.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </button>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${meta.badgeBg}`}
                              >
                                {meta.icon} {meta.label}
                              </span>
                              <span className="text-[10px] text-[#7D8C85]">
                                {note.authorName} · {note.createdAt}
                              </span>
                            </div>
                            <p
                              className={`text-xs font-semibold leading-snug break-words ${
                                note.done
                                  ? 'line-through text-[#8D9A93]'
                                  : 'text-[#0E4D34]'
                              }`}
                            >
                              {note.text}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {isConfirming ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteNoteConfirmed(note.id)}
                                  className="px-2 py-1 rounded-lg bg-[#D92D62] text-white text-[10px] font-extrabold cursor-pointer"
                                >
                                  ยืนยันลบ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteNoteId(null)}
                                  className="px-2 py-1 rounded-lg bg-[#EEF2F0] text-[#0E4D34] text-[10px] font-bold cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                              </>
                            ) : (
                              <>
                                {note.done && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleNoteDone(note.id)}
                                    className="px-2 py-1 rounded-lg bg-[#FFF5F6] border border-[#F5C6D9] text-[#B82D65] text-[10px] font-bold cursor-pointer"
                                  >
                                    ยกเลิก
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteNoteId(note.id)}
                                  aria-label="ลบโน้ต"
                                  className="w-7 h-7 rounded-lg hover:bg-[#FFE4EC] text-[#B82D65] flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* CHAT / GROUP DETAILS PANEL (Members, Rename, Invite Friends, Leave Group) */}
            {detailsOpen && (
              <div className="shrink-0 bg-white border-b-2 border-[#D4AF37]/70 px-4 py-3 space-y-3 shadow-xs max-h-[55%] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#0E4D34]">
                    {activeContact.isGroup
                      ? `รายละเอียดกลุ่ม (${activeContact.groupMembers?.length || 1} สมาชิก)`
                      : `รายละเอียดห้องแชท · ${activeContact.role}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDetailsOpen(false)}
                    className="text-xs font-bold text-[#6E8077] cursor-pointer"
                  >
                    ปิด
                  </button>
                </div>

                {/* Search within chat */}
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FFF5F6] border border-[#D4AF37]/50">
                  <Search className="w-3.5 h-3.5 text-[#0E4D34]/65" />
                  <input
                    type="search"
                    value={chatSearchQuery}
                    onChange={(e) => setChatSearchQuery(e.target.value)}
                    placeholder="ค้นหาข้อความในห้องนี้..."
                    className="flex-1 bg-transparent text-xs text-[#0E4D34] focus:outline-none"
                  />
                </div>

                {/* Group Management Section */}
                {activeContact.isGroup && (
                  <div className="space-y-2.5 pt-1 border-t border-[#F4DAE4]">
                    {/* Rename group */}
                    {editingGroupName ? (
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={groupNameDraft}
                          onChange={(e) => setGroupNameDraft(e.target.value)}
                          className="flex-1 h-8 px-2.5 rounded-lg bg-[#FFF5F6] border border-[#D4AF37] text-xs text-[#0E4D34] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleRenameActiveGroup}
                          className="px-3 rounded-lg bg-[#0E4D34] text-[#F6D87E] text-xs font-bold cursor-pointer"
                        >
                          บันทึก
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setGroupNameDraft(activeContact.name);
                          setEditingGroupName(true);
                        }}
                        className="text-xs font-extrabold text-[#B68816] hover:underline cursor-pointer"
                      >
                        ✏️ เปลี่ยนชื่อกลุ่ม
                      </button>
                    )}

                    {/* Current Members */}
                    <div>
                      <p className="text-[11px] font-extrabold text-[#0E4D34] mb-1">
                        สมาชิกในกลุ่ม ({activeContact.groupMembers?.length || 1} คน):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(activeContact.groupMembers || []).map((member) => (
                          <span
                            key={member}
                            className="px-2.5 py-1 rounded-full bg-[#FFF5F6] border border-[#F0D3DF] text-[11px] font-bold text-[#0E4D34]"
                          >
                            {member}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Group Action Buttons: + Add Members & Copy Invite Link */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAddingGroupMembers((prev) => !prev);
                          setSelectedInviteIds([]);
                        }}
                        className="py-2 px-2.5 rounded-xl bg-[#0E4D34] hover:bg-[#0B3B28] border border-[#D4AF37] text-[#F6D87E] text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">+ เพิ่มสมาชิกเข้ากลุ่ม</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyGroupInviteLink(activeContact)}
                        className="py-2 px-2.5 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD4E2] border border-[#FF85CE] text-[#0E4D34] text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5 text-[#B82D65] shrink-0" />
                        <span className="truncate">🔗 คัดลอกลิงก์เชิญ</span>
                      </button>
                    </div>

                    {/* Multi-Select Add Confirmed Friends Checklist */}
                    {addingGroupMembers &&
                      (() => {
                        const invitable = confirmedFriendsForGroup.filter(
                          (f) => !(activeContact.groupMembers || []).includes(f.name)
                        );
                        const allInvitableSelected =
                          invitable.length > 0 &&
                          selectedInviteIds.length === invitable.length;

                        return (
                          <div className="p-2.5 rounded-2xl bg-[#FFF5F6] border border-[#D4AF37]/75 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[11px] font-extrabold text-[#0E4D34]">
                                เลือกเพื่อนเพิ่มเข้ากลุ่ม ({selectedInviteIds.length} /{' '}
                                {invitable.length} คน)
                              </p>
                              {invitable.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedInviteIds(
                                      allInvitableSelected
                                        ? []
                                        : invitable.map((f) => f.id)
                                    )
                                  }
                                  className="text-[10px] font-extrabold text-[#B82D65] hover:underline cursor-pointer"
                                >
                                  {allInvitableSelected
                                    ? 'ยกเลิกทั้งหมด'
                                    : `เลือกทั้งหมด (${invitable.length})`}
                                </button>
                              )}
                            </div>

                            {invitable.length === 0 ? (
                              <p className="text-[11px] font-bold text-[#5C7369] py-2 text-center">
                                เพื่อนทุกคนอยู่ในกลุ่มนี้ครบแล้วค่ะ 🎉
                              </p>
                            ) : (
                              <>
                                <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
                                  {invitable.map((f) => {
                                    const checked = selectedInviteIds.includes(f.id);
                                    return (
                                      <button
                                        key={f.id}
                                        type="button"
                                        onClick={() =>
                                          setSelectedInviteIds((prev) =>
                                            prev.includes(f.id)
                                              ? prev.filter((id) => id !== f.id)
                                              : [...prev, f.id]
                                          )
                                        }
                                        className={`w-full px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 text-left cursor-pointer ${
                                          checked
                                            ? 'bg-[#FFE4EC] border-[#FF85CE]'
                                            : 'bg-white border-[#F2D5E0]'
                                        }`}
                                      >
                                        <span className="text-xs font-bold text-[#0E4D34] truncate">
                                          {f.name}
                                        </span>
                                        <span
                                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                            checked
                                              ? 'bg-[#0E4D34] border-[#0E4D34] text-[#F6D87E]'
                                              : 'border-[#D4AF37] bg-[#FFF5F6]'
                                          }`}
                                        >
                                          {checked && (
                                            <Check className="w-3 h-3 stroke-[3]" />
                                          )}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                                <button
                                  type="button"
                                  disabled={selectedInviteIds.length === 0}
                                  onClick={handleAddSelectedMembersToGroup}
                                  className="w-full py-2 rounded-xl bg-[#0E4D34] disabled:opacity-45 text-[#F6D87E] border border-[#D4AF37] text-xs font-extrabold cursor-pointer"
                                >
                                  ยืนยันเพิ่มสมาชิก ({selectedInviteIds.length} คน)
                                </button>
                              </>
                            )}
                          </div>
                        );
                      })()}

                    {/* Leave Group with inline confirmation */}
                    {confirmLeaveGroup ? (
                      <div className="p-2.5 rounded-xl bg-[#FFE4EC] border border-[#FF85CE] flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#B82D65]">
                          ยืนยันออกจากกลุ่มนี้?
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={handleLeaveGroupConfirmed}
                            className="px-3 py-1 rounded-lg bg-[#E11D48] text-white text-xs font-extrabold cursor-pointer"
                          >
                            ออกจากกลุ่ม
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmLeaveGroup(false)}
                            className="px-2.5 py-1 rounded-lg bg-white text-[#0E4D34] text-xs font-bold cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmLeaveGroup(true)}
                        className="w-full py-2 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD4E2] text-[#D92D62] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>ออกจากกลุ่ม</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleArchiveContact(activeContact.id)}
                    className="flex-1 py-2 px-3 rounded-xl bg-[#FFF5F6] hover:bg-[#FFE4EC] border border-[#D4AF37]/50 text-xs font-bold text-[#0E4D34] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>{activeContact.archived ? 'นำออกจากจัดเก็บ' : 'จัดเก็บแชทนี้'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailsOpen(false);
                      setNotesOpen(true);
                    }}
                    className="flex-1 py-2 px-3 rounded-xl bg-[#FFFBE6] border border-[#D4AF37] text-xs font-bold text-[#0E4D34] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>เปิดโน้ต ({activeNotes.length})</span>
                  </button>
                </div>
              </div>
            )}

            {/* MESSAGES LIST AREA */}
            <div
              className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3 bg-[#FFF5F6]"
              onScroll={() => {
                if (activeContact.id === 'chat_ai_tikky') {
                  tikkyBrainRef.current?.bioSense.recordScrollBehavior();
                }
              }}
              onClick={() => {
                if (reactionTargetId) setReactionTargetId(null);
              }}
            >
              {displayedMessages.map((msg) => {
                const isMe = msg.sender === 'me';
                const showReactionBar = reactionTargetId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                  >
                    {/* Long-Press Floating Bar: 6 Reactions + 🚨 Report Message */}
                    {showReactionBar && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mb-1.5 px-2 py-1.5 rounded-2xl bg-white border-2 border-[#D4AF37] shadow-lg flex flex-wrap items-center gap-1 z-20"
                      >
                        {MESSAGE_REACTION_OPTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleSelectReaction(msg.id, emoji)}
                            className={`w-7 h-7 rounded-full text-base flex items-center justify-center hover:scale-125 transition-transform cursor-pointer ${
                              msg.reaction === emoji ? 'bg-[#FFE4EC]' : ''
                            }`}
                          >
                            {emoji}
                          </button>
                        ))}
                        <span className="w-px h-5 bg-[#EED2DC] mx-0.5" />
                        <button
                          type="button"
                          onClick={() => {
                            setReactionTargetId(null);
                            setReportTarget({
                              chatId: activeContact.id,
                              targetName: msg.senderName || activeContact.name,
                              isGroup: activeContact.isGroup,
                              messageId: msg.id,
                              messageExcerpt: getMessagePreviewText(msg),
                            });
                          }}
                          className="px-2 py-1 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD4E2] text-[#D92D62] text-[10px] font-extrabold cursor-pointer"
                        >
                          🚨 รายงานข้อความนี้
                        </button>
                      </div>
                    )}

                    {activeContact.isGroup && !isMe && msg.senderName && (
                      <span className="text-[10px] font-bold text-[#6E8077] px-1 mb-0.5">
                        {msg.senderName}
                      </span>
                    )}

                    <div
                      className={`group relative flex items-end gap-1.5 max-w-[85%] ${
                        isMe ? 'flex-row-reverse' : 'flex-row'
                      }`}
                      onPointerDown={() => startLongPress(msg.id)}
                      onPointerUp={cancelLongPress}
                      onPointerLeave={cancelLongPress}
                      onPointerMove={cancelLongPress}
                    >
                      {msg.kind === 'sticker' && msg.stickerPose && (
                        <div className="flex flex-col items-center select-none bg-transparent">
                          <div className="animate-heart-pop">
                            <PinkTikkySticker pose={msg.stickerPose} size={130} />
                          </div>
                          {msg.stickerLabel && (
                            <span className="mt-0.5 px-2.5 py-0.5 rounded-full bg-white/85 border border-[#F5C6D9] text-[11px] font-extrabold text-[#B82D65] shadow-2xs">
                              {msg.stickerLabel}
                            </span>
                          )}
                        </div>
                      )}

                      {msg.kind === 'emoji' && (
                        <div className="px-1 py-0.5 select-none bg-transparent">
                          <span className="inline-block text-[64px] leading-none animate-bounce-emoji">
                            {msg.emoji}
                          </span>
                        </div>
                      )}

                      {msg.kind === 'note_alert' && (
                        <div className="px-3.5 py-2.5 rounded-2xl bg-[#FFFBE6] border border-[#D4AF37] text-[#0E4D34] shadow-xs max-w-full">
                          <p className="text-xs font-bold leading-relaxed break-words">
                            {msg.text}
                          </p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNotesOpen(true);
                            }}
                            className="mt-1 text-[11px] font-extrabold text-[#B68816] hover:underline cursor-pointer"
                          >
                            เปิดดูโน้ตกันลืมห้องนี้ →
                          </button>
                        </div>
                      )}

                      {msg.kind === 'image' && msg.imageUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewImageUrl(msg.imageUrl || null);
                          }}
                          className="rounded-2xl overflow-hidden border-2 border-[#D4AF37]/75 shadow-sm cursor-pointer max-w-[230px]"
                        >
                          <img
                            src={msg.imageUrl}
                            alt="รูปภาพในแชท"
                            className="w-full max-h-[260px] object-cover block"
                          />
                        </button>
                      )}

                      {msg.kind === 'shared_post' && msg.sharedPost && (
                        <div className="w-[248px] rounded-2xl overflow-hidden bg-white border-2 border-[#D4AF37]/80 shadow-md">
                          <div className="px-3 py-2 bg-[#0E4D34] text-[#F6D87E] flex items-center justify-between text-[11px] font-extrabold">
                            <span>โพสต์จาก PopSocial Feed</span>
                            <span>✨</span>
                          </div>
                          {msg.sharedPost.imageUrl && (
                            <img
                              src={msg.sharedPost.imageUrl}
                              alt=""
                              className="w-full h-32 object-cover"
                            />
                          )}
                          <div className="p-3">
                            <p className="text-xs font-extrabold text-[#0E4D34]">
                              {msg.sharedPost.authorName}
                            </p>
                            <p className="text-xs text-[#4C665B] mt-1 line-clamp-3 leading-relaxed">
                              {msg.sharedPost.excerpt || 'คลิกดูโพสต์ต้นฉบับบนหน้าฟีด PopSocial'}
                            </p>
                          </div>
                        </div>
                      )}

                      {msg.kind === 'text' && (
                        <div
                          className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed break-words whitespace-pre-line shadow-xs ${
                            isMe
                              ? 'bg-[#0E4D34] text-white rounded-br-md border border-[#D4AF37]/40'
                              : 'bg-[#FFE4EC] text-[#0E4D34] rounded-bl-md border border-[#F5C6D9]'
                          }`}
                        >
                          {msg.text}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReactionTargetId(showReactionBar ? null : msg.id);
                        }}
                        aria-label="แสดงความรู้สึกหรือรายงานข้อความ"
                        className="w-6 h-6 rounded-full bg-white/80 border border-[#F3D2DF] text-[#7D8F87] hover:text-[#0E4D34] opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Smile className="w-3.5 h-3.5" />
                      </button>

                      {msg.reaction && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectReaction(msg.id, msg.reaction!);
                          }}
                          className={`absolute -bottom-2.5 ${
                            isMe ? 'left-7' : 'right-7'
                          } px-1.5 py-0.5 rounded-full bg-white border border-[#D4AF37]/75 shadow-sm text-xs leading-none cursor-pointer`}
                        >
                          {msg.reaction}
                        </button>
                      )}
                    </div>

                    {activeContact.id === 'chat_ai_tikky' && !isMe && msg.kind === 'text' && (
                      <div className="mt-1.5 flex items-center gap-1.5 px-1">
                        <button
                          type="button"
                          disabled={Boolean(tikkyFeedbackByMsg[msg.id])}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTikkyFeedbackSuccess(msg.id, msg.text || '');
                          }}
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold transition-colors cursor-pointer disabled:cursor-default ${
                            tikkyFeedbackByMsg[msg.id] === 'success'
                              ? 'bg-[#0E4D34] text-[#F6D87E] border-[#D4AF37]'
                              : 'bg-white hover:bg-emerald-50 text-[#0E4D34] border-[#D4AF37]/60 disabled:opacity-50'
                          }`}
                        >
                          👍 ดีมาก / รู้สึกดี
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(tikkyFeedbackByMsg[msg.id])}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTikkyFeedbackCorrection(msg.id);
                          }}
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold transition-colors cursor-pointer disabled:cursor-default ${
                            tikkyFeedbackByMsg[msg.id] === 'correction'
                              ? 'bg-[#FFE4EC] text-[#B82D65] border-[#FF85CE]'
                              : 'bg-white hover:bg-[#FFF5F6] text-[#6E8077] border-[#F3D2DF] disabled:opacity-50'
                          }`}
                        >
                          🛠️ ปรับปรุง
                        </button>
                      </div>
                    )}

                    <span className="mt-1 px-1 text-[10px] font-semibold text-[#84958D]">
                      {msg.timestamp}
                      {isMe && readReceipts ? ' · อ่านแล้ว' : ''}
                    </span>
                  </div>
                );
              })}
              {activeContact.id === 'chat_ai_tikky' && tikkyThinking && (
                <div className="flex items-start">
                  <div className="px-3 py-2 rounded-2xl rounded-bl-md bg-[#FFE4EC] border border-[#F5C6D9] text-xs font-bold text-[#0E4D34]">
                    Pink Tikky กำลังคิดคำตอบให้อยู่นะคะ…
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* STICKER & EMOJI TRAYS (only when not blocked) */}
            {!isActiveBlocked && activeTray === 'sticker' && (
              <div className="shrink-0 bg-white border-t-2 border-[#D4AF37]/75 px-3 py-3 max-h-[250px] overflow-y-auto">
                <div className="flex items-center justify-between mb-2 px-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm">🐯</span>
                    <span className="text-xs font-extrabold text-[#0E4D34]">
                      สติกเกอร์น้องพิงค์ ทิกกี้ (12 ท่าสุดน่ารัก)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTray('none')}
                    className="text-xs font-bold text-[#B82D65] cursor-pointer"
                  >
                    ปิด
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {PINK_TIKKY_STICKERS.map((st) => (
                    <button
                      key={st.pose}
                      type="button"
                      onClick={() => handleSendSticker(st.pose, st.label)}
                      className="p-1.5 rounded-2xl bg-[#FFF5F6] hover:bg-[#FFE4EC] border border-[#F5D2E0] hover:border-[#D4AF37] flex flex-col items-center transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <PinkTikkySticker pose={st.pose} size={62} />
                      <span className="mt-0.5 text-[10px] font-extrabold text-[#0E4D34]">
                        {st.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!isActiveBlocked && activeTray === 'emoji' && (
              <div className="shrink-0 bg-white border-t-2 border-[#D4AF37]/75 px-3 py-3">
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="text-xs font-extrabold text-[#0E4D34]">
                    😊 อีโมจิดุ๊กดิ๊ก (แตะเพื่อส่งไซซ์ใหญ่ 64px)
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTray('none')}
                    className="text-xs font-bold text-[#B82D65] cursor-pointer"
                  >
                    ปิด
                  </button>
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {ANIMATED_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleSendAnimatedEmoji(emoji)}
                      className="h-12 rounded-2xl bg-[#FFF5F6] hover:bg-[#FFE4EC] border border-[#F5D2E0] text-2xl flex items-center justify-center hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* BOTTOM COMPOSER OR BLOCKED SAFETY BAR + UNBLOCK REQUEST */}
            {isActiveBlocked ? (
              <div className="shrink-0 bg-[#FFF0F4] border-t-2 border-[#FF85CE] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-[#B82D65]">
                    ⛔ คุณได้บล็อก {activeContact.name} แล้ว
                  </p>
                  <button
                    type="button"
                    onClick={() => handleUnblockUser(activeContact.id)}
                    className="px-3 py-1 rounded-full bg-[#0E4D34] text-[#F6D87E] text-xs font-extrabold cursor-pointer"
                  >
                    เลิกบล็อก
                  </button>
                </div>

                {/* Toggle to experience / submit Blocked User's 1-time Unblock Request (Zero Read-Receipt) */}
                <button
                  type="button"
                  onClick={() => setShowBlockedPerspective((v) => !v)}
                  className="text-[11px] font-bold text-[#0E4D34] hover:underline cursor-pointer"
                >
                  {showBlockedPerspective
                    ? 'ซ่อนมุมมองผู้ถูกบล็อก'
                    : '✉️ ทดสอบฝั่งผู้ถูกบล็อก: ส่งคำขอรอปลดบล็อก (สูงสุด 1 ครั้ง)'}
                </button>

                {showBlockedPerspective && (
                  <div className="p-3 rounded-2xl bg-white border border-[#D4AF37] space-y-2">
                    {isActivePermanentBlocked ? (
                      <p className="text-xs font-bold text-[#B82D65]">
                        ⛔ บัญชีนี้ถูกปิดกั้นถาวร ไม่สามารถส่งคำขอปลดบล็อกได้อีก
                      </p>
                    ) : activeExistingUnblockReq ? (
                      <div className="space-y-1">
                        <p className="text-xs font-extrabold text-[#0E4D34]">
                          ⏳ ส่งคำขอรอปลดบล็อกแล้ว (รอการพิจารณาจากผู้รับ)
                        </p>
                        <p className="text-[10px] text-[#6B7F76]">
                          ระบบซ่อนสถานะการอ่าน (Zero Read-Receipt) เพื่อความเป็นส่วนตัวของผู้รับ
                        </p>
                      </div>
                    ) : (
                      <>
                        <p className="text-[11px] font-extrabold text-[#0E4D34]">
                          ✉️ ส่งคำขอรอปลดบล็อก (ส่งได้สูงสุด 1 ครั้ง)
                        </p>
                        <textarea
                          rows={2}
                          value={unblockDraft}
                          onChange={(e) => setUnblockDraft(e.target.value)}
                          placeholder="พิมพ์ข้อความชี้แจงหรือขอโทษอย่างสุภาพ..."
                          className="w-full p-2 rounded-xl bg-[#FFF5F6] border border-[#D4AF37]/60 text-xs text-[#0E4D34] focus:outline-none resize-none"
                        />
                        <button
                          type="button"
                          onClick={handleSendUnblockRequest}
                          className="w-full py-2 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-xs font-extrabold cursor-pointer"
                        >
                          ✉️ ส่งคำขอรอปลดบล็อก (ส่งได้สูงสุด 1 ครั้ง)
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="shrink-0 bg-white border-t border-[#F0D3DF] px-2.5 py-2.5 flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePickImage}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="แนบรูปภาพจากเครื่อง"
                  title="ส่งรูปภาพ"
                  className="w-9 h-9 rounded-full bg-[#FFF5F6] hover:bg-[#FFE4EC] text-[#0E4D34] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTray((prev) => (prev === 'sticker' ? 'none' : 'sticker'))
                  }
                  aria-label="สติกเกอร์พิงค์ ทิกกี้"
                  title="สติกเกอร์พิงค์ ทิกกี้"
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition-colors cursor-pointer ${
                    activeTray === 'sticker'
                      ? 'bg-[#FFE4EC] border-[#D4AF37]'
                      : 'bg-[#FFF5F6] hover:bg-[#FFE4EC] border-transparent'
                  }`}
                >
                  <span className="text-lg leading-none">🐯</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTray((prev) => (prev === 'emoji' ? 'none' : 'emoji'))
                  }
                  aria-label="อีโมจิดุ๊กดิ๊ก"
                  title="อีโมจิ"
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition-colors cursor-pointer ${
                    activeTray === 'emoji'
                      ? 'bg-[#FFE4EC] border-[#D4AF37] text-[#B82D65]'
                      : 'bg-[#FFF5F6] hover:bg-[#FFE4EC] border-transparent text-[#0E4D34]'
                  }`}
                >
                  <Smile className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendText();
                    }
                  }}
                  placeholder="Aa"
                  className="flex-1 min-w-0 h-10 px-3.5 rounded-full bg-[#FFF5F6] border border-[#D4AF37]/55 text-sm text-[#0E4D34] placeholder:text-[#7E8F87] focus:outline-none focus:border-[#0E4D34]"
                />
                {activeContact?.id === 'chat_ai_tikky' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!tikkyVoiceState.manualMuted) {
                        handleHardMuteTikkyVoice();
                      } else {
                        handleStartTikkyHandsFree();
                      }
                    }}
                    aria-label={tikkyVoiceState.manualMuted ? 'กดพูดด้วยเสียงกับ Pink Tikky' : 'หยุดรับเสียงไมโครโฟน'}
                    title={tikkyVoiceState.manualMuted ? 'พูดกับ Pink Tikky ด้วยไมโครโฟน' : 'ปิดไมโครโฟน'}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border shadow-sm active:scale-95 transition-all cursor-pointer ${
                      !tikkyVoiceState.manualMuted
                        ? 'bg-[#FFE4EC] border-[#FF85CE] text-[#B82D65] animate-pulse'
                        : 'bg-[#FFF5F6] hover:bg-[#FFE4EC] border-[#D4AF37]/70 text-[#0E4D34]'
                    }`}
                  >
                    {!tikkyVoiceState.manualMuted ? (
                      <MicOff className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSendText}
                  aria-label="ส่งข้อความ"
                  className="w-10 h-10 rounded-full bg-[#0E4D34] hover:bg-[#0B3B28] border border-[#D4AF37] text-[#F6D87E] flex items-center justify-center shrink-0 shadow-sm active:scale-95 transition-transform cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}

        {/* ================================================================= */}
        {/* MESSENGER SIDE DRAWER (Including 🔓 Unblock Requests & Safety)    */}
        {/* ================================================================= */}
        {drawerOpen && (
          <div
            className="absolute inset-0 z-40 bg-black/40 flex"
            onClick={() => {
              setDrawerOpen(false);
              setDrawerSection(null);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-[86%] max-w-[340px] h-full bg-[#FFF5F6] border-r-2 border-[#D4AF37] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="bg-[#0E4D34] text-white px-4 py-4 border-b-2 border-[#D4AF37]/80 flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#D4AF37] to-[#FF85CE] flex items-center justify-center font-extrabold text-[#0E4D34] shrink-0">
                    {currentUserName.slice(0, 2) || 'US'}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold truncate">{currentUserName}</p>
                    <p className="text-[11px] text-[#F6D87E] truncate">
                      PopSocial Messenger
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setDrawerSection(null);
                  }}
                  className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {drawerSection === null ? (
                  <>
                    {[
                      {
                        id: 'settings' as const,
                        label: 'การตั้งค่า & ความปลอดภัย',
                        sub: 'ล็อกการโทรเฉพาะเพื่อน · รายชื่อที่บล็อก',
                        icon: Settings,
                      },
                      {
                        id: 'unblock_requests' as const,
                        label: '🔓 คำขอรอปลดบล็อก',
                        sub: `${unblockRequests.length} คำขอ · ซ่อนสถานะการอ่าน`,
                        icon: Unlock,
                        badge: unblockRequests.length,
                      },
                      {
                        id: 'qr' as const,
                        label: 'คิวอาร์โค้ด (QR Code)',
                        sub: 'สแกนเพิ่มเพื่อนใน Messenger',
                        icon: QrCode,
                      },
                      {
                        id: 'community' as const,
                        label: 'คอมมูนิตี้',
                        sub: 'กลุ่มความสนใจ UniSociety',
                        icon: Users,
                      },
                      {
                        id: 'message_requests' as const,
                        label: 'คำขอส่งข้อความ',
                        sub: `${messageRequests.length} รายการรอตรวจสอบ`,
                        icon: MessageSquarePlus,
                        badge: messageRequests.length,
                      },
                      {
                        id: 'archived' as const,
                        label: 'จัดเก็บ (Archived)',
                        sub: `${archivedContacts.length} ห้องแชทที่จัดเก็บ`,
                        icon: Archive,
                      },
                      {
                        id: 'friend_requests' as const,
                        label: 'คำขอเป็นเพื่อน',
                        sub: `${friendRequests.length} คำขอใหม่`,
                        icon: UserPlus,
                        badge: friendRequests.length,
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setDrawerSection(item.id)}
                          className="w-full p-2.5 rounded-2xl bg-white hover:bg-[#FFE4EC]/65 border border-[#F4D6E1] flex items-center gap-3 text-left transition-colors cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#0E4D34] text-[#F6D87E] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-[#0E4D34] truncate">
                              {item.label}
                            </p>
                            <p className="text-[10px] text-[#667B72] truncate">{item.sub}</p>
                          </div>
                          {item.badge ? (
                            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF85CE] text-white text-[11px] font-extrabold flex items-center justify-center">
                              {item.badge}
                            </span>
                          ) : (
                            <ChevronRight className="w-4 h-4 text-[#0E4D34]/45" />
                          )}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => openChatRoom('chat_ai_tikky')}
                      className="w-full p-3 rounded-2xl bg-gradient-to-r from-[#0E4D34] to-[#1A6B4A] border-2 border-[#D4AF37] flex items-center gap-3 text-left shadow-sm cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-full border border-[#FF85CE] bg-[#FFF5F6] overflow-hidden flex items-center justify-center shrink-0">
                        <PinkTikkyAvatar size={40} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-extrabold text-[#F6D87E] truncate flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>แชทกับ AI (จินนี่ / พิงค์ ทิกกี้)</span>
                        </p>
                        <p className="text-[11px] text-white/85 truncate">
                          คุยเล่น จดโน้ต และส่งสติกเกอร์ได้ตลอด 24 ชม.
                        </p>
                      </div>
                    </button>
                  </>
                ) : (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerSection(null);
                        setOpenUnblockReqId(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0E4D34] hover:underline cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>กลับไปเมนูทั้งหมด</span>
                    </button>

                    {/* SUB-VIEW: SETTINGS (Call Security + Blocked Users List) */}
                    {drawerSection === 'settings' && (
                      <div className="space-y-3">
                        <h4 className="text-sm font-extrabold text-[#0E4D34]">
                          การโทรและความปลอดภัย
                        </h4>
                        <button
                          type="button"
                          onClick={() => setFriendsOnlyCalls((v) => !v)}
                          className="w-full p-3 rounded-2xl bg-[#FFFBE6] border-2 border-[#D4AF37] flex items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <div>
                            <p className="text-xs font-extrabold text-[#0E4D34]">
                              🔒 อนุญาตให้โทรเฉพาะเพื่อนเท่านั้น
                            </p>
                            <p className="text-[10px] text-[#6A5A2F]">
                              ค่าเริ่มต้นปลอดภัย — บล็อกสายจากคนแปลกหน้า
                            </p>
                          </div>
                          <span
                            className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                              friendsOnlyCalls
                                ? 'bg-[#0E4D34] justify-end'
                                : 'bg-gray-300 justify-start'
                            }`}
                          >
                            <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                          </span>
                        </button>

                        {[
                          {
                            label: 'เสียงแจ้งเตือนข้อความใหม่',
                            value: soundEnabled,
                            toggle: () => setSoundEnabled((v) => !v),
                            icon: Bell,
                          },
                          {
                            label: 'แสดงสถานะกำลังใช้งานอยู่',
                            value: showOnlineStatus,
                            toggle: () => setShowOnlineStatus((v) => !v),
                            icon: Users,
                          },
                          {
                            label: 'แสดงสถานะ "อ่านแล้ว" ในแชทปกติ',
                            value: readReceipts,
                            toggle: () => setReadReceipts((v) => !v),
                            icon: Check,
                          },
                        ].map((row) => (
                          <button
                            key={row.label}
                            type="button"
                            onClick={row.toggle}
                            className="w-full p-3 rounded-2xl bg-white border border-[#F3D5E0] flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="text-xs font-bold text-[#0E4D34]">{row.label}</span>
                            <span
                              className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                                row.value ? 'bg-[#0E4D34] justify-end' : 'bg-gray-300 justify-start'
                              }`}
                            >
                              <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                            </span>
                          </button>
                        ))}

                        {/* Blocked Users List */}
                        <div className="pt-2 border-t border-[#EED2DC] space-y-2">
                          <h5 className="text-xs font-extrabold text-[#D92D62]">
                            ⛔ รายชื่อผู้ใช้ที่บล็อก ({blockedContactProfiles.length})
                          </h5>
                          {blockedContactProfiles.length === 0 ? (
                            <p className="text-[11px] text-[#6B7F76]">
                              ไม่มีผู้ใช้ที่ถูกบล็อกในขณะนี้
                            </p>
                          ) : (
                            blockedContactProfiles.map((u) => (
                              <div
                                key={u.id}
                                className="p-2.5 rounded-xl bg-white border border-[#F0D3DF] flex items-center justify-between gap-2"
                              >
                                <span className="text-xs font-extrabold text-[#0E4D34] truncate">
                                  {u.name}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleUnblockUser(u.id)}
                                  className="px-2.5 py-1 rounded-lg bg-[#0E4D34] text-[#F6D87E] text-[10px] font-extrabold cursor-pointer shrink-0"
                                >
                                  เลิกบล็อก
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {/* SUB-VIEW: ZERO READ-RECEIPT UNBLOCK REQUESTS */}
                    {drawerSection === 'unblock_requests' && (
                      <div className="space-y-3">
                        <div>
                          <h4 className="text-sm font-extrabold text-[#0E4D34]">
                            🔓 คำขอรอปลดบล็อก ({unblockRequests.length})
                          </h4>
                          <p className="text-[11px] text-[#5C7369] mt-0.5">
                            🔒 ระบบซ่อนสถานะการอ่าน (Zero Read-Receipt) ผู้ส่งจะไม่ทราบเด็ดขาดว่าคุณเปิดอ่านข้อความแล้ว
                          </p>
                        </div>

                        {unblockRequests.length === 0 ? (
                          <div className="p-4 rounded-2xl bg-white border border-[#F0D3DF] text-center text-xs text-[#6B7F76]">
                            ไม่มีคำขอรอปลดบล็อกค้างอยู่
                          </div>
                        ) : (
                          unblockRequests.map((req) => {
                            const expanded = openUnblockReqId === req.id;
                            return (
                              <div
                                key={req.id}
                                className="p-3 rounded-2xl bg-white border-2 border-[#D4AF37]/75 space-y-2.5 shadow-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenUnblockReqId(expanded ? null : req.id)
                                  }
                                  className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div
                                      className={`w-10 h-10 rounded-full bg-gradient-to-br ${req.senderAvatarColor} text-white font-bold text-xs flex items-center justify-center shrink-0`}
                                    >
                                      {req.senderInitials}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-extrabold text-[#0E4D34] truncate">
                                        {req.senderName}
                                      </p>
                                      <p className="text-[10px] text-[#7A8C84]">
                                        ส่งเมื่อ {req.sentAt}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="px-2 py-0.5 rounded-full bg-[#FFFBE6] border border-[#D4AF37] text-[10px] font-bold text-[#8F6510] shrink-0">
                                    {expanded ? 'ซ่อน' : 'เปิดอ่านเงียบ'}
                                  </span>
                                </button>

                                {expanded && (
                                  <div className="space-y-2.5 pt-1 border-t border-[#F4DAE4]">
                                    <div className="p-2.5 rounded-xl bg-[#FFF5F6] border border-[#F0D3DF] text-xs text-[#0E4D34] leading-relaxed">
                                      &ldquo;{req.message}&rdquo;
                                    </div>
                                    <p className="text-[10px] font-semibold text-[#0E4D34]/75">
                                      🛡️ ผู้ส่งจะไม่เห็นว่าคุณเปิดอ่านข้อความนี้แล้ว
                                    </p>
                                    <div className="space-y-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUnblockUser(req.senderId, true)
                                        }
                                        className="w-full py-2 rounded-xl bg-[#0E4D34] hover:bg-[#0B3B28] text-[#F6D87E] text-xs font-extrabold cursor-pointer"
                                      >
                                        ✅ ปลดบล็อกและกลับมาคุยกัน
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenUnblockReqId(null);
                                          flashToast(
                                            'เก็บไว้พิจารณาก่อนแล้ว (ผู้ส่งไม่ทราบว่าเปิดอ่าน)'
                                          );
                                        }}
                                        className="w-full py-2 rounded-xl bg-[#FFFBE6] border border-[#D4AF37] text-[#0E4D34] text-xs font-extrabold cursor-pointer"
                                      >
                                        ⏳ เก็บไว้พิจารณาก่อน
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handlePermanentBlockRequest(req)}
                                        className="w-full py-2 rounded-xl bg-[#FFE4EC] hover:bg-[#FFD4E2] text-[#D92D62] text-xs font-extrabold cursor-pointer"
                                      >
                                        ⛔ คงสถานะบล็อกถาวร
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}

                    {/* SUB-VIEW: QR CODE */}
                    {drawerSection === 'qr' && (
                      <div className="p-4 rounded-2xl bg-white border-2 border-[#D4AF37] text-center space-y-3">
                        <p className="text-sm font-extrabold text-[#0E4D34]">
                          คิวอาร์โค้ดของคุณ
                        </p>
                        <div className="mx-auto w-44 h-44 p-3 rounded-2xl bg-[#FFF5F6] border border-[#D4AF37]/70 flex items-center justify-center">
                          <svg viewBox="0 0 120 120" className="w-full h-full">
                            <rect width="120" height="120" rx="10" fill="#FFFFFF" />
                            <rect x="10" y="10" width="28" height="28" rx="4" fill="#0E4D34" />
                            <rect x="16" y="16" width="16" height="16" rx="2" fill="#FFFFFF" />
                            <rect x="20" y="20" width="8" height="8" rx="1" fill="#0E4D34" />
                            <rect x="82" y="10" width="28" height="28" rx="4" fill="#0E4D34" />
                            <rect x="88" y="16" width="16" height="16" rx="2" fill="#FFFFFF" />
                            <rect x="92" y="20" width="8" height="8" rx="1" fill="#0E4D34" />
                            <rect x="10" y="82" width="28" height="28" rx="4" fill="#0E4D34" />
                            <rect x="16" y="88" width="16" height="16" rx="2" fill="#FFFFFF" />
                            <rect x="20" y="92" width="8" height="8" rx="1" fill="#0E4D34" />
                            <rect x="48" y="14" width="8" height="8" fill="#0E4D34" />
                            <rect x="64" y="14" width="8" height="16" fill="#D4AF37" />
                            <rect x="48" y="30" width="12" height="8" fill="#0E4D34" />
                            <rect x="14" y="50" width="16" height="8" fill="#0E4D34" />
                            <rect x="38" y="46" width="10" height="10" fill="#D4AF37" />
                            <rect x="52" y="52" width="16" height="16" rx="4" fill="#FF85CE" />
                            <rect x="74" y="48" width="12" height="12" fill="#0E4D34" />
                            <rect x="94" y="48" width="14" height="8" fill="#0E4D34" />
                            <rect x="46" y="76" width="12" height="12" fill="#0E4D34" />
                            <rect x="64" y="80" width="14" height="8" fill="#D4AF37" />
                            <rect x="84" y="76" width="24" height="10" fill="#0E4D34" />
                            <rect x="52" y="96" width="22" height="10" fill="#0E4D34" />
                            <rect x="84" y="94" width="18" height="14" fill="#0E4D34" />
                          </svg>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const origin =
                              typeof window !== 'undefined' && window.location?.origin
                                ? window.location.origin
                                : 'https://unisociety.app';
                            const qrUrl = `${origin}/messenger/${encodeURIComponent(currentUserName)}`;
                            void copyTextWithFallback(qrUrl).then((copied) => {
                              flashToast(
                                copied
                                  ? 'คัดลอกลิงก์คิวอาร์โค้ดแล้ว'
                                  : 'ไม่สามารถคัดลอกลิงก์อัตโนมัติได้ กรุณาคัดลอกด้วยตนเอง'
                              );
                            });
                          }}
                          className="w-full py-2 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>คัดลอกลิงก์เพิ่มเพื่อน</span>
                        </button>
                      </div>
                    )}

                    {/* SUB-VIEW: COMMUNITY */}
                    {drawerSection === 'community' && (
                      <div className="p-3.5 rounded-2xl bg-[#FFFBE6] border border-[#D4AF37] text-xs text-[#0E4D34] leading-relaxed">
                        สำหรับแชททีมและห้องประชุมขนาดใหญ่ สามารถเข้าใช้งาน <strong>PopChat & PopMeet</strong> ได้จากการ์ดที่ 4 บนหน้า PopSocial Hub หรือแถบเมนูด้านล่างค่ะ ✨
                      </div>
                    )}

                    {/* SUB-VIEW: MESSAGE REQUESTS */}
                    {drawerSection === 'message_requests' && (
                      <div className="space-y-2">
                        <h4 className="text-sm font-extrabold text-[#0E4D34]">
                          คำขอส่งข้อความ ({messageRequests.length})
                        </h4>
                        {messageRequests.length === 0 ? (
                          <p className="text-xs text-[#6B7F76] py-4 text-center">
                            ไม่มีคำขอส่งข้อความค้างอยู่
                          </p>
                        ) : (
                          messageRequests.map((req) => (
                            <div
                              key={req.id}
                              className="p-3 rounded-2xl bg-white border border-[#F3D5E0] space-y-2"
                            >
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={`w-10 h-10 rounded-full bg-gradient-to-br ${req.avatarColor} text-white font-bold text-xs flex items-center justify-center shrink-0`}
                                >
                                  {req.initials}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-extrabold text-[#0E4D34] truncate">
                                    {req.name}
                                  </p>
                                  <p className="text-[11px] text-[#6B7F76]">{req.time}</p>
                                </div>
                              </div>
                              <p className="text-xs text-[#385347]">{req.preview}</p>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleAcceptMessageRequest(req)}
                                  className="flex-1 py-1.5 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-xs font-extrabold cursor-pointer"
                                >
                                  รับข้อความ (ล็อกการโทรไว้ก่อน)
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMessageRequests((prev) =>
                                      prev.filter((item) => item.id !== req.id)
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-[#FFE4EC] text-[#B82D65] text-xs font-bold cursor-pointer"
                                >
                                  ลบ
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {/* SUB-VIEW: ARCHIVED */}
                    {drawerSection === 'archived' && (
                      <div className="space-y-2">
                        <h4 className="text-sm font-extrabold text-[#0E4D34]">
                          แชทที่จัดเก็บ ({archivedContacts.length})
                        </h4>
                        {archivedContacts.length === 0 ? (
                          <p className="text-xs text-[#6B7F76] py-4 text-center">
                            ยังไม่มีห้องแชทที่จัดเก็บไว้
                          </p>
                        ) : (
                          archivedContacts.map((c) => (
                            <div
                              key={c.id}
                              className="p-3 rounded-2xl bg-white border border-[#F3D5E0] flex items-center justify-between gap-2"
                            >
                              <span className="text-xs font-extrabold text-[#0E4D34] truncate">
                                {c.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleToggleArchiveContact(c.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <ArchiveRestore className="w-3.5 h-3.5" />
                                <span>นำกลับ</span>
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {/* SUB-VIEW: FRIEND REQUESTS */}
                    {drawerSection === 'friend_requests' && (
                      <div className="space-y-2">
                        <h4 className="text-sm font-extrabold text-[#0E4D34]">
                          คำขอเป็นเพื่อน ({friendRequests.length})
                        </h4>
                        {friendRequests.length === 0 ? (
                          <p className="text-xs text-[#6B7F76] py-4 text-center">
                            ไม่มีคำขอเป็นเพื่อนใหม่ในขณะนี้
                          </p>
                        ) : (
                          friendRequests.map((req) => (
                            <div
                              key={req.id}
                              className="p-3 rounded-2xl bg-white border border-[#F3D5E0] space-y-2"
                            >
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={`w-10 h-10 rounded-full bg-gradient-to-br ${req.avatarColor} text-white font-bold text-xs flex items-center justify-center shrink-0`}
                                >
                                  {req.initials}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-extrabold text-[#0E4D34] truncate">
                                    {req.name}
                                  </p>
                                  <p className="text-[11px] text-[#667B72]">{req.mutualText}</p>
                                </div>
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleAcceptFriendRequest(req)}
                                  className="flex-1 py-1.5 rounded-xl bg-[#0E4D34] text-[#F6D87E] text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>ยืนยันเป็นเพื่อน</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFriendRequests((prev) =>
                                      prev.filter((item) => item.id !== req.id)
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-[#FFE4EC] text-[#B82D65] text-xs font-bold cursor-pointer"
                                >
                                  ลบ
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* CREATE GROUP CHAT MODAL */}
        {createGroupOpen && (
          <CreateGroupChatModal
            friends={confirmedFriendsForGroup}
            onClose={() => setCreateGroupOpen(false)}
            onCreateGroup={handleCreateGroupChat}
          />
        )}

        {/* WHITE-ZONE REPORT SAFETY MODAL */}
        {reportTarget && (
          <ReportSafetyModal
            targetName={reportTarget.targetName}
            messageExcerpt={reportTarget.messageExcerpt}
            isGroup={reportTarget.isGroup}
            onClose={() => setReportTarget(null)}
            onSubmitReport={handleSubmitSafetyReport}
            onBlockImmediately={() => handleBlockUser(reportTarget.chatId)}
            onHideChatImmediately={() => handleHideChat(reportTarget.chatId)}
          />
        )}

        {/* VOICE / VIDEO CALL OVERLAY (REAL WEBRTC MEDIA STREAMS) */}
        {activeCall && activeContact && (
          <div className="absolute inset-0 z-50 bg-gradient-to-b from-[#0E4D34] via-[#0B3A28] to-[#082419] text-white flex flex-col items-center justify-between p-6 overflow-hidden">
            {callRemoteStream && (
              <video
                autoPlay
                playsInline
                ref={(el) => {
                  if (el && el.srcObject !== callRemoteStream) {
                    el.srcObject = callRemoteStream;
                    void el.play().catch(() => {});
                  }
                }}
                className={
                  activeCall.type === 'video'
                    ? 'absolute inset-0 w-full h-full object-cover opacity-90'
                    : 'sr-only'
                }
              />
            )}
            {activeCall.type === 'video' && callLocalStream && !activeCall.cameraOff && (
              <video
                autoPlay
                playsInline
                muted
                ref={(el) => {
                  if (el && el.srcObject !== callLocalStream) {
                    el.srcObject = callLocalStream;
                    void el.play().catch(() => {});
                  }
                }}
                className="absolute top-4 right-4 z-20 w-24 h-36 rounded-2xl object-cover border-2 border-[#D4AF37] shadow-xl scale-x-[-1]"
              />
            )}
            <div className="relative z-10 text-center mt-8 space-y-3">
              <div
                className={`mx-auto w-24 h-24 rounded-full bg-gradient-to-br ${activeContact.avatarColor} border-4 border-[#D4AF37] shadow-2xl flex items-center justify-center text-2xl font-extrabold overflow-hidden`}
              >
                {renderContactAvatar(activeContact, 96)}
              </div>
              <div>
                <h3 className="text-xl font-extrabold text-white drop-shadow">{activeContact.name}</h3>
                <p className="text-sm font-semibold text-[#F6D87E] mt-1 drop-shadow">
                  {activeCall.type === 'video' ? 'กำลังวิดีโอคอล WebRTC' : 'กำลังโทรด้วยเสียง WebRTC'} ·{' '}
                  {formatCallTimer(callElapsedSec)}
                  {callRemoteStream ? ' · เชื่อมต่อแล้ว' : ' · กำลังเชื่อมต่อสัญญาณ...'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 mb-6">
              <button
                type="button"
                onClick={() =>
                  setActiveCall((prev) => (prev ? { ...prev, muted: !prev.muted } : null))
                }
                aria-label="เปิดปิดไมโครโฟน"
                className={`w-12 h-12 rounded-full flex items-center justify-center cursor-pointer ${
                  activeCall.muted ? 'bg-white text-[#0E4D34]' : 'bg-white/15 text-white'
                }`}
              >
                {activeCall.muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {activeCall.type === 'video' && (
                <button
                  type="button"
                  onClick={() =>
                    setActiveCall((prev) =>
                      prev ? { ...prev, cameraOff: !prev.cameraOff } : null
                    )
                  }
                  aria-label="เปิดปิดกล้อง"
                  className={`w-12 h-12 rounded-full flex items-center justify-center cursor-pointer ${
                    activeCall.cameraOff ? 'bg-white text-[#0E4D34]' : 'bg-white/15 text-white'
                  }`}
                >
                  {activeCall.cameraOff ? (
                    <VideoOff className="w-5 h-5" />
                  ) : (
                    <Video className="w-5 h-5" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setActiveCall((prev) =>
                    prev ? { ...prev, speakerOn: !prev.speakerOn } : null
                  )
                }
                aria-label="ลำโพง"
                className={`w-12 h-12 rounded-full flex items-center justify-center cursor-pointer ${
                  activeCall.speakerOn ? 'bg-[#D4AF37] text-[#0E4D34]' : 'bg-white/15 text-white'
                }`}
              >
                <Volume2 className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setActiveCall(null)}
                aria-label="วางสาย"
                className="w-14 h-14 rounded-full bg-[#E11D48] hover:bg-[#BE123C] text-white flex items-center justify-center shadow-xl cursor-pointer"
              >
                <PhoneOff className="w-6 h-6" />
              </button>
            </div>
          </div>
        )}

        {/* IMAGE LIGHTBOX */}
        {previewImageUrl && (
          <div
            onClick={() => setPreviewImageUrl(null)}
            className="absolute inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              aria-label="ปิดรูปภาพ"
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewImageUrl}
              alt="รูปภาพขยาย"
              className="max-w-full max-h-[85%] rounded-2xl border border-[#D4AF37]/70 object-contain"
            />
          </div>
        )}
      </div>
    </div>
  );
};
