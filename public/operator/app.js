(function () {
  // --- DOM refs ---
  const statusBadge = document.getElementById('status-badge');
  const audienceCountEl = document.getElementById('audience-count');
  const colorGrid = document.getElementById('color-grid');
  const paletteGrid = document.getElementById('palette-grid');
  const customColor = document.getElementById('custom-color');
  const sendColorBtn = document.getElementById('send-color');
  const bpmSlider = document.getElementById('bpm-slider');
  const bpmValue = document.getElementById('bpm-value');
  const fadeSlider = document.getElementById('fade-slider');
  const fadeValue = document.getElementById('fade-value');
  const tapTempoBtn = document.getElementById('tap-tempo');
  const textInput = document.getElementById('text-input');
  const sendTextBtn = document.getElementById('send-text');
  const iconGrid = document.getElementById('icon-grid');
  const blackoutBtn = document.getElementById('blackout-btn');
  const previewScreen = document.getElementById('preview-screen');
  const presetGrid = document.getElementById('preset-grid');
  const savePresetBtn = document.getElementById('save-preset');
  const torchCountEl = document.getElementById('torch-count');
  const torchOnBtn = document.getElementById('torch-on');
  const torchOffBtn = document.getElementById('torch-off');
  const torchFlashBtn = document.getElementById('torch-flash');
  const torchStrobeBtn = document.getElementById('torch-strobe');
  const torchRequestBtn = document.getElementById('torch-request');
  const standbyBtn = document.getElementById('btn-standby');
  const standbyBtnLabel = document.getElementById('btn-standby-label');
  const standbyPushBtn = document.getElementById('btn-standby-push');
  const standbyTickerInput = document.getElementById('standby-ticker-input');
  const countdownEndatInput = document.getElementById('countdown-endat');
  const countdownLabelInput = document.getElementById('countdown-label');
  const countdownBgInput = document.getElementById('countdown-bg');
  const countdownStandbyOnlyInput = document.getElementById('countdown-standby-only');
  const countdownStartBtn = document.getElementById('countdown-start');
  const countdownPushBtn = document.getElementById('countdown-push');
  const countdownStopBtn = document.getElementById('countdown-stop');
  const countdownStatEl = document.getElementById('countdown-stat');

  // --- Config ---
  const QUICK_COLORS = [
    '#ff0000', '#ff4400', '#ff8800', '#ffcc00',
    '#ffff00', '#88ff00', '#00ff00', '#00ff88',
    '#00ffff', '#0088ff', '#0000ff', '#4400ff',
    '#8800ff', '#ff00ff', '#ff0088', '#ffffff',
  ];

  const QUICK_ICONS = [
    '\u{1F525}', '\u{2764}\u{FE0F}', '\u{2B50}', '\u{1F389}',
    '\u{1F44F}', '\u{1F64C}', '\u{26A1}', '\u{1F680}',
    '\u{1F3B5}', '\u{1F3B6}', '\u{1F48E}', '\u{1F31F}',
    '\u{1F4A5}', '\u{2728}', '\u{1F308}', '\u{1F47B}',
  ];

  // --- State ---
  let currentColor = '#ff0000';
  let currentEffect = null;
  let currentPaletteColor = '#ff4a10';
  let currentStandbyActive = false;
  let presets = JSON.parse(localStorage.getItem('kraken-presets') || '[]');
  let tapTimes = [];

  // --- Auth ---
  const operatorKey = sessionStorage.getItem('kraken-operator-token') || '';
  if (!operatorKey) {
    window.location.replace('login.html');
    return;
  }

  // --- Socket ---
  const socket = io('/operator', {
    auth: { key: operatorKey },
    reconnection: true,
    reconnectionDelay: 1000,
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    statusBadge.textContent = 'ONLINE';
    statusBadge.classList.add('online');
  });

  socket.on('disconnect', () => {
    statusBadge.textContent = 'OFFLINE';
    statusBadge.classList.remove('online');
  });

  socket.on('connect_error', (err) => {
    if (err.message === 'Unauthorized') {
      sessionStorage.removeItem('kraken-operator-token');
      window.location.replace('login.html');
    }
  });

  socket.on('stats', (data) => {
    audienceCountEl.textContent = data.audienceCount;
    torchCountEl.textContent = data.torchCount || 0;
  });

  socket.on('torchState', (data) => {
    updateTorchButtons(data.mode);
  });

  socket.on('currentEffect', (effect) => {
    currentEffect = effect;
    updatePreview(effect);
  });

  socket.on('paletteState', (data) => {
    if (!data || !data.color) return;
    currentPaletteColor = data.color;
    highlightPaletteSwatch(currentPaletteColor);
  });

  // --- Countdown ---
  let countdownState = { active: false, endAt: 0, label: '', bgColor: '#000000', standbyOnly: false };
  let countdownStatInterval = null;

  function pad(n) { return String(n).padStart(2, '0'); }

  function toLocalInputValue(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function parseLocalInputValue(str) {
    if (!str) return 0;
    const t = new Date(str).getTime();
    return Number.isFinite(t) ? t : 0;
  }

  function formatRemaining(ms) {
    if (ms <= 0) return '00:00';
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = s % 60;
    return h > 0 ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
  }

  function updateCountdownStat() {
    if (!countdownState.active) {
      countdownStatEl.textContent = '// idle';
      return;
    }
    const remaining = countdownState.endAt - Date.now();
    const scope = countdownState.standbyOnly ? 'standby' : 'live';
    countdownStatEl.textContent = `// ${scope} · ${formatRemaining(remaining)}${countdownState.label ? ' · ' + countdownState.label : ''}`;
  }

  function applyCountdownState(state) {
    if (!state) return;
    countdownState = state;
    // Only hydrate inputs if user hasn't touched them this session, or if server has a truthy endAt
    if (state.endAt) countdownEndatInput.value = toLocalInputValue(state.endAt);
    if (state.label && !countdownLabelInput.dataset.touched) countdownLabelInput.value = state.label;
    if (state.bgColor && !countdownBgInput.dataset.touched) countdownBgInput.value = state.bgColor;
    countdownStandbyOnlyInput.checked = !!state.standbyOnly;
    updateCountdownStat();
    if (state.active && !countdownStatInterval) {
      countdownStatInterval = setInterval(updateCountdownStat, 500);
    } else if (!state.active && countdownStatInterval) {
      clearInterval(countdownStatInterval);
      countdownStatInterval = null;
    }
  }

  countdownLabelInput.addEventListener('input', () => { countdownLabelInput.dataset.touched = '1'; });
  countdownBgInput.addEventListener('input', () => { countdownBgInput.dataset.touched = '1'; });

  function readCountdownPayload(active) {
    return {
      active,
      endAt: parseLocalInputValue(countdownEndatInput.value),
      label: countdownLabelInput.value.trim(),
      bgColor: countdownBgInput.value,
      standbyOnly: countdownStandbyOnlyInput.checked,
    };
  }

  countdownStartBtn.addEventListener('click', () => {
    const payload = readCountdownPayload(true);
    if (!payload.endAt || payload.endAt <= Date.now()) {
      alert('Set an end time in the future');
      return;
    }
    socket.emit('countdown', payload);
  });

  countdownPushBtn.addEventListener('click', () => {
    // Push label / bg / standby-only changes without changing active or endAt
    const payload = {
      active: countdownState.active,
      endAt: countdownState.endAt || parseLocalInputValue(countdownEndatInput.value),
      label: countdownLabelInput.value.trim(),
      bgColor: countdownBgInput.value,
      standbyOnly: countdownStandbyOnlyInput.checked,
    };
    socket.emit('countdown', payload);
  });

  countdownStopBtn.addEventListener('click', () => {
    socket.emit('countdown', { active: false, endAt: 0, label: '', bgColor: countdownBgInput.value, standbyOnly: false });
  });

  // Quick relative offsets
  function bumpCountdownEnd(mins) {
    const base = parseLocalInputValue(countdownEndatInput.value);
    const from = base && base > Date.now() ? base : Date.now();
    countdownEndatInput.value = toLocalInputValue(from + mins * 60 * 1000);
  }
  document.getElementById('countdown-plus5').addEventListener('click', () => bumpCountdownEnd(5));
  document.getElementById('countdown-plus15').addEventListener('click', () => bumpCountdownEnd(15));
  document.getElementById('countdown-plus60').addEventListener('click', () => bumpCountdownEnd(60));

  document.querySelectorAll('.countdown-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      countdownLabelInput.value = btn.dataset.msg;
      countdownLabelInput.dataset.touched = '1';
    });
  });

  socket.on('countdownState', applyCountdownState);

  socket.on('standbyState', (state) => {
    if (!state) return;
    currentStandbyActive = !!state.active;
    updateStandbyButton();
    // Only hydrate textarea if the server actually has ticker items
    // AND the user hasn't typed custom ones yet this session.
    if (Array.isArray(state.ticker) && state.ticker.length && !standbyTickerInput.dataset.touched) {
      standbyTickerInput.value = state.ticker.join('\n');
    }
  });

  function updateStandbyButton() {
    standbyBtn.classList.toggle('active', currentStandbyActive);
    standbyBtnLabel.textContent = currentStandbyActive ? 'DEACTIVATE STANDBY' : 'ACTIVATE STANDBY';
  }

  function readTickerLines() {
    return standbyTickerInput.value
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
  }

  standbyTickerInput.addEventListener('input', () => {
    standbyTickerInput.dataset.touched = '1';
  });

  standbyBtn.addEventListener('click', () => {
    socket.emit('standby', {
      active: !currentStandbyActive,
      ticker: readTickerLines(),
    });
  });

  standbyPushBtn.addEventListener('click', () => {
    socket.emit('standby', {
      active: currentStandbyActive,
      ticker: readTickerLines(),
    });
  });

  // --- Send effect ---
  function send(type, params) {
    const data = { type, params };
    socket.emit('trigger', data);
    currentEffect = data;
    updatePreview(data);
  }

  // --- Preview ---
  let previewInterval = null;
  let previewAnimation = null;

  function updatePreview(effect) {
    if (previewInterval) { clearInterval(previewInterval); previewInterval = null; }
    if (previewAnimation) { cancelAnimationFrame(previewAnimation); previewAnimation = null; }
    previewScreen.innerHTML = '';
    previewScreen.style.transition = '';

    if (!effect) { previewScreen.style.backgroundColor = '#000'; return; }

    const p = effect.params || {};

    switch (effect.type) {
      case EFFECT_TYPES.SOLID:
        previewScreen.style.backgroundColor = p.color || '#000';
        break;
      case EFFECT_TYPES.FLASH:
      case EFFECT_TYPES.STROBE: {
        let on = true;
        const rate = effect.type === EFFECT_TYPES.STROBE
          ? Math.max(1000 / (p.rate || 10) / 2, 10)
          : (p.interval || 500) / 2;
        previewScreen.style.backgroundColor = p.color || '#fff';
        previewInterval = setInterval(() => {
          on = !on;
          previewScreen.style.backgroundColor = on ? (p.color || '#fff') : '#000';
        }, rate);
        break;
      }
      case EFFECT_TYPES.RAINBOW: {
        const start = performance.now();
        const speed = p.speed || 2000;
        function anim() {
          const hue = ((performance.now() - start) / speed * 360) % 360;
          previewScreen.style.backgroundColor = `hsl(${hue}, 100%, 50%)`;
          previewAnimation = requestAnimationFrame(anim);
        }
        previewAnimation = requestAnimationFrame(anim);
        break;
      }
      case EFFECT_TYPES.FADE:
        previewScreen.style.backgroundColor = p.from || '#000';
        previewScreen.style.transition = `background-color ${(p.duration || 2000) / 1000}s`;
        requestAnimationFrame(() => {
          previewScreen.style.backgroundColor = p.to || '#fff';
        });
        break;
      case EFFECT_TYPES.ICON:
        previewScreen.style.backgroundColor = p.bgColor || '#000';
        previewScreen.textContent = p.emoji || '';
        break;
      case EFFECT_TYPES.TEXT:
        previewScreen.style.backgroundColor = p.bgColor || '#000';
        previewScreen.style.color = p.color || '#fff';
        previewScreen.style.fontSize = '10px';
        previewScreen.textContent = p.message || '';
        break;
      case EFFECT_TYPES.CLI:
        previewScreen.style.backgroundColor = '#0a0200';
        previewScreen.style.color = p.color || '#ff7a2a';
        previewScreen.style.fontSize = '8px';
        previewScreen.textContent = '> CLI FX';
        break;
      case EFFECT_TYPES.KRAKEN:
        previewScreen.style.backgroundColor = '#0a0200';
        previewScreen.style.color = p.color || '#ff4a10';
        previewScreen.style.fontSize = '9px';
        previewScreen.textContent = '(o o)\n /|||\\';
        break;
      case EFFECT_TYPES.MATRIX:
        previewScreen.style.backgroundColor = '#000';
        previewScreen.style.color = p.color || '#ff7a2a';
        previewScreen.style.fontSize = '8px';
        previewScreen.textContent = 'MATRIX';
        break;
      case EFFECT_TYPES.GLITCH:
        previewScreen.style.backgroundColor = '#000';
        previewScreen.style.color = p.color || '#ff2a00';
        previewScreen.style.fontSize = '8px';
        previewScreen.textContent = 'GLITCH';
        break;
      case EFFECT_TYPES.PARTICLE_SCATTER:
        previewScreen.style.backgroundColor = '#000';
        previewScreen.style.color = currentPaletteColor;
        previewScreen.style.fontSize = '10px';
        previewScreen.textContent = '* * *';
        break;
      case EFFECT_TYPES.PULSE_SYNC:
        previewScreen.style.backgroundColor = currentPaletteColor;
        previewScreen.style.fontSize = '8px';
        previewScreen.textContent = '';
        break;
      case EFFECT_TYPES.STATIC_KRAKEN:
        previewScreen.style.backgroundColor = '#000';
        previewScreen.style.color = '#00ff88';
        previewScreen.style.fontSize = '8px';
        previewScreen.textContent = 'STATIC';
        break;
      case EFFECT_TYPES.BLACKOUT:
      default:
        previewScreen.style.backgroundColor = '#000';
    }

    // Highlight active effect button
    document.querySelectorAll('.btn-effect').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.effect === effect.type);
    });
  }

  // --- Build color grid ---
  QUICK_COLORS.forEach((color) => {
    const btn = document.createElement('button');
    btn.className = 'color-btn';
    btn.style.backgroundColor = color;
    btn.addEventListener('click', () => {
      currentColor = color;
      customColor.value = color;
      send(EFFECT_TYPES.SOLID, { color });
    });
    colorGrid.appendChild(btn);
  });

  // --- Build palette grid (persistent color state, distinct from SOLID triggers) ---
  QUICK_COLORS.forEach((color) => {
    const btn = document.createElement('button');
    btn.className = 'palette-btn';
    btn.dataset.palette = color;
    btn.style.backgroundColor = color;
    btn.title = `Set palette to ${color}`;
    btn.addEventListener('click', () => {
      socket.emit('palette', { color });
    });
    paletteGrid.appendChild(btn);
  });

  function highlightPaletteSwatch(color) {
    document.querySelectorAll('.palette-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.palette === color);
    });
  }

  // Custom color
  sendColorBtn.addEventListener('click', () => {
    currentColor = customColor.value;
    send(EFFECT_TYPES.SOLID, { color: currentColor });
  });

  // --- Effect buttons ---
  document.querySelectorAll('.btn-effect').forEach((btn) => {
    btn.addEventListener('click', () => triggerEffect(btn.dataset.effect));
  });

  function triggerEffect(type) {
    const bpm = parseInt(bpmSlider.value, 10);
    const interval = Math.round(60000 / bpm);
    const fadeDuration = parseFloat(fadeSlider.value) * 1000;
    const inputText = (textInput.value || '').trim();

    switch (type) {
      case 'flash':
        send(EFFECT_TYPES.FLASH, { color: currentColor, interval, duty: 0.5 });
        break;
      case 'strobe':
        send(EFFECT_TYPES.STROBE, { color: currentColor, rate: bpm / 60 * 4 });
        break;
      case 'fade':
        send(EFFECT_TYPES.FADE, { from: currentColor, to: '#000000', duration: fadeDuration });
        break;
      case 'rainbow':
        send(EFFECT_TYPES.RAINBOW, { speed: interval * 4 });
        break;
      case 'cli':
        send(EFFECT_TYPES.CLI, {
          color: currentColor,
          lines: inputText ? inputText.split('\n') : null,
        });
        break;
      case 'kraken':
        send(EFFECT_TYPES.KRAKEN, { color: currentColor });
        break;
      case 'matrix':
        send(EFFECT_TYPES.MATRIX, { color: currentColor });
        break;
      case 'glitch':
        send(EFFECT_TYPES.GLITCH, {
          color: currentColor,
          text: inputText || 'WRATH OF THE KRAKEN',
        });
        break;
      case 'particle_scatter':
        // Palette-driven — no color param; audience uses persistent palette.
        send(EFFECT_TYPES.PARTICLE_SCATTER, { bpm });
        break;
      case 'pulse_sync':
        send(EFFECT_TYPES.PULSE_SYNC, { bpm });
        break;
      case 'static_kraken':
        send(EFFECT_TYPES.STATIC_KRAKEN, {});
        break;
    }
  }

  // --- BPM slider ---
  bpmSlider.addEventListener('input', () => {
    bpmValue.textContent = bpmSlider.value;
  });

  // --- Fade slider ---
  fadeSlider.addEventListener('input', () => {
    fadeValue.textContent = parseFloat(fadeSlider.value).toFixed(1);
  });

  // --- Tap tempo ---
  tapTempoBtn.addEventListener('click', () => {
    const now = Date.now();
    tapTimes.push(now);

    // Keep last 8 taps
    if (tapTimes.length > 8) tapTimes.shift();

    if (tapTimes.length >= 2) {
      const intervals = [];
      for (let i = 1; i < tapTimes.length; i++) {
        intervals.push(tapTimes[i] - tapTimes[i - 1]);
      }
      const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const bpm = Math.round(60000 / avgInterval);
      const clamped = Math.max(30, Math.min(600, bpm));
      bpmSlider.value = clamped;
      bpmValue.textContent = clamped;
    }

    // Reset if gap > 3 seconds
    if (tapTimes.length >= 2) {
      const last = tapTimes[tapTimes.length - 1];
      const prev = tapTimes[tapTimes.length - 2];
      if (last - prev > 3000) {
        tapTimes = [now];
      }
    }
  });

  // --- Icon grid ---
  QUICK_ICONS.forEach((emoji) => {
    const btn = document.createElement('button');
    btn.className = 'icon-btn';
    btn.textContent = emoji;
    btn.addEventListener('click', () => {
      send(EFFECT_TYPES.ICON, { emoji, bgColor: '#000000' });
    });
    iconGrid.appendChild(btn);
  });

  // --- Text ---
  sendTextBtn.addEventListener('click', sendText);
  textInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendText();
  });

  function sendText() {
    const msg = textInput.value.trim();
    if (!msg) return;
    send(EFFECT_TYPES.TEXT, { message: msg, color: currentColor, bgColor: '#000000' });
  }

  // --- Torch ---
  function sendTorch(mode, params) {
    const data = { mode, ...params };
    socket.emit('torch', data);
    updateTorchButtons(mode);
  }

  function updateTorchButtons(mode) {
    [torchOnBtn, torchOffBtn, torchFlashBtn, torchStrobeBtn].forEach(b => b.classList.remove('active'));
    switch (mode) {
      case 'on': torchOnBtn.classList.add('active'); break;
      case 'flash': torchFlashBtn.classList.add('active'); break;
      case 'strobe': torchStrobeBtn.classList.add('active'); break;
      default: torchOffBtn.classList.add('active');
    }
  }

  torchOnBtn.addEventListener('click', () => sendTorch('on'));
  torchOffBtn.addEventListener('click', () => sendTorch('off'));
  torchFlashBtn.addEventListener('click', () => {
    const bpm = parseInt(bpmSlider.value, 10);
    const interval = Math.round(60000 / bpm);
    sendTorch('flash', { interval, duty: 0.5 });
  });
  torchStrobeBtn.addEventListener('click', () => {
    const bpm = parseInt(bpmSlider.value, 10);
    sendTorch('strobe', { rate: bpm / 60 * 4 });
  });
  torchRequestBtn.addEventListener('click', () => {
    socket.emit('requestTorch');
    torchRequestBtn.classList.add('active');
    setTimeout(() => torchRequestBtn.classList.remove('active'), 600);
  });

  // --- Blackout ---
  blackoutBtn.addEventListener('click', () => {
    send(EFFECT_TYPES.BLACKOUT, {});
    sendTorch('off');
  });

  // --- Keyboard shortcuts ---
  document.addEventListener('keydown', (e) => {
    // Don't capture when typing in text inputs
    if (e.target === textInput) return;
    if (e.target === standbyTickerInput) return;

    switch (e.key) {
      case ' ':
        e.preventDefault();
        send(EFFECT_TYPES.BLACKOUT, {});
        break;
      case 'f': case 'F':
        triggerEffect('flash');
        break;
      case 's': case 'S':
        triggerEffect('strobe');
        break;
      case 'd': case 'D':
        triggerEffect('fade');
        break;
      case 'r': case 'R':
        triggerEffect('rainbow');
        break;
      case 'c': case 'C':
        triggerEffect('cli');
        break;
      case 'k': case 'K':
        triggerEffect('kraken');
        break;
      case 'm': case 'M':
        triggerEffect('matrix');
        break;
      case 'g': case 'G':
        triggerEffect('glitch');
        break;
      case 'p': case 'P':
        triggerEffect('particle_scatter');
        break;
      case 'u': case 'U':
        triggerEffect('pulse_sync');
        break;
      case 'n': case 'N':
        triggerEffect('static_kraken');
        break;
      case 'b': case 'B':
        standbyBtn.click();
        break;
      case 't': case 'T':
        tapTempoBtn.click();
        break;
      case 'l': case 'L':
        // Toggle torch
        if (torchOnBtn.classList.contains('active')) {
          sendTorch('off');
        } else {
          sendTorch('on');
        }
        break;
      // Number keys 1-9 for quick color presets
      default:
        if (e.key >= '1' && e.key <= '9') {
          const idx = parseInt(e.key, 10) - 1;
          if (idx < QUICK_COLORS.length) {
            currentColor = QUICK_COLORS[idx];
            customColor.value = currentColor;
            send(EFFECT_TYPES.SOLID, { color: currentColor });
          }
        }
    }
  });

  // --- Presets ---
  function renderPresets() {
    presetGrid.innerHTML = '';
    presets.forEach((preset, i) => {
      const btn = document.createElement('button');
      btn.className = 'preset-btn';

      const label = preset.name || `${preset.type}`;
      btn.innerHTML = `${label}<span class="preset-delete">&times;</span>`;

      if (preset.params && preset.params.color) {
        btn.style.borderLeftWidth = '4px';
        btn.style.borderLeftColor = preset.params.color;
      }

      btn.addEventListener('click', (e) => {
        if (e.target.classList.contains('preset-delete')) {
          presets.splice(i, 1);
          localStorage.setItem('kraken-presets', JSON.stringify(presets));
          renderPresets();
          return;
        }
        send(preset.type, preset.params);
      });

      presetGrid.appendChild(btn);
    });
  }

  savePresetBtn.addEventListener('click', () => {
    if (!currentEffect) return;
    const name = prompt('Preset name:');
    if (!name) return;
    presets.push({ name, type: currentEffect.type, params: currentEffect.params });
    localStorage.setItem('kraken-presets', JSON.stringify(presets));
    renderPresets();
  });

  renderPresets();
})();
