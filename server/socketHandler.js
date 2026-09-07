const { OPERATOR_KEY } = require('./config');
const { setupClockSync } = require('./clockSync');
const effectEngine = require('./effectEngine');

const { LEAD_TIME_MS } = require('./config');

let audienceCount = 0;
let torchCount = 0;
let currentTorch = { mode: 'off' };
let currentPalette = { color: '#ff4a10' };
let currentStandby = { active: false, ticker: [] };
let currentCountdown = { active: false, endAt: 0, label: '', bgColor: '#000000', standbyOnly: false };

function setup(io) {
  const audience = io.of('/audience');
  const operator = io.of('/operator');

  effectEngine.init(audience);

  // --- Audience namespace ---
  audience.on('connection', (socket) => {
    audienceCount++;
    broadcastStats(audience, operator);

    // Send current effect so late joiners sync up.
    // Skip if standby is active — effect will be replayed on deactivate.
    if (!currentStandby.active) {
      socket.emit('effect', {
        ...effectEngine.getCurrentEffect(),
        executeAt: Date.now(),
      });
    }

    // Send current torch, palette, standby, and stats state
    socket.emit('torch', currentTorch);
    socket.emit('palette', currentPalette);
    socket.emit('standby', currentStandby);
    socket.emit('countdown', currentCountdown);
    socket.emit('stats', { audienceCount });

    setupClockSync(socket);

    socket.on('capabilities', (data) => {
      if (data && data.torch) {
        socket.torchCapable = true;
        torchCount++;
        broadcastStats(audience, operator);
      }
    });

    socket.on('disconnect', () => {
      audienceCount--;
      if (socket.torchCapable) torchCount--;
      broadcastStats(audience, operator);
    });
  });

  // --- Operator namespace (authenticated) ---
  operator.use((socket, next) => {
    const key = socket.handshake.auth.key || socket.handshake.query.key;
    if (key === OPERATOR_KEY) {
      return next();
    }
    next(new Error('Unauthorized'));
  });

  operator.on('connection', (socket) => {
    // Send current state
    socket.emit('stats', { audienceCount, torchCount });
    socket.emit('currentEffect', effectEngine.getCurrentEffect());
    socket.emit('torchState', currentTorch);
    socket.emit('paletteState', currentPalette);
    socket.emit('standbyState', currentStandby);
    socket.emit('countdownState', currentCountdown);

    socket.on('trigger', (data) => {
      // When standby is active, still record the effect (so operator
      // state stays in sync) but suppress the audience broadcast —
      // it will be replayed when standby deactivates.
      const shouldBroadcast = !currentStandby.active;
      const result = effectEngine.triggerEffect(data, { broadcast: shouldBroadcast });
      if (result.success) {
        operator.emit('currentEffect', effectEngine.getCurrentEffect());
      }
      socket.emit('triggerResult', result);
    });

    socket.on('torch', (data) => {
      if (data && data.mode) {
        currentTorch = data;
        audience.emit('torch', data);
        operator.emit('torchState', data);
      }
    });

    socket.on('palette', (data) => {
      if (data && typeof data.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.color)) {
        currentPalette = { color: data.color };
        audience.emit('palette', currentPalette);
        operator.emit('paletteState', currentPalette);
      }
    });

    socket.on('requestTorch', () => {
      audience.emit('requestTorch');
    });

    socket.on('countdown', (data) => {
      if (!data || typeof data !== 'object') return;
      const active = !!data.active;
      const endAt = Number(data.endAt) || 0;
      const label = typeof data.label === 'string' ? data.label.slice(0, 120) : '';
      const bgColor = typeof data.bgColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.bgColor)
        ? data.bgColor
        : '#000000';
      const standbyOnly = !!data.standbyOnly;
      currentCountdown = { active, endAt, label, bgColor, standbyOnly };
      audience.emit('countdown', currentCountdown);
      operator.emit('countdownState', currentCountdown);
    });

    socket.on('standby', (data) => {
      if (!data || typeof data.active !== 'boolean') return;
      const wasActive = currentStandby.active;
      const ticker = Array.isArray(data.ticker) ? data.ticker.map(String) : [];
      currentStandby = { active: data.active, ticker };
      audience.emit('standby', currentStandby);
      operator.emit('standbyState', currentStandby);

      // On transition active -> inactive, replay the current effect
      // so audience phones return to whatever was playing.
      if (wasActive && !currentStandby.active) {
        audience.emit('effect', {
          ...effectEngine.getCurrentEffect(),
          executeAt: Date.now() + LEAD_TIME_MS,
        });
      }
    });
  });
}

function broadcastStats(audienceNs, operatorNs) {
  operatorNs.emit('stats', { audienceCount, torchCount });
  audienceNs.emit('stats', { audienceCount });
}

module.exports = { setup };
