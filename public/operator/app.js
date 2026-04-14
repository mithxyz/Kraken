(function () {
  // --- DOM refs ---
  const statusBadge = document.getElementById('status-badge');
  const audienceCountEl = document.getElementById('audience-count');
  const colorGrid = document.getElementById('color-grid');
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
  let presets = JSON.parse(localStorage.getItem('kraken-presets') || '[]');
  let tapTimes = [];

  // --- Auth ---
  const params = new URLSearchParams(window.location.search);
  const operatorKey = params.get('key') || '';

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
      statusBadge.textContent = 'BAD KEY';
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

  // --- Blackout ---
  blackoutBtn.addEventListener('click', () => {
    send(EFFECT_TYPES.BLACKOUT, {});
    sendTorch('off');
  });

  // --- Keyboard shortcuts ---
  document.addEventListener('keydown', (e) => {
    // Don't capture when typing in text input
    if (e.target === textInput) return;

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
