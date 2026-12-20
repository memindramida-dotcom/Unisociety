import React, { useState } from 'react';
import { INITIAL_NOTIFICATIONS } from './config/popsocialData';
import type {
  AppScreenId,
  EcosystemPillarId,
  LanguageCode,
  NotificationItem,
  PopSocialRouteId,
} from './types/popsocial';
import { AccessibilityProvider, useAccessibility } from './context/AccessibilityContext';
import { AppLanguageProvider, useAppLanguage } from './context/AppLanguageContext';
import { AccountSyncProvider, useAccountSync } from './context/AccountSyncContext';
import { FirebaseErrorBoundary } from './components/common/FirebaseErrorBoundary';
import { UniSocietyHome } from './components/home/UniSocietyHome';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { BottomNav } from './components/layout/BottomNav';
import { WelcomeCard } from './components/hub/WelcomeCard';
import { AccessibilityAssistBar } from './components/hub/AccessibilityAssistBar';
import { HubNavigationGrid } from './components/hub/HubNavigationGrid';
import { QuickToolsBar } from './components/hub/QuickToolsBar';
import { PopSocialSovereignCore } from './components/PopSocialSovereignCore';
import { AccessibilityOverlays } from './components/assist/AccessibilityOverlays';
import { PinkTikkyCompanionOverlay } from './components/assist/PinkTikkyCompanionOverlay';
import { SubSectionView } from './components/views/SubSectionView';
import { PopSocialFeedPage } from './components/feed/PopSocialFeedPage';
import { PopSocialNewsPage } from './components/news/PopSocialNewsPage';
import { PinkTikkyAnchor } from './components/news/PinkTikkyAnchor';
import { PopSocialProfilePage } from './components/profile/PopSocialProfilePage';
import type { ProfileTargetDescriptor } from './components/profile/profileExtrasStorage';
import { LegalTrustCharterPage } from './components/legal/LegalTrustCharterPage';
import type { LegalTabId } from './config/legalCharterData';
import { FloatingYouTubeProvider } from './context/FloatingYouTubeContext';
import { FloatingYouTubePlayer } from './components/feed/FloatingYouTubePlayer';
import { NewsAudioProvider } from './context/NewsAudioContext';
import { PinkTikkyNavigatorProvider } from './context/PinkTikkyNavigatorContext';
import { stopAllFeedAndEmbeddedMedia } from './utils/singleAudioManager';
import { PagesAndGroupsHub } from './components/community/PagesAndGroupsHub';
import {
  clearJustAcceptedFlag,
  dispatchLegalGateWarning,
  isLegalConsentAccepted,
  markLegalConsentAccepted,
} from './services/PinkTikkyCompanionLifecycle';
import { PWAInstallHubBanner } from './components/pwa/PWAInstallHubBanner';
import {
  FaceLivenessModal,
  HUMAN_VERIFIED_EVENT,
  isHumanVerified,
  setHumanVerified,
} from './components/FaceLivenessModal';
import { EntryChoiceModal } from './components/EntryChoiceModal';
import { OneTapApproveNotificationModal } from './components/OneTapApproveNotificationModal';
import {
  getStoredPiSession,
  subscribePiSession,
  type PiUserSession,
} from './utils/piIntegration';
import { updateLiveSystemContext } from './utils/liveSystemContext';
import {
  getPermanentVerifiedAccount,
  type SyncedAccountProfile,
} from './utils/mobileVerifyClient';

const NAV_SESSION_STORAGE_KEY = 'unisociety_nav_state_v1';
const VALID_SCREENS: ReadonlySet<AppScreenId> = new Set<AppScreenId>([
  'home',
  'popsocial',
  'modern-trade',
  'logistics',
  'pro-assets',
  'legal',
]);
const VALID_POPSOCIAL_ROUTES: ReadonlySet<PopSocialRouteId> = new Set<PopSocialRouteId>([
  'hub',
  'feed',
  'news',
  'studio',
  'chat',
  'profile',
]);

