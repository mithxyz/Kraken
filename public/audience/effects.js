const Effects = (() => {
  const screen = document.getElementById('screen');
  let activeInterval = null;
  let activeTimeout = null;
  let activeAnimation = null;
  // Persistent palette state — updated by server 'palette' messages.
  // New effects (particle_scatter / pulse_sync / static_kraken) read
  // this when params.color is not supplied.
  let currentPalette = '#ff4a10';

  function cleanup() {
    if (activeInterval) { clearInterval(activeInterval); activeInterval = null; }
    if (activeTimeout) { clearTimeout(activeTimeout); activeTimeout = null; }
    if (activeAnimation) { cancelAnimationFrame(activeAnimation); activeAnimation = null; }
    screen.innerHTML = '';
    screen.style.transition = '';
    screen.style.color = '';
    screen.style.fontSize = '';
  }

  function solid(params) {
    cleanup();
    screen.style.backgroundColor = params.color;
  }

  function flash(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.FLASH].defaults, ...params };
    const onTime = p.interval * p.duty;
    const offTime = p.interval - onTime;
    let on = true;

    screen.style.backgroundColor = p.color;
    activeInterval = setInterval(() => {
      on = !on;
      screen.style.backgroundColor = on ? p.color : '#000000';
    }, on ? onTime : offTime);
  }

  function strobe(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.STROBE].defaults, ...params };
    const interval = Math.max(1000 / p.rate / 2, 10); // half-period, min 10ms
    let on = true;

    screen.style.backgroundColor = p.color;
    activeInterval = setInterval(() => {
      on = !on;
      screen.style.backgroundColor = on ? p.color : '#000000';
    }, interval);
  }

  function fade(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.FADE].defaults, ...params };
    const startTime = performance.now();

    screen.style.backgroundColor = p.from;

    const fromRGB = hexToRGB(p.from);
    const toRGB = hexToRGB(p.to);

    function animate() {
      const elapsed = performance.now() - startTime;
      const t = Math.min(elapsed / p.duration, 1);
      const eased = p.easing === 'ease' ? easeInOut(t) : t;

      const r = Math.round(fromRGB.r + (toRGB.r - fromRGB.r) * eased);
      const g = Math.round(fromRGB.g + (toRGB.g - fromRGB.g) * eased);
      const b = Math.round(fromRGB.b + (toRGB.b - fromRGB.b) * eased);

      screen.style.backgroundColor = `rgb(${r},${g},${b})`;

      if (t < 1) {
        activeAnimation = requestAnimationFrame(animate);
      }
    }

    activeAnimation = requestAnimationFrame(animate);
  }

  function rainbow(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.RAINBOW].defaults, ...params };
    const startTime = performance.now();

    function animate() {
      const elapsed = performance.now() - startTime;
      const hue = (elapsed / p.speed * 360) % 360;
      screen.style.backgroundColor = `hsl(${hue}, ${p.saturation}%, ${p.lightness}%)`;
      activeAnimation = requestAnimationFrame(animate);
    }

    activeAnimation = requestAnimationFrame(animate);
  }

  function icon(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.ICON].defaults, ...params };
    screen.style.backgroundColor = p.bgColor;
    const el = document.createElement('div');
    el.className = 'icon';
    el.style.fontSize = `${p.size}vmin`;
    el.textContent = p.emoji;
    screen.appendChild(el);
  }

  function text(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.TEXT].defaults, ...params };
    screen.style.backgroundColor = p.bgColor;
    const el = document.createElement('div');
    el.className = 'text';
    el.style.color = p.color;
    el.style.fontSize = `${p.fontSize}px`;
    el.textContent = p.message;
    screen.appendChild(el);
  }

  function blackout() {
    cleanup();
    screen.style.backgroundColor = '#000000';
  }

  // ---------- CLI: scrolling typewriter ----------
  const CLI_DEFAULT_LINES = [
    '> initializing wrath_protocol',
    '> payload :: wrath_of_the_kraken.krk',
    '> tentacles deployed [OK]',
    '> lumen field ARMED',
    '> sync :: the_dome.sydney',
    '> awaken the kraken_',
  ];

  function cli(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.CLI].defaults, ...params };
    screen.style.backgroundColor = p.bgColor;

    const pre = document.createElement('pre');
    pre.className = 'fx-cli';
    pre.style.color = p.color;
    pre.style.textShadow = `0 0 10px ${p.color}, 0 0 20px ${p.color}`;
    screen.appendChild(pre);

    let lines = (Array.isArray(p.lines) && p.lines.length) ? p.lines.slice() : CLI_DEFAULT_LINES.slice();
    // If a single string was sent via lines, split it
    if (typeof p.lines === 'string') lines = p.lines.split('\n');
    lines = lines.map((l) => (l.startsWith(p.prompt) ? l : `${p.prompt} ${l}`));

    let li = 0, ci = 0;
    let buf = '';

    function step() {
      if (li >= lines.length) {
        if (p.loop) {
          activeTimeout = setTimeout(() => {
            buf = ''; li = 0; ci = 0;
            pre.textContent = '';
            step();
          }, 1400);
        } else {
          pre.textContent = buf;
        }
        return;
      }
      const line = lines[li];
      if (ci === 0 && li > 0) buf += '\n';
      buf += line[ci++];
      pre.textContent = buf + '_';
      if (ci >= line.length) {
        li++; ci = 0;
        activeTimeout = setTimeout(step, p.lineDelay);
      } else {
        activeTimeout = setTimeout(step, p.speed + Math.random() * 20);
      }
    }
    step();
  }

  // ---------- KRAKEN: animated braille ASCII ----------
  function kraken(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.KRAKEN].defaults, ...params };
    screen.style.backgroundColor = p.bgColor;

    const wrap = document.createElement('div');
    wrap.className = 'kraken-art-wrap full';

    const pre = document.createElement('pre');
    pre.className = 'kraken-art';
    pre.textContent = window.KRAKEN_ART || '';
    pre.style.color = p.color;

    wrap.appendChild(pre);
    screen.appendChild(wrap);
  }

  // ---------- MATRIX: rain ----------
  function matrix(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.MATRIX].defaults, ...params };
    screen.style.backgroundColor = p.bgColor;

    const canvas = document.createElement('canvas');
    canvas.className = 'fx-matrix';
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    screen.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const fs = p.fontSize;
    const cols = Math.floor(w / fs);
    const drops = new Array(cols).fill(0).map(() => Math.random() * -h);
    const chars = 'ｦｱｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎKRAKENHYPERDOME0123456789';

    function draw() {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.09)';
      ctx.fillRect(0, 0, w, h);
      ctx.font = `${fs}px ui-monospace, Menlo, Consolas, monospace`;
      ctx.fillStyle = p.color;
      for (let i = 0; i < cols; i++) {
        const ch = chars[Math.floor(Math.random() * chars.length)];
        ctx.fillText(ch, i * fs, drops[i]);
        if (drops[i] > h && Math.random() > 0.975) drops[i] = 0;
        drops[i] += fs;
      }
      activeAnimation = requestAnimationFrame(draw);
    }
    draw();
  }

  // ---------- BPM tick helper ----------
  // Client-local metronome driven by params.bpm + clock-sync offset.
  // Convention (matches scheduleEffect in app.js): KrakenClock.offset = server - local,
  // so serverNow = Date.now() + offset.
  // phaseMs is rolled ONCE per effect activation (not per frame) so each device
  // has a persistent ±jitter offset that feels organic rather than mechanical.
  function createBpmTracker({ bpm, jitterMs = 0, epoch = 0 }) {
    const phaseMs = jitterMs > 0 ? (Math.random() * 2 - 1) * jitterMs : 0;
    const periodMs = 60000 / Math.max(bpm, 1);
    let lastIdx = Number.NEGATIVE_INFINITY;
    return function check() {
      const serverNow = Date.now() + (window.KrakenClock?.offset || 0);
      const idx = Math.floor((serverNow - epoch - phaseMs) / periodMs);
      if (idx !== lastIdx) { lastIdx = idx; return true; }
      return false;
    };
  }

  function resolveColor(params) {
    return (params && params.color) || currentPalette;
  }

  // ---------- PARTICLE_SCATTER: radial particle field, bursts on BPM ----------
  function particleScatter(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.PARTICLE_SCATTER].defaults, ...params };
    screen.style.backgroundColor = '#000';

    const canvas = document.createElement('canvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    canvas.style.display = 'block';
    screen.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const cx = w / 2, cy = h / 2;
    const count = Math.max(20, Math.min(200, p.count | 0));
    // Fixed-size pool — reused, never push/splice.
    const particles = new Array(count);
    for (let i = 0; i < count; i++) {
      particles[i] = { x: cx, y: cy, vx: 0, vy: 0, life: 0, alive: false };
    }

    const tracker = createBpmTracker({ bpm: p.bpm, epoch: 0 });
    let lastFrame = performance.now();

    function spawnBurst() {
      const burstN = Math.ceil(count / 3);
      let spawned = 0;
      for (let i = 0; i < count && spawned < burstN; i++) {
        const part = particles[i];
        if (part.alive) continue;
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.5 + Math.random() * 1.5) * p.speed;
        part.x = cx; part.y = cy;
        part.vx = Math.cos(angle) * speed * 60; // px/sec
        part.vy = Math.sin(angle) * speed * 60;
        part.life = 0;
        part.alive = true;
        spawned++;
      }
    }

    // Always burst on first frame too so the effect shows immediately.
    spawnBurst();

    function draw() {
      const now = performance.now();
      const dt = (now - lastFrame) / 1000;
      lastFrame = now;

      // Fade trail
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, 0, w, h);

      if (tracker()) spawnBurst();

      const color = resolveColor(params);
      ctx.fillStyle = color;
      for (let i = 0; i < count; i++) {
        const part = particles[i];
        if (!part.alive) continue;
        part.x += part.vx * dt;
        part.y += part.vy * dt;
        part.life += dt * 1000;
        const t = part.life / p.lifetime;
        if (t >= 1 || part.x < -20 || part.x > w + 20 || part.y < -20 || part.y > h + 20) {
          part.alive = false;
          continue;
        }
        const alpha = 1 - t;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(part.x, part.y, 3 + (1 - t) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      activeAnimation = requestAnimationFrame(draw);
    }
    activeAnimation = requestAnimationFrame(draw);
  }

  // ---------- PULSE_SYNC: full-screen pulse locked to BPM ----------
  function pulseSync(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.PULSE_SYNC].defaults, ...params };
    screen.style.backgroundColor = '#000';

    const canvas = document.createElement('canvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    canvas.style.display = 'block';
    screen.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const tracker = createBpmTracker({ bpm: p.bpm, jitterMs: p.jitterMs, epoch: 0 });
    const tau = Math.max(p.decayMs / 3, 30);
    const ambient = Math.max(0, Math.min(1, p.ambient));
    let amp = ambient;
    let lastFrame = performance.now();

    function draw() {
      const now = performance.now();
      const dt = now - lastFrame;
      lastFrame = now;

      if (tracker()) amp = 1;
      // Exponential decay toward ambient. Pulses at very high BPM may
      // overlap with the previous decay — looks fine, don't clamp.
      amp = ambient + (amp - ambient) * Math.exp(-dt / tau);

      const color = resolveColor(params);
      const { r, g, b } = hexToRGB(color);
      ctx.fillStyle = `rgba(${r},${g},${b},${amp.toFixed(4)})`;
      ctx.fillRect(0, 0, w, h);

      activeAnimation = requestAnimationFrame(draw);
    }
    activeAnimation = requestAnimationFrame(draw);
  }

  // ---------- STATIC_KRAKEN: TV noise + the braille kraken art ----------
  // Reuses window.KRAKEN_ART (from krakenArt.js) as the centerpiece — same
  // art used by the boot hero and the KRAKEN effect, so the "good" kraken
  // appears everywhere consistently. Two layers:
  //   - bottom: downsampled noise canvas (TV static, greenish)
  //   - top:    DOM <pre> with .kraken-art class, inherits existing
  //             breathe/reveal animations from style.css
  function staticKraken(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.STATIC_KRAKEN].defaults, ...params };
    screen.style.backgroundColor = '#000';

    // --- noise canvas (background) ---
    const canvas = document.createElement('canvas');
    canvas.className = 'fx-static-noise';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    screen.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = false;

    // Downsampled noise canvas — per-pixel ImageData at 320x180 is ~90%
    // cheaper than native resolution and renders more TV-like when upscaled.
    const nw = 320, nh = 180;
    const noise = document.createElement('canvas');
    noise.width = nw; noise.height = nh;
    const nctx = noise.getContext('2d');
    const imageData = nctx.createImageData(nw, nh);
    const pixels = imageData.data;

    // --- kraken art (foreground DOM) ---
    const wrap = document.createElement('div');
    wrap.className = 'kraken-art-wrap full fx-static-kraken-wrap';
    const pre = document.createElement('pre');
    pre.className = 'kraken-art';
    pre.textContent = window.KRAKEN_ART || '';
    pre.style.color = p.krakenColor;
    pre.style.filter = `drop-shadow(0 0 14px ${p.krakenColor}) drop-shadow(0 0 28px ${p.krakenColor})`;
    wrap.appendChild(pre);
    screen.appendChild(wrap);

    const noiseIntervalMs = 1000 / Math.max(p.noiseFps, 1);
    let lastNoiseT = 0;
    const startT = performance.now();

    function draw() {
      const now = performance.now();

      // Noise: throttled to noiseFps (default 24).
      if (now - lastNoiseT >= noiseIntervalMs) {
        lastNoiseT = now;
        for (let i = 0; i < pixels.length; i += 4) {
          pixels[i]     = 0;
          pixels[i + 1] = 80 + (Math.random() * 120) | 0;
          pixels[i + 2] = 40 + (Math.random() * 60)  | 0;
          pixels[i + 3] = 255;
        }
        nctx.putImageData(imageData, 0, 0);
        ctx.drawImage(noise, 0, 0, w, h);
      }

      // Kraken pulse (opacity sine at pulseHz).
      const t = (now - startT) / 1000;
      const phase = 0.5 + 0.5 * Math.sin(2 * Math.PI * p.pulseHz * t);
      pre.style.opacity = (p.pulseMin + (p.pulseMax - p.pulseMin) * phase).toFixed(3);

      activeAnimation = requestAnimationFrame(draw);
    }
    activeAnimation = requestAnimationFrame(draw);
  }

  // ---------- GLITCH: chromatic shift text ----------
  function glitch(params) {
    cleanup();
    const p = { ...EFFECT_SCHEMAS[EFFECT_TYPES.GLITCH].defaults, ...params };
    screen.style.backgroundColor = p.bgColor;

    const wrap = document.createElement('div');
    wrap.className = 'fx-glitch';
    wrap.setAttribute('data-text', p.text);
    wrap.textContent = p.text;
    wrap.style.color = p.color;
    wrap.style.setProperty('--fx-glitch-color', p.color);
    screen.appendChild(wrap);
  }

  // --- Helpers ---
  function hexToRGB(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  const handlers = {
    [EFFECT_TYPES.SOLID]: solid,
    [EFFECT_TYPES.FLASH]: flash,
    [EFFECT_TYPES.STROBE]: strobe,
    [EFFECT_TYPES.FADE]: fade,
    [EFFECT_TYPES.RAINBOW]: rainbow,
    [EFFECT_TYPES.ICON]: icon,
    [EFFECT_TYPES.TEXT]: text,
    [EFFECT_TYPES.BLACKOUT]: blackout,
    [EFFECT_TYPES.CLI]: cli,
    [EFFECT_TYPES.KRAKEN]: kraken,
    [EFFECT_TYPES.MATRIX]: matrix,
    [EFFECT_TYPES.GLITCH]: glitch,
    [EFFECT_TYPES.PARTICLE_SCATTER]: particleScatter,
    [EFFECT_TYPES.PULSE_SYNC]: pulseSync,
    [EFFECT_TYPES.STATIC_KRAKEN]: staticKraken,
  };

  function execute(effect) {
    const handler = handlers[effect.type];
    if (handler) {
      handler(effect.params || {});
    }
  }

  function setPalette(color) {
    if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)) {
      currentPalette = color;
    }
  }
  function getPalette() { return currentPalette; }

  return { execute, setPalette, getPalette };
})();
