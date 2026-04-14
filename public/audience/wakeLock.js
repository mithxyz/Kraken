const WakeLock = (() => {
  let wakeLockSentinel = null;

  async function request() {
    // Try native Wake Lock API first
    if ('wakeLock' in navigator) {
      try {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel.addEventListener('release', () => {
          wakeLockSentinel = null;
        });
        return true;
      } catch (e) {
        // Falls through to fallback
      }
    }

    // Fallback: create a tiny video loop that keeps screen awake
    try {
      const video = document.createElement('video');
      video.setAttribute('playsinline', '');
      video.setAttribute('muted', '');
      video.setAttribute('loop', '');
      video.style.position = 'fixed';
      video.style.width = '1px';
      video.style.height = '1px';
      video.style.opacity = '0.01';
      video.style.pointerEvents = 'none';

      // Tiny transparent webm (base64)
      video.src = 'data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwH/////////FUmpZpkq17GDD0JATYCGQ2hyb21lV0GGYQ9MYXZmNTguNzYuMTAwV0GYZYlVq5OsQP1nQN8LSdOvk3KnrvKlbqedlS5LTQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAARsol0AAAAAAAZVHJhY2tUeXBlAAAAAAMAAAABRGV2aWNlQ29uZm9ybWFuY2VJZAAAAAAQQXVkaW9EZWxheQAAAAAAAABNYXhDTEwAAAAAACBBYXVkaW9TYW1wbGVFbnRyeQAAAAAAAABlAAAAAAAP';
      document.body.appendChild(video);
      video.play().catch(() => {});
      return true;
    } catch (e) {
      return false;
    }
  }

  // Re-acquire wake lock when page becomes visible again
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !wakeLockSentinel) {
      request();
    }
  });

  function requestFullscreen() {
    const el = document.documentElement;
    const rfs = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen;
    if (rfs) {
      rfs.call(el).catch(() => {});
    }
  }

  return { request, requestFullscreen };
})();
