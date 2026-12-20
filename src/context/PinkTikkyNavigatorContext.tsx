import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { NewsArticle } from '../types/news';

export interface NewsPageBridge {
  allArticles: NewsArticle[];
  isModalOpen: boolean;
  onScrollToArticle: (articleId: string) => void;
  onOpenFieldVideo: (article: NewsArticle) => void;
  onOpenEvidenceSheet: (article: NewsArticle, initialQuestion?: string) => void;
  onCloseActiveModal: () => boolean;
}

interface PinkTikkyNavigatorContextValue {
  newsBridge: NewsPageBridge | null;
  registerNewsPageBridge: (bridge: NewsPageBridge) => void;
  unregisterNewsPageBridge: () => void;
}

const PinkTikkyNavigatorContext = createContext<PinkTikkyNavigatorContextValue | null>(null);

export const PinkTikkyNavigatorProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [newsBridge, setNewsBridge] = useState<NewsPageBridge | null>(null);
  const bridgeRef = useRef<NewsPageBridge | null>(null);

  const registerNewsPageBridge = useCallback((bridge: NewsPageBridge) => {
    bridgeRef.current = bridge;
    setNewsBridge(bridge);
  }, []);

  const unregisterNewsPageBridge = useCallback(() => {
    bridgeRef.current = null;
    setNewsBridge(null);
  }, []);

  const value = useMemo<PinkTikkyNavigatorContextValue>(
    () => ({
      newsBridge,
      registerNewsPageBridge,
      unregisterNewsPageBridge,
    }),
    [newsBridge, registerNewsPageBridge, unregisterNewsPageBridge]
  );

  return (
    <PinkTikkyNavigatorContext.Provider value={value}>
      {children}
    </PinkTikkyNavigatorContext.Provider>
  );
};

export function usePinkTikkyNavigator(): PinkTikkyNavigatorContextValue {
  const ctx = useContext(PinkTikkyNavigatorContext);
  if (!ctx) {
    throw new Error('usePinkTikkyNavigator must be used within PinkTikkyNavigatorProvider');
  }
  return ctx;
}
