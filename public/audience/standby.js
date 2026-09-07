// Standby: full-screen TUI holding overlay for audience phones.
//
// Lives OUTSIDE #screen so effect cleanup (which wipes screen.innerHTML)
// cannot touch it. Server suppresses effect broadcasts while standby is
// active and replays currentEffect on deactivate, so there's no invisible
// rAF burning battery underneath.
(function () {
  const root = document.getElementById('standby');
  if (!root) return;

  const titleEl = document.getElementById('standby-title');
  const krakenArtEl = document.getElementById('standby-kraken-art');
  const nodesEl = document.getElementById('standby-nodes');
  const torchEl = document.getElementById('standby-torch');
  const motionEl = document.getElementById('standby-motion');
  const motionBtn = document.getElementById('standby-motion-btn');
  const pwrEl = document.getElementById('standby-pwr');
  const tickerTrack = document.getElementById('standby-ticker-track');

  const state = {
    active: false,
    pending: null,
    batteryManager: null,
    batteryListener: null,
    wipeTimeout: null,
  };

  function setStatus(el, text, cls) {
    el.textContent = text;
    el.classList.remove('status-green', 'status-amber');
    if (cls) el.classList.add(cls);
  }

  function renderTicker(items) {
    // XSS-safe: textContent only, never innerHTML — ticker items come over
    // the socket and are untrusted.
    const joined = (items || []).join('  //  ');
    tickerTrack.textContent = joined || '//  awaiting uplink  //  //';
  }

  function renderHeader() {
    // Both assets live in krakenArt.js — shared across boot, standby,
    // operator BG, KRAKEN effect, static_kraken effect.
    titleEl.textContent = window.KRAKEN_TITLE || '';
    krakenArtEl.textContent = window.KRAKEN_ART || '';
  }

  function initTorch() {
    const mode = (window.KrakenTorch && window.KrakenTorch.mode) || 'off';
    const supported = window.KrakenTorch && window.KrakenTorch.supported;
    if (supported) {
      setStatus(torchEl, 'CONNECTED', 'status-green');
    } else {
      setStatus(torchEl, 'UNAVAILABLE', 'status-amber');
    }
    // mode not currently rendered beyond CONNECTED/UNAVAILABLE — void
    void mode;
  }

  function initMotion() {
    const hasIosPerm = typeof DeviceMotionEvent !== 'undefined'
      && typeof DeviceMotionEvent.requestPermission === 'function';
    if (hasIosPerm) {
      setStatus(motionEl, 'PERMISSION REQUIRED', 'status-amber');
      motionBtn.hidden = false;
      motionBtn.onclick = async () => {
        try {
          const res = await DeviceMotionEvent.requestPermission();
          if (res === 'granted') {
            setStatus(motionEl, 'ACTIVE', 'status-green');
            motionBtn.hidden = true;
          } else {
            setStatus(motionEl, 'DENIED', 'status-amber');
          }
        } catch (e) {
          setStatus(motionEl, 'ERROR', 'status-amber');
        }
      };
    } else if (typeof DeviceMotionEvent !== 'undefined') {
      setStatus(motionEl, 'ACTIVE', 'status-green');
      motionBtn.hidden = true;
    } else {
      setStatus(motionEl, 'UNAVAILABLE', 'status-amber');
      motionBtn.hidden = true;
    }
  }

  function initBattery() {
    if (!navigator.getBattery) {
      setStatus(pwrEl, '--', 'status-amber');
      return;
    }
    navigator.getBattery().then((bm) => {
      state.batteryManager = bm;
      const update = () => {
        const pct = Math.round(bm.level * 100);
        setStatus(pwrEl, pct + '%', pct > 20 ? 'status-green' : 'status-amber');
      };
      update();
      state.batteryListener = update;
      bm.addEventListener('levelchange', update);
    }).catch(() => {
      setStatus(pwrEl, '--', 'status-amber');
    });
  }

  function teardownBattery() {
    if (state.batteryManager && state.batteryListener) {
      try {
        state.batteryManager.removeEventListener('levelchange', state.batteryListener);
      } catch (e) { /* ignore */ }
    }
    state.batteryManager = null;
    state.batteryListener = null;
  }

  function applyPayload(payload) {
    renderTicker(payload.ticker || []);
    initTorch();
    initMotion();
    initBattery();
    const n = (window.KrakenStats && window.KrakenStats.audienceCount) || 0;
    nodesEl.textContent = n;
  }

  function activate(payload) {
    const overlayEl = document.getElementById('overlay');
    const overlayVisible = overlayEl && !overlayEl.classList.contains('hidden');
    if (overlayVisible) {
      // Pre-join: stash and re-apply after joinShow() completes.
      state.pending = payload;
      return;
    }

    // If a wipe is in flight, cancel it so we don't flash-hide mid-animation.
    if (state.wipeTimeout) {
      clearTimeout(state.wipeTimeout);
      state.wipeTimeout = null;
    }

    state.active = true;
    root.hidden = false;
    root.classList.remove('standby--wiping');
    renderHeader();
    applyPayload(payload);
  }

  function deactivate() {
    state.pending = null;
    if (!state.active) return;
    // Glitch wipe transition: play first, teardown after.
    root.classList.add('standby--wiping');
    state.wipeTimeout = setTimeout(() => {
      state.wipeTimeout = null;
      state.active = false;
      root.hidden = true;
      root.classList.remove('standby--wiping');
      teardownBattery();
      motionBtn.onclick = null;
    }, 300);
  }

  function setStats({ audienceCount }) {
    if (!state.active) return;
    nodesEl.textContent = audienceCount;
  }

  function setTorchState(_mode) {
    if (!state.active) return;
    initTorch();
  }

  function applyPending() {
    if (state.pending) {
      const p = state.pending;
      state.pending = null;
      activate(p);
    }
  }

  function isActive() { return state.active; }

  window.Standby = { activate, deactivate, setStats, setTorchState, applyPending, isActive };
})();
