const { LEAD_TIME_MS } = require('./config');
const { EFFECT_TYPES, validateEffect } = require('../shared/effectTypes');

let currentEffect = { type: EFFECT_TYPES.BLACKOUT, params: {} };
let audienceNamespace = null;

function init(audienceNs) {
  audienceNamespace = audienceNs;
}

function getCurrentEffect() {
  return currentEffect;
}

function triggerEffect(effectData, { broadcast = true } = {}) {
  const error = validateEffect(effectData);
  if (error) {
    return { success: false, error };
  }

  const executeAt = Date.now() + LEAD_TIME_MS;
  currentEffect = {
    type: effectData.type,
    params: effectData.params || {},
  };

  const message = { ...currentEffect, executeAt };

  if (broadcast && audienceNamespace) {
    audienceNamespace.emit('effect', message);
  }

  return { success: true, effect: message };
}

module.exports = { init, getCurrentEffect, triggerEffect };
