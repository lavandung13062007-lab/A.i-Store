import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Prevent pinch zoom on iOS Safari and double-tap zoom
document.addEventListener('gesturestart', (e) => e.preventDefault(), {passive: false});
document.addEventListener('gesturechange', (e) => e.preventDefault(), {passive: false});
document.addEventListener('gestureend', (e) => e.preventDefault(), {passive: false});

// Attempt portrait orientation lock on supported mobile browsers / installed PWAs
const orientationApi = screen.orientation as ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
};
if (orientationApi?.lock) {
  orientationApi.lock('portrait').catch(() => undefined);
}

// Register lightweight service worker for standalone PWA home screen launch
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(<App />);
