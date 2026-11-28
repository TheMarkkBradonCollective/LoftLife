// Register the installable LoftLife PWA service worker in supported browsers.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error) => {
      // PWA installation remains optional; never prevent the game from starting.
      console.warn('[LoftLife] Service worker registration failed:', error);
    });
  });
}
