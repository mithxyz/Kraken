const { OPERATOR_KEY } = require('./config');
const { setupClockSync } = require('./clockSync');
const effectEngine = require('./effectEngine');

let audienceCount = 0;
let torchCount = 0;
let currentTorch = { mode: 'off' };

function setup(io) {
  const audience = io.of('/audience');
  const operator = io.of('/operator');

  effectEngine.init(audience);

  // --- Audience namespace ---
  audience.on('connection', (socket) => {
    audienceCount++;
    broadcastStats(operator);

    // Send current effect so late joiners sync up
    socket.emit('effect', {
      ...effectEngine.getCurrentEffect(),
      executeAt: Date.now(),
    });

    // Send current torch state
    socket.emit('torch', currentTorch);

    setupClockSync(socket);

    socket.on('capabilities', (data) => {
      if (data && data.torch) {
        socket.torchCapable = true;
        torchCount++;
        broadcastStats(operator);
      }
    });

    socket.on('disconnect', () => {
      audienceCount--;
      if (socket.torchCapable) torchCount--;
      broadcastStats(operator);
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

    socket.on('trigger', (data) => {
      const result = effectEngine.triggerEffect(data);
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
  });
}

function broadcastStats(operatorNs) {
  operatorNs.emit('stats', { audienceCount, torchCount });
}

module.exports = { setup };
