export type EcosystemPillarId = 'popsocial' | 'modern-trade' | 'logistics' | 'pro-assets';

export type PopSocialRouteId = 'hub' | 'feed' | 'news' | 'studio' | 'chat' | 'profile';

export type HubCardRouteId = 'feed' | 'studio' | 'chat' | 'profile';

export type HomeTabId = 'home' | 'ideas' | 'concierge' | 'notifications' | 'profile';

export type AppScreenId =
  | 'home'
  | 'popsocial'
  | 'modern-trade'
  | 'logistics'
  | 'pro-assets'
  | 'legal';

import type { ContentLanguageCode } from '../utils/contentTranslation';

export type LanguageCode = ContentLanguageCode;

export type QuickToolId = 'new-clip' | 'schedule-meeting' | 'latest-stats' | 'accessibility-settings';

/**
 * Step 2 readiness: Explicit KYC & Pi Auth status types so Step 2
 * (Pi Authentication + Verified/Pending KYC badge & permission logic)
 * plugs directly into the existing WelcomeCard & Sidebar identity slots.
 */
export type KycVerificationStatus = 'verified' | 'pending' | 'unverified';

export interface UserIdentity {
  displayName: string;
  roleTitle: string;
  followerSummary: string;
  kycStatus: KycVerificationStatus;
  avatarUrl?: string;
}

export interface EcosystemPillar {
  id: EcosystemPillarId;
  name: string;
  subtitle: string;
  thaiLabel: string;
  description: string;
  statusNote: string;
}

export interface PortalSlide {
  id: string;
  title: string;
  subtitle: string;
  targetScreen: AppScreenId;
  skyTop: string;
  skyBottom: string;
  accentColor: string;
  leftLabel: string;
  centerLabel: string;
  rightLabel: string;
}

export interface PopSocialMenuItem {
  id: PopSocialRouteId;
  label: string;
  subtitle: string;
}

export type HubCardTheme = 'mint' | 'blush' | 'emerald' | 'ivory';

export interface HubNavigationCardItem {
  id: HubCardRouteId;
  title: string;
  subtitle: string;
  description: string;
  badgeText: string;
  buttonText: string;
  theme: HubCardTheme;
  isFeatured?: boolean;
  voicePromptHint: string;
}

export interface QuickToolItem {
  id: QuickToolId;
  label: string;
  targetRoute?: PopSocialRouteId;
  actionType: 'navigate' | 'accessibility';
  description: string;
}

export type TextScaleLevel = 'normal' | 'large' | 'xlarge';

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timeAgo: string;
  unread: boolean;
  route: PopSocialRouteId;
}
