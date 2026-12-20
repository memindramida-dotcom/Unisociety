import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initPiSDK} from './utils/piIntegration';

// Register Standalone PWA Offline-First Service Worker & initialize Pi SDK v2.0 safely
if (typeof window !== 'undefined') {
  initPiSDK(true);
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      initPiSDK(true);
      navigator.serviceWorker
        .register('/sw.js', {scope: '/'})
        .catch(() => {
          // Ignore service worker registration restriction in sandboxed iframes cleanly
        });
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
