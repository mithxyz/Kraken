const EFFECT_TYPES = {
  SOLID: 'solid',
  FLASH: 'flash',
  STROBE: 'strobe',
  FADE: 'fade',
  RAINBOW: 'rainbow',
  ICON: 'icon',
  TEXT: 'text',
  BLACKOUT: 'blackout',
  CLI: 'cli',
  KRAKEN: 'kraken',
  MATRIX: 'matrix',
  GLITCH: 'glitch',
  PARTICLE_SCATTER: 'particle_scatter',
  PULSE_SYNC: 'pulse_sync',
  STATIC_KRAKEN: 'static_kraken',
};

const EFFECT_SCHEMAS = {
  [EFFECT_TYPES.SOLID]: { required: ['color'] },
  [EFFECT_TYPES.FLASH]: { required: ['color'], defaults: { interval: 500, duty: 0.5 } },
  [EFFECT_TYPES.STROBE]: { required: ['color'], defaults: { rate: 10 } },
  [EFFECT_TYPES.FADE]: { required: ['from', 'to'], defaults: { duration: 2000, easing: 'linear' } },
  [EFFECT_TYPES.RAINBOW]: { required: [], defaults: { speed: 2000, saturation: 100, lightness: 50 } },
  [EFFECT_TYPES.ICON]: { required: ['emoji'], defaults: { size: 80, bgColor: '#000000' } },
  [EFFECT_TYPES.TEXT]: { required: ['message'], defaults: { color: '#ffffff', bgColor: '#000000', fontSize: 48 } },
  [EFFECT_TYPES.BLACKOUT]: { required: [], defaults: {} },
  [EFFECT_TYPES.CLI]: {
    required: [],
    defaults: {
      lines: null,
      color: '#ff7a2a',
      bgColor: '#0a0200',
      speed: 28,
      lineDelay: 220,
      prompt: '>',
      loop: true,
    },
  },
  [EFFECT_TYPES.KRAKEN]: {
    required: [],
    defaults: { color: '#ff4a10', bgColor: '#0a0200', rate: 220 },
  },
  [EFFECT_TYPES.MATRIX]: {
    required: [],
    defaults: { color: '#ff7a2a', bgColor: '#000000', fontSize: 16 },
  },
  [EFFECT_TYPES.GLITCH]: {
    required: [],
    defaults: {
      text: 'WRATH OF THE KRAKEN',
      color: '#ff2a00',
      bgColor: '#000000',
    },
  },
  // color is optional — falls back to persistent palette state on audience side.
  [EFFECT_TYPES.PARTICLE_SCATTER]: {
    required: [],
    defaults: { count: 100, bpm: 120, speed: 1.2, lifetime: 1800 },
  },
  [EFFECT_TYPES.PULSE_SYNC]: {
    required: [],
    defaults: { bpm: 120, decayMs: 400, jitterMs: 30, ambient: 0.25 },
  },
  [EFFECT_TYPES.STATIC_KRAKEN]: {
    required: [],
    defaults: {
      krakenColor: '#00ff88',
      noiseFps: 24,
      pulseHz: 0.5,
      pulseMin: 0.6,
      pulseMax: 1.0,
    },
  },
};

function validateEffect(data) {
  if (!data || !data.type) return 'Missing effect type';
  const schema = EFFECT_SCHEMAS[data.type];
  if (!schema) return `Unknown effect type: ${data.type}`;
  const params = data.params || {};
  for (const field of schema.required) {
    if (params[field] === undefined) return `Missing required param: ${field}`;
  }
  return null;
}

function applyDefaults(type, params) {
  const schema = EFFECT_SCHEMAS[type];
  if (!schema) return params;
  return { ...schema.defaults, ...params };
}

// Support both Node.js require and browser <script> import
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { EFFECT_TYPES, EFFECT_SCHEMAS, validateEffect, applyDefaults };
}