const readPersistedNavState = (): { screen: AppScreenId; route: PopSocialRouteId } => {
  if (typeof window === 'undefined') return { screen: 'home', route: 'hub' };
  try {
    const raw = window.sessionStorage.getItem(NAV_SESSION_STORAGE_KEY);
    if (!raw) return { screen: 'home', route: 'hub' };
    const parsed = JSON.parse(raw) as { screen?: unknown; route?: unknown };
    const screen =
      typeof parsed.screen === 'string' && VALID_SCREENS.has(parsed.screen as AppScreenId)
        ? (parsed.screen as AppScreenId)
        : 'home';
    const route =
      typeof parsed.route === 'string' &&
      VALID_POPSOCIAL_ROUTES.has(parsed.route as PopSocialRouteId)
        ? (parsed.route as PopSocialRouteId)
        : 'hub';
    return { screen, route };
  } catch {
    return { screen: 'home', route: 'hub' };
  }
};

const UniSocietyAppShell: React.FC = () => {
  const { effectiveUser, verifiedAccount, applyApprovedDeviceProfile, syncPublicProfileNow } =
    useAccountSync();
  const { appLang, setAppLang } = useAppLanguage();
  const {
    voiceModalOpen,
    setVoiceModalOpen,
    settingsModalOpen,
    setSettingsModalOpen,
  } = useAccessibility();
  // Restore active screen/route within the same mobile/desktop session so media pickers or
  // mobile WebView memory refreshes never bounce the user back to the initial Preview screen
  const initialNav = readPersistedNavState();
  const [activeScreen, setActiveScreen] = useState<AppScreenId>(initialNav.screen);
  const [activeRoute, setActiveRoute] = useState<PopSocialRouteId>(initialNav.route);
  const [legalTab, setLegalTab] = useState<LegalTabId>('privacy');
  const [toolContext, setToolContext] = useState<string | undefined>(undefined);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pagesAndGroupsModal, setPagesAndGroupsModal] = useState<{
    open: boolean;
    pageId?: string | null;
  }>({ open: false, pageId: null });
  const [profileTarget, setProfileTarget] = useState<ProfileTargetDescriptor | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [piSession, setPiSession] = useState<PiUserSession | null>(() => getStoredPiSession());
  const [humanVerified, setHumanVerifiedState] = useState<boolean>(() => isHumanVerified());
  const isRealVerifiedPi = Boolean(piSession?.username && piSession.verified && !piSession.isFallback);
  const hasVerifiedAccess = Boolean(
    isRealVerifiedPi ||
      humanVerified ||
      verifiedAccount?.verified ||
      effectiveUser.kycStatus === 'verified'
  );

  const initialHasVerified = React.useMemo(() => {
    const storedPi = getStoredPiSession();
    const realPi = Boolean(storedPi?.username && storedPi.verified && !storedPi.isFallback);
    const permanent = Boolean(getPermanentVerifiedAccount()?.verified);
    return Boolean(realPi || isHumanVerified() || permanent);
  }, []);

  // Show Facebook-simple EntryChoiceModal only when the user has not yet verified on this browser
  const [entryChoiceOpen, setEntryChoiceOpen] = useState<boolean>(() => !initialHasVerified);
  const [livenessModalState, setLivenessModalState] = useState<{
    open: boolean;
    source: 'entry' | 'profile';
  }>({
    open: false,
    source: 'entry',
  });
  const pendingEntryActionRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    const handleVerifiedChange = () => {
      setHumanVerifiedState(isHumanVerified());
    };
    window.addEventListener(HUMAN_VERIFIED_EVENT, handleVerifiedChange);
    const unsubPi = subscribePiSession((nextSession) => {
      setPiSession(nextSession);
    });
    return () => {
      window.removeEventListener(HUMAN_VERIFIED_EVENT, handleVerifiedChange);
      unsubPi();
    };
  }, []);

  const runPendingOrEnterPopSocial = () => {
    const pending = pendingEntryActionRef.current;
    pendingEntryActionRef.current = null;
    if (pending) {
      pending();
      return;
    }
    setProfileTarget(null);
    setActiveScreen('popsocial');
    setActiveRoute('hub');
    setToolContext(undefined);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePiEntrySuccess = (session: PiUserSession) => {
    setPiSession(session);
    setHumanVerified(true);
    setHumanVerifiedState(true);
    setEntryChoiceOpen(false);
    setLivenessModalState({ open: false, source: 'entry' });
    void syncPublicProfileNow();
    runPendingOrEnterPopSocial();
  };

  const handleOneTapApproveLoginSuccess = (
    profile: SyncedAccountProfile,
    sessionToken: string
  ) => {
    applyApprovedDeviceProfile(profile, sessionToken);
    setHumanVerified(true);
    setHumanVerifiedState(true);
    markLegalConsentAccepted();
    clearJustAcceptedFlag();
    setEntryChoiceOpen(false);
    setLivenessModalState({ open: false, source: 'entry' });
    updateLiveSystemContext({ kycStatus: 'verified' });
    void syncPublicProfileNow();
    runPendingOrEnterPopSocial();
  };

  const handleHumanLivenessComplete = () => {
    setHumanVerifiedState(true);
    const wasProfileRescan = livenessModalState.source === 'profile';
    setLivenessModalState({ open: false, source: 'entry' });
    setEntryChoiceOpen(false);
    updateLiveSystemContext({ kycStatus: 'verified' });
    void syncPublicProfileNow();
    if (!wasProfileRescan) {
      runPendingOrEnterPopSocial();
    }
  };

  const prevNavKeyRef = React.useRef<string>(`${activeScreen}:${activeRoute}`);

  React.useEffect(() => {
    const nextKey = `${activeScreen}:${activeRoute}`;
    if (prevNavKeyRef.current !== nextKey) {
      prevNavKeyRef.current = nextKey;
      // Immediately pause/mute all YouTube iframes, Feed clips, PopClips & background music on tab/page change
      stopAllFeedAndEmbeddedMedia();
    }

    updateLiveSystemContext({ activeScreen, activeRoute });

    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(
        NAV_SESSION_STORAGE_KEY,
        JSON.stringify({ screen: activeScreen, route: activeRoute })
      );
    } catch {
      // Ignore sessionStorage restrictions cleanly
    }
  }, [activeScreen, activeRoute]);

  const handleBackToHome = () => {
    setActiveScreen('home');
    setActiveRoute('hub');
    setToolContext(undefined);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenLegal = (tab: LegalTabId = 'privacy') => {
    setLegalTab(tab);
    setActiveScreen('legal');
    setToolContext(undefined);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPillar = (pillar: EcosystemPillarId) => {
    const openTarget = () => {
      setActiveScreen(pillar);
      setToolContext(undefined);
      if (pillar === 'popsocial') {
        setActiveRoute('hub');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    if (!hasVerifiedAccess) {
      pendingEntryActionRef.current = openTarget;
      setEntryChoiceOpen(true);
      return;
    }

    if (!isLegalConsentAccepted()) {
      dispatchLegalGateWarning();
      return;
    }
    openTarget();
  };

  const handleNavigatePopSocial = (route: PopSocialRouteId, context?: string) => {
    const openTarget = () => {
      setProfileTarget(null);
      setActiveScreen('popsocial');
      setActiveRoute(route);
      setToolContext(context);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    if (!hasVerifiedAccess) {
      pendingEntryActionRef.current = openTarget;
      setEntryChoiceOpen(true);
      return;
    }

    if (activeScreen === 'home' && !isLegalConsentAccepted()) {
      dispatchLegalGateWarning();
      return;
    }
    openTarget();
  };

  const handleOpenNodeDashboard = () => {
    const openTarget = () => {
      setProfileTarget(null);
      setActiveScreen('popsocial');
      setActiveRoute('hub');
      setToolContext(undefined);
      window.setTimeout(() => {
        const nodeEl = document.getElementById('unisociety-node-dashboard');
        if (nodeEl) {
          nodeEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 120);
    };

    if (!hasVerifiedAccess) {
      pendingEntryActionRef.current = openTarget;
      setEntryChoiceOpen(true);
      return;
    }

    if (activeScreen === 'home' && !isLegalConsentAccepted()) {
      dispatchLegalGateWarning();
      return;
    }
    openTarget();
  };

  const handleOpenProfileTarget = (target: ProfileTargetDescriptor | null) => {
    setProfileTarget(target);
    setActiveScreen('popsocial');
    setActiveRoute('profile');
    setToolContext(undefined);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBottomNavRoute = (route: PopSocialRouteId) => {
    // Pressing "หน้าหลัก" when already at PopSocial Hub returns to UniSociety Home
    if (route === 'hub' && activeScreen === 'popsocial' && activeRoute === 'hub') {
      handleBackToHome();
      return;
    }
    handleNavigatePopSocial(route);
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  const handleSelectNotification = (item: NotificationItem) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, unread: false } : n))
    );
    handleNavigatePopSocial(item.route);
  };

  const handleCloseGlobalOverlays = (): boolean => {
    let closed = false;
    if (searchOpen) {
      setSearchOpen(false);
      closed = true;
    }
    if (voiceModalOpen) {
      setVoiceModalOpen(false);
      closed = true;
    }
    if (settingsModalOpen) {
      setSettingsModalOpen(false);
      closed = true;
    }
    if (pagesAndGroupsModal.open) {
      setPagesAndGroupsModal({ open: false, pageId: null });
      closed = true;
    }
    return closed;
  };

  // Sub-Pages: Legal & Trust Charter, PopSocial Hub (100% preserved), PopSocial Main Feed, My Profile & Other Ecosystem Pillar Views
  const activePillar: EcosystemPillarId =
    activeScreen === 'home' || activeScreen === 'legal' ? 'popsocial' : activeScreen;
  const isOnPopSocialHub = activeScreen === 'popsocial' && activeRoute === 'hub';
  const isOnPopSocialFeed = activeScreen === 'popsocial' && activeRoute === 'feed';
  const isOnPopSocialNews = activeScreen === 'popsocial' && activeRoute === 'news';
  const isOnPopSocialProfile = activeScreen === 'popsocial' && activeRoute === 'profile';

  return (
    <>
      {activeScreen === 'home' ? (
        <>
          <UniSocietyHome
            language={appLang}
            onChangeLanguage={setAppLang}
            notifications={notifications}
            onMarkAllRead={handleMarkAllRead}
            onOpenPillar={handleOpenPillar}
            onOpenPopSocialRoute={(route) => handleNavigatePopSocial(route)}
            onOpenNodeDashboard={handleOpenNodeDashboard}
            onOpenLegal={handleOpenLegal}
          />
          <AccessibilityOverlays
            onNavigate={(route) => handleNavigatePopSocial(route)}
            searchOpen={searchOpen}
            onCloseSearch={() => setSearchOpen(false)}
          />
        </>
      ) : activeScreen === 'legal' ? (
        <>
          <LegalTrustCharterPage
            user={effectiveUser}
            initialTab={legalTab}
            onBackToHome={handleBackToHome}
          />
          <AccessibilityOverlays
            onNavigate={(route) => handleNavigatePopSocial(route)}
            searchOpen={searchOpen}
            onCloseSearch={() => setSearchOpen(false)}
          />
        </>
      ) : (
        <div
          className={`min-h-[100dvh] flex ${
            isOnPopSocialNews
              ? 'bg-[#FBF9F5] text-[#1C1917]'
              : isOnPopSocialFeed || isOnPopSocialProfile
                ? 'bg-[#FDF2F4] text-[#1B4332]'
                : 'popsocial-canvas text-[#163125]'
          }`}
        >
          {/* Persistent Left Sidebar: Tablet Landscape, Laptop, Desktop & Smart TV */}
          <Sidebar
            activePillar={activePillar}
            activeRoute={activeRoute}
            user={effectiveUser}
            onBackToHome={handleBackToHome}
            onSelectPillar={handleOpenPillar}
            onSelectRoute={(route) => handleNavigatePopSocial(route)}
            onOpenLegal={handleOpenLegal}
          />

          {/* Primary Viewport Column */}
          <div className="flex-1 min-w-0 flex flex-col">
            {isOnPopSocialFeed ? (
              <PopSocialFeedPage
                user={effectiveUser}
                onNavigateRoute={(route) => handleNavigatePopSocial(route)}
                onOpenProfile={handleOpenProfileTarget}
                onOpenPagesAndGroups={(pageId) =>
                  setPagesAndGroupsModal({ open: true, pageId: pageId ?? null })
                }
                onBackToHub={() => handleNavigatePopSocial('hub')}
                onBackToHome={handleBackToHome}
              />
            ) : isOnPopSocialNews ? (
              <PopSocialNewsPage
                user={effectiveUser}
                onBackToHub={() => handleNavigatePopSocial('hub')}
              />
            ) : isOnPopSocialProfile ? (
              <PopSocialProfilePage
                user={effectiveUser}
                profileTarget={profileTarget}
                onSelectProfileTarget={setProfileTarget}
                onNavigateRoute={(route) => handleNavigatePopSocial(route)}
                onBackToHub={() => handleNavigatePopSocial('hub')}
                onBackToHome={handleBackToHome}
                onOpenFaceLiveness={() => setLivenessModalState({ open: true, source: 'profile' })}
                onOpenLegal={() => handleOpenLegal('privacy')}
              />
            ) : (
              <>
                <TopHeader
                  activePillar={activePillar}
                  onBackToHome={handleBackToHome}
                  onSelectPillar={handleOpenPillar}
                  onNavigate={(route) => handleNavigatePopSocial(route)}
                  onOpenSearch={() => setSearchOpen(true)}
                  notifications={notifications}
                  onMarkAllRead={handleMarkAllRead}
                  onSelectNotification={handleSelectNotification}
                />

                {/* Main Content Canvas with safe clearance above Mobile/Tablet Portrait BottomNav */}
                <main className="flex-1 w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-5 lg:pt-6 pb-[88px] lg:pb-10">
                  {isOnPopSocialHub ? (
                    <div className="space-y-4 sm:space-y-5 lg:space-y-6">
                      {/* Welcome Profile + Voice Command */}
                      <WelcomeCard user={effectiveUser} />

                      {/* Accessibility Assist Bar */}
                      <AccessibilityAssistBar />

                      {/* 4 Main Navigation Cards (2x2 on Mobile/Tablet/Desktop, 4-col on Smart TV / Large Display) */}
                      <HubNavigationGrid onNavigate={(route) => handleNavigatePopSocial(route)} />

                      {/* Quick Tools ("เครื่องมือด่วน & บริการช่วยเหลือ") */}
                      <QuickToolsBar
                        onNavigate={handleNavigatePopSocial}
                        onOpenPagesAndGroups={() =>
                          setPagesAndGroupsModal({ open: true, pageId: null })
                        }
                      />

                      {/* Zero-PII Off-Grid Sovereign Core (Local Mesh, Per-Module PIN Lock, Offline Backup & Pi QR) */}
                      <PopSocialSovereignCore
                        onNavigateModule={(modId) =>
                          handleNavigatePopSocial(modId === 'messenger' ? 'chat' : modId)
                        }
                      />
                    </div>
                  ) : (
                    <SubSectionView
                      activePillar={activePillar}
                      activeRoute={activeRoute}
                      toolContext={toolContext}
                      currentUserName={effectiveUser.displayName}
                      onReturnToHub={() => handleNavigatePopSocial('hub')}
                      onBackToHome={handleBackToHome}
                    />
                  )}
                </main>
              </>
            )}
          </div>

          {/* Fixed Bottom Navigation Bar: Mobile Smartphones & Tablet Portrait */}
          <BottomNav
            activeRoute={activePillar === 'popsocial' ? activeRoute : 'hub'}
            onSelectRoute={handleBottomNavRoute}
          />

          {/* Global 2-Mode In-App Floating YouTube Player (Sticky Mini-Bar & Floating PiP Box) */}
          <FloatingYouTubePlayer />

          {/* Interactive Assistive & Search Overlays */}
          <AccessibilityOverlays
            onNavigate={(route) => handleNavigatePopSocial(route)}
            searchOpen={searchOpen}
            onCloseSearch={() => setSearchOpen(false)}
          />

          {/* Pages (Unlimited Followers) & Facebook-Style Community Groups (100K+ Public & Private) */}
          {pagesAndGroupsModal.open && (
            <PagesAndGroupsHub
              currentUserName={effectiveUser.displayName}
              initialPageId={pagesAndGroupsModal.pageId ?? null}
              onClose={() => setPagesAndGroupsModal({ open: false, pageId: null })}
            />
          )}
        </div>
      )}

      {!livenessModalState.open && (
        <>
          {/* Pink Tikky 3-Stage Voice-First Onboarding, Legal Gatekeeping & Timezone Greeting (Zero Home Popups) */}
          <PinkTikkyCompanionOverlay
            activeScreen={activeScreen}
            entryGateOpen={entryChoiceOpen && !hasVerifiedAccess}
            onNavigateHome={handleBackToHome}
            onOpenLegal={handleOpenLegal}
            onOpenPillar={handleOpenPillar}
            onNavigateRoute={(route) => handleNavigatePopSocial(route)}
          />

          {/* Persistent Global App-Wide Floating Pink Tikky AI Voice Navigator & Screen Pointer */}
          <PinkTikkyAnchor
            activeScreen={activeScreen}
            activeRoute={activeRoute}
            onNavigateHome={handleBackToHome}
            onNavigateRoute={(route) => handleNavigatePopSocial(route)}
            onOpenPillar={handleOpenPillar}
            onNavigateLegal={handleOpenLegal}
            onCloseGlobalOverlays={handleCloseGlobalOverlays}
          />

          {/* Non-intrusive Standalone PWA Install (gated strictly to beforeinstallprompt & non-dismissed) */}
          <PWAInstallHubBanner />
        </>
      )}

      {/* Facebook-Simple Entry Modal (One-Tap Approve + One-Time Pi / Mobile Verification, Zero QR) */}
      {entryChoiceOpen && !hasVerifiedAccess && !livenessModalState.open && (
        <EntryChoiceModal
          onPiLoginSuccess={handlePiEntrySuccess}
          onOneTapApproveSuccess={handleOneTapApproveLoginSuccess}
          onSelectHumanFirst={() => {
            setEntryChoiceOpen(false);
            setLivenessModalState({ open: true, source: 'entry' });
          }}
          onDismiss={() => {
            pendingEntryActionRef.current = null;
            setEntryChoiceOpen(false);
          }}
        />
      )}

      {/* Mobile-Only One-Time 3D Face Liveness Modal (Never forces re-scan once verified = true) */}
      {livenessModalState.open && (
        <FaceLivenessModal
          isMandatory={false}
          onVerifiedComplete={handleHumanLivenessComplete}
          onCloseOptional={() => {
            const wasEntry = livenessModalState.source === 'entry';
            setLivenessModalState({ open: false, source: 'entry' });
            if (wasEntry && !hasVerifiedAccess) {
              setEntryChoiceOpen(true);
            }
          }}
        />
      )}

      {/* Global Facebook-Style One-Tap Approve Listener on Already-Logged-In Verified Devices */}
      {hasVerifiedAccess && <OneTapApproveNotificationModal />}
    </>
  );
};

export default function App() {
  return (
    <FirebaseErrorBoundary>
      <AccountSyncProvider>
        <AppLanguageProvider>
          <AccessibilityProvider>
            <FloatingYouTubeProvider>
              <NewsAudioProvider>
                <PinkTikkyNavigatorProvider>
                  <UniSocietyAppShell />
                </PinkTikkyNavigatorProvider>
              </NewsAudioProvider>
            </FloatingYouTubeProvider>
          </AccessibilityProvider>
        </AppLanguageProvider>
      </AccountSyncProvider>
    </FirebaseErrorBoundary>
  );
}
