/**
 * liveSystemContext.ts
 * Zero-PII Reactive Live System Context Aggregator for Pink Tikky.
 *
 * Automatically pulls & combines live state from across the entire UniSociety / PopSocial app:
 * - Active screen & route
 * - Feed posts, recent headlines/summaries, active Stories, PopClips
 * - User public profile, Pi Network login status, Human-First verification & AI toggle state
 * - PopLive room status (live/viewer count/WebRTC broadcast state)
 * - PopChat / PopMeet active room, online peers & call status
 * - P2P Relay Pool & Aerospace DTN Black Box queue status (including P0 emergency count)
 *
 * Strictly Zero-PII: NEVER stores passwords, emails, private keys, national IDs, or private DM contents.
 */

import { getPiSession } from './piIntegration';
import { isAiFeaturesEnabled } from './aiPreferenceStore';
import { get24HourRelayCycleStatus, isRealTimeSessionActive } from './p2pRelayPool';

export interface LiveFeedHighlight {
  author: string;
  snippet: string;
  likes: number;
  comments: number;
  isAiGenerated?: boolean;
}

export interface LiveSystemContextState {
  activeScreen: string;
  activeRoute: string;
  userDisplayName: string;
  userRoleTitle: string;
  kycStatus: string;
  totalPosts: number;
  globalPostsCount: number;
  recentFeedHighlights: LiveFeedHighlight[];
  activeStoriesCount: number;
  popClipsCount: number;
  isLiveActive: boolean;
  liveRoomTitle: string;
  liveViewerCount: number;
  liveCategory: string;
  liveWebRtcPeers: number;
  chatActiveRoom: string;
  chatOnlinePeers: number;
  inRealTimeCall: boolean;
  activeCallType: 'none' | 'voice' | 'video' | 'meeting';
  wsConnected: boolean;
  wsPeersCount: number;
  dtnPendingCount: number;
  dtnP0EmergencyCount: number;
  dtnDeliveredCount: number;
  updatedAt: number;
}

const DEFAULT_STATE: LiveSystemContextState = {
  activeScreen: 'home',
  activeRoute: 'hub',
  userDisplayName: '',
  userRoleTitle: '',
  kycStatus: 'unverified',
  totalPosts: 0,
  globalPostsCount: 0,
  recentFeedHighlights: [],
  activeStoriesCount: 0,
  popClipsCount: 0,
  isLiveActive: false,
  liveRoomTitle: '',
  liveViewerCount: 0,
  liveCategory: '',
  liveWebRtcPeers: 0,
  chatActiveRoom: '',
  chatOnlinePeers: 0,
  inRealTimeCall: false,
  activeCallType: 'none',
  wsConnected: false,
  wsPeersCount: 0,
  dtnPendingCount: 0,
  dtnP0EmergencyCount: 0,
  dtnDeliveredCount: 0,
  updatedAt: Date.now(),
};

let currentState: LiveSystemContextState = { ...DEFAULT_STATE };
type ContextListener = (snapshot: LiveSystemContextState) => void;
const listeners = new Set<ContextListener>();

export function updateLiveSystemContext(patch: Partial<LiveSystemContextState>): void {
  currentState = {
    ...currentState,
    ...patch,
    updatedAt: Date.now(),
  };
  listeners.forEach((listener) => {
    try {
      listener(currentState);
    } catch {
      // Never block app updates if a listener throws
    }
  });
}

export function getLiveSystemContextSnapshot(): LiveSystemContextState {
  return { ...currentState };
}

export function subscribeLiveSystemContext(listener: ContextListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readHumanVerifiedFlag(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem('unisociety_human_verified') === 'true';
  } catch {
    return false;
  }
}

/**
 * Builds a compact, strictly Zero-PII Live System Context block (<= 1,800 chars)
 * automatically injected into Pink Tikky's Brain & Live Voice Companion on every turn.
 */
export function buildLiveSystemContextPrompt(): string {
  const s = currentState;
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const piSession = getPiSession();
  const humanVerified = readHumanVerifiedFlag();
  const aiEnabled = isAiFeaturesEnabled();
  const relayCycle = get24HourRelayCycleStatus();
  const realTimeTrack = isRealTimeSessionActive() || s.isLiveActive || s.inRealTimeCall;

  const lines: string[] = [
    '=== LIVE UNISOCIETY REAL-TIME SYSTEM STATE (AUTO-SYNC, ZERO-PII) ===',
    `- Connectivity: ${isOnline ? 'ONLINE' : 'OFFLINE'} | Realtime WebSocket Hub: ${s.wsConnected ? `Connected (${s.wsPeersCount} active peer(s))` : 'Standby/Connecting'}`,
    `- Active Location: screen="${s.activeScreen}", route="${s.activeRoute}"`,
    `- User Public Identity: ${s.userDisplayName || 'Guest Member'}${s.userRoleTitle ? ` (${s.userRoleTitle})` : ''} | Pi Network: ${piSession && piSession.username ? `@${piSession.username} (${piSession.verified && !piSession.isFallback ? 'Verified' : 'Preview'})` : 'Not signed in yet'} | Human-First Face Liveness: ${humanVerified ? 'Verified Human' : 'Pending'} | KYC: ${s.kycStatus} | AI Features Toggle: ${aiEnabled ? 'ON' : 'OFF (100% Human Mode)'}`,
    `- Social Community Snapshot: ${s.totalPosts} visible posts (${s.globalPostsCount} live cloud community posts), ${s.activeStoriesCount} active 24h stories, ${s.popClipsCount} PopClips.`,
  ];

  if (s.recentFeedHighlights.length > 0) {
    const highlightsText = s.recentFeedHighlights
      .slice(0, 4)
      .map(
        (h, i) =>
          `${i + 1}) ${h.author}: "${h.snippet.slice(0, 85)}" (${h.likes} likes, ${h.comments} comments${h.isAiGenerated ? ', AI-assisted' : ', Human-Origin'})`
      )
      .join(' | ');
    lines.push(`- Latest Feed Posts: ${highlightsText}`);
  }

  if (s.isLiveActive) {
    lines.push(
      `- PopLive Studio: LIVE NOW ("${s.liveRoomTitle || 'PopLive Room'}", category: ${s.liveCategory || 'general'}, ${s.liveViewerCount} live viewers, ${s.liveWebRtcPeers} WebRTC video peer(s)).`
    );
  }

  if (s.chatActiveRoom || s.inRealTimeCall) {
    lines.push(
      `- PopChat & PopMeet: Room="${s.chatActiveRoom || 'Lobby'}", online peers=${s.chatOnlinePeers}, call=${s.inRealTimeCall ? s.activeCallType : 'none'}.`
    );
  }

  lines.push(
    `- P2P Relay & Aerospace DTN Black Box: Track=${realTimeTrack ? 'REALTIME-PRIORITY (LIVE/Call)' : relayCycle.isActive ? 'RELAY-ACTIVE (24h Node ON)' : 'STANDBY'}, DTN Queue=${s.dtnPendingCount} pending (P0 Emergency=${s.dtnP0EmergencyCount}), ${s.dtnDeliveredCount} delivered.`
  );

  return lines.join('\n').slice(0, 1800);
}
