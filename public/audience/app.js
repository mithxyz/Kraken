(function () {
  const overlay = document.getElementById('overlay');
  const statusDot = document.getElementById('status-dot');

  // --- Clock Sync ---
  let clockOffset = 0;
  const SYNC_SAMPLES = 5;
  const SYNC_INTERVAL = 30000;

  // Expose shared state for Standby + Effects modules.
  // KrakenClock.offset: server - local, in ms (see performClockSync below).
  // KrakenStats.audienceCount: last value received from server 'stats' event.
  // KrakenTorch: last torch state mode.
  window.KrakenClock = { offset: 0 };
  window.KrakenStats = { audienceCount: 0 };
  window.KrakenTorch = { mode: 'off', supported: false };
  window.KrakenCountdown = { active: false, endAt: 0, label: '', bgColor: '#000000', standbyOnly: false };

  function performClockSync(socket) {
    const samples = [];
    let count = 0;

    function ping() {
      const t0 = Date.now();
      socket.emit('clock:ping', { t0 }, (response) => {
        const t3 = Date.now();
        const roundTrip = t3 - response.clientT0;
        const offset = response.serverT1 - response.clientT0 - roundTrip / 2;
        samples.push({ offset, roundTrip });
        count++;

        if (count < SYNC_SAMPLES) {
          setTimeout(ping, 50);
        } else {
          // Discard highest and lowest roundtrip, average the rest
          samples.sort((a, b) => a.roundTrip - b.roundTrip);
          const trimmed = samples.slice(1, -1);
          clockOffset = trimmed.reduce((sum, s) => sum + s.offset, 0) / trimmed.length;
          window.KrakenClock.offset = clockOffset;
        }
      });
    }

    ping();
  }

  // --- Schedule effect execution at server time ---
  function scheduleEffect(effect) {
    if (!effect.executeAt) {
      Effects.execute(effect);
      return;
    }

    const localExecuteTime = effect.executeAt + clockOffset;
    const delay = localExecuteTime - Date.now();

    if (delay > 0) {
      setTimeout(() => Effects.execute(effect), delay);
    } else {
      Effects.execute(effect);
    }
  }

  // --- Debug overlay (temporary) ---
  const debugEl = document.createElement('div');
  debugEl.style.cssText = 'position:fixed;bottom:8px;left:8px;color:#fff;font:12px monospace;z-index:200;background:rgba(0,0,0,0.7);padding:4px 8px;border-radius:4px;pointer-events:none;';
  document.body.appendChild(debugEl);
  function debug(msg) { debugEl.textContent = msg; }

  // --- Connection ---
  let socket = null;

  function connect() {
    debug('connecting...');
    socket = io('/audience', {
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5000,
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      debug('connected!');
      statusDot.className = 'connected';
      performClockSync(socket);
      // Report torch capability
      window.KrakenTorch.supported = Torch.isSupported();
      socket.emit('capabilities', { torch: window.KrakenTorch.supported });
    });

    socket.on('connect_error', (err) => {
      debug('error: ' + err.message);
    });

    socket.on('disconnect', (reason) => {
      debug('disconnected: ' + reason);
      statusDot.className = 'disconnected';
    });

    socket.on('effect', (effect) => {
      // Belt-and-braces: if standby is active, don't render effects.
      // Server already suppresses broadcast, but a late-joiner race can
      // deliver the current effect in the same tick as a standby payload.
      if (window.Standby && window.Standby.isActive()) return;
      scheduleEffect(effect);
    });

    socket.on('requestTorch', () => {
      if (window.KrakenTorch.supported) return;
      showTorchPrompt();
    });

    socket.on('torch', (data) => {
      window.KrakenTorch.mode = data && data.mode ? data.mode : 'off';
      if (window.Standby) window.Standby.setTorchState(window.KrakenTorch.mode);
      handleTorch(data);
    });

    socket.on('palette', (data) => {
      if (data && data.color) Effects.setPalette(data.color);
    });

    socket.on('stats', (data) => {
      if (!data) return;
      window.KrakenStats.audienceCount = data.audienceCount || 0;
      if (window.Standby) window.Standby.setStats({ audienceCount: window.KrakenStats.audienceCount });
    });

    socket.on('standby', (payload) => {
      if (!window.Standby) return;
      if (payload && payload.active) {
        window.Standby.activate(payload);
      } else {
        window.Standby.deactivate();
      }
      updateCountdownVisibility();
    });

    socket.on('countdown', (data) => {
      if (!data) return;
      window.KrakenCountdown = {
        active: !!data.active,
        endAt: Number(data.endAt) || 0,
        label: typeof data.label === 'string' ? data.label : '',
        bgColor: typeof data.bgColor === 'string' ? data.bgColor : '#000000',
        standbyOnly: !!data.standbyOnly,
      };
      renderCountdown();
    });

    // Re-sync clock periodically
    setInterval(() => {
      if (socket.connected) {
        performClockSync(socket);
      }
    }, SYNC_INTERVAL);
  }

  // --- Torch re-request prompt (operator-triggered) ---
  let torchPromptEl = null;
  function showTorchPrompt() {
    if (torchPromptEl) return;
    torchPromptEl = document.createElement('div');
    torchPromptEl.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.92);color:#ff7a2a;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:300;font:14px monospace;text-align:center;padding:24px;';
    torchPromptEl.innerHTML =
      '<div style="margin-bottom:16px;">[!] TORCH_LINK :: ACCESS_REQUIRED</div>' +
      '<button id="torch-grant-btn" style="background:#ff7a2a;color:#000;border:0;padding:16px 32px;font:bold 16px monospace;cursor:pointer;">&gt; GRANT CAMERA / TORCH</button>' +
      '<div style="margin-top:16px;font-size:11px;opacity:0.7;max-width:280px;">// no video recorded · torch control only<br>// if previously denied, reset site permissions in browser settings</div>' +
      '<button id="torch-dismiss-btn" style="margin-top:20px;background:transparent;color:#666;border:0;font:11px monospace;cursor:pointer;">[ DISMISS ]</button>';
    document.body.appendChild(torchPromptEl);

    document.getElementById('torch-grant-btn').addEventListener('click', async () => {
      const ok = await Torch.init();
      window.KrakenTorch.supported = ok;
      if (socket && socket.connected) {
        socket.emit('capabilities', { torch: ok });
      }
      hideTorchPrompt();
      if (ok && window.KrakenTorch.mode && window.KrakenTorch.mode !== 'off') {
        handleTorch({ mode: window.KrakenTorch.mode });
      }
    });
    document.getElementById('torch-dismiss-btn').addEventListener('click', hideTorchPrompt);
  }
  function hideTorchPrompt() {
    if (torchPromptEl) { torchPromptEl.remove(); torchPromptEl = null; }
  }

  // --- Countdown overlay ---
  const countdownEl = document.getElementById('countdown');
  const countdownLabelEl = document.getElementById('countdown-label');
  const countdownTimeEl = document.getElementById('countdown-time');
  let countdownTickInterval = null;

  function pad(n) { return String(n).padStart(2, '0'); }

  function formatCountdown(ms) {
    if (ms <= 0) return '00:00';
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = s % 60;
    return h > 0 ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
  }

  function countdownShouldShow() {
    const c = window.KrakenCountdown;
    if (!c.active) return false;
    if (c.standbyOnly) {
      return !!(window.Standby && window.Standby.isActive());
    }
    return true;
  }

  function updateCountdownVisibility() {
    if (countdownShouldShow()) {
      renderCountdown();
    } else {
      hideCountdown();
    }
  }

  function tickCountdown() {
    const c = window.KrakenCountdown;
    const serverNow = Date.now() + (window.KrakenClock.offset || 0);
    const remaining = c.endAt - serverNow;
    countdownTimeEl.textContent = formatCountdown(remaining);
    if (remaining <= 0) {
      countdownEl.classList.add('finished');
    } else {
      countdownEl.classList.remove('finished');
    }
  }

  function renderCountdown() {
    if (!countdownShouldShow()) { hideCountdown(); return; }
    const c = window.KrakenCountdown;
    countdownEl.style.backgroundColor = c.bgColor || '#000';
    countdownLabelEl.textContent = c.label || '';
    countdownLabelEl.style.display = c.label ? '' : 'none';
    countdownEl.hidden = false;
    tickCountdown();
    if (!countdownTickInterval) {
      countdownTickInterval = setInterval(tickCountdown, 250);
    }
  }

  function hideCountdown() {
    countdownEl.hidden = true;
    countdownEl.classList.remove('finished');
    if (countdownTickInterval) {
      clearInterval(countdownTickInterval);
      countdownTickInterval = null;
    }
  }

  // --- Torch commands ---
  function handleTorch(data) {
    switch (data.mode) {
      case 'on':
        Torch.on();
        break;
      case 'off':
        Torch.off();
        break;
      case 'flash':
        Torch.flash(data.interval || 500, data.duty || 0.5);
        break;
      case 'strobe':
        Torch.strobe(data.rate || 10);
        break;
      default:
        Torch.off();
    }
  }

  // --- Tap to join ---
  function joinShow() {
    if (overlay.classList.contains('hidden')) return; // already joined
    overlay.classList.add('hidden');

    // Connect first — this is the critical action
    connect();

    // Then try enhancements (never let these block the connection)
    try { WakeLock.requestFullscreen(); } catch (e) {}
    try { WakeLock.request(); } catch (e) {}

    Torch.init().then((ok) => {
      window.KrakenTorch.supported = ok;
      if (socket && socket.connected) {
        socket.emit('capabilities', { torch: ok });
      }
      if (window.Standby) window.Standby.applyPending();
    }).catch(() => {
      if (window.Standby) window.Standby.applyPending();
    });
  }

  overlay.addEventListener('click', joinShow);
})();
