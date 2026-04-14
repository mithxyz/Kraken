(function () {
  const overlay = document.getElementById('overlay');
  const statusDot = document.getElementById('status-dot');

  // --- Clock Sync ---
  let clockOffset = 0;
  const SYNC_SAMPLES = 5;
  const SYNC_INTERVAL = 30000;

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
      socket.emit('capabilities', { torch: Torch.isSupported() });
    });

    socket.on('connect_error', (err) => {
      debug('error: ' + err.message);
    });

    socket.on('disconnect', (reason) => {
      debug('disconnected: ' + reason);
      statusDot.className = 'disconnected';
    });

    socket.on('effect', (effect) => {
      scheduleEffect(effect);
    });

    socket.on('torch', (data) => {
      handleTorch(data);
    });

    // Re-sync clock periodically
    setInterval(() => {
      if (socket.connected) {
        performClockSync(socket);
      }
    }, SYNC_INTERVAL);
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
      if (socket && socket.connected) {
        socket.emit('capabilities', { torch: ok });
      }
    }).catch(() => {});
  }

  overlay.addEventListener('click', joinShow);
})();
