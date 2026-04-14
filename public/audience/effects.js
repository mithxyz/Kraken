const Effects = (() => {
  const screen = document.getElementById('screen');
  let activeInterval = null;
  let activeAnimation = null;

  function cleanup() {
    if (activeInterval) { clearInterval(activeInterval); activeInterval = null; }
    if (activeAnimation) { cancelAnimationFrame(activeAnimation); activeAnimation = null; }
    screen.innerHTML = '';
    screen.style.transition = '';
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
  };

  function execute(effect) {
    const handler = handlers[effect.type];
    if (handler) {
      handler(effect.params || {});
    }
  }

  return { execute };
})();
