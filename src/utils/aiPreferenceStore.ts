/**
 * aiPreferenceStore.ts
 * Zero-PII 100% User-Controlled AI Features Preference Store.
 *
 * Persists the user's explicit choice to enable or disable optional AI features
 * (AI translation, AI voice dubbing, AI media creation helpers) in localStorage
 * and broadcasts reactive updates immediately across all open components and tabs.
 */

import { useCallback, useEffect, useState } from 'react';

export const AI_FEATURES_STORAGE_KEY = 'unisociety_ai_features_enabled_v1';
const AI_PREF_CHANGE_EVENT = 'unisociety:ai-features-pref-changed';

type AiPreferenceListener = (enabled: boolean) => void;
const listeners = new Set<AiPreferenceListener>();

/**
 * Reads the persisted AI feature toggle state (defaults to `true` until user disables it).
 */
export function isAiFeaturesEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(AI_FEATURES_STORAGE_KEY);
    if (raw === 'false' || raw === '0') return false;
    return true;
  } catch {
    return true;
  }
}

/**
 * Persists the user's AI feature preference (100% local, Zero-PII) and notifies subscribers immediately.
 */
export function setAiFeaturesEnabled(enabled: boolean): void {
  const normalized = Boolean(enabled);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(AI_FEATURES_STORAGE_KEY, normalized ? 'true' : 'false');
    } catch {
      // Safe fallback if storage quota or private mode blocks write
    }
    try {
      window.dispatchEvent(
        new CustomEvent<boolean>(AI_PREF_CHANGE_EVENT, { detail: normalized })
      );
    } catch {
      // Ignore CustomEvent error on legacy WebViews
    }
  }
  listeners.forEach((fn) => {
    try {
      fn(normalized);
    } catch {
      // Isolate listener errors
    }
  });
}

/**
 * Subscribes to live AI preference changes (both in-page and cross-tab via `storage` event).
 */
export function subscribeAiFeaturesEnabled(listener: AiPreferenceListener): () => void {
  listeners.add(listener);

  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === AI_FEATURES_STORAGE_KEY) {
      listener(isAiFeaturesEnabled());
    }
  };

  window.addEventListener('storage', handleStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}

/**
 * React hook returning `[aiEnabled, setAiEnabled]` with instant persistence and cross-component sync.
 */
export function useAiFeaturesEnabled(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(() => isAiFeaturesEnabled());

  useEffect(() => {
    setEnabled(isAiFeaturesEnabled());
    return subscribeAiFeaturesEnabled(setEnabled);
  }, []);

  const updateEnabled = useCallback((next: boolean) => {
    setAiFeaturesEnabled(next);
  }, []);

  return [enabled, updateEnabled];
}
