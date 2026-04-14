const EFFECT_TYPES = {
  SOLID: 'solid',
  FLASH: 'flash',
  STROBE: 'strobe',
  FADE: 'fade',
  RAINBOW: 'rainbow',
  ICON: 'icon',
  TEXT: 'text',
  BLACKOUT: 'blackout',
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
