function setupClockSync(socket) {
  socket.on('clock:ping', (data, callback) => {
    if (typeof callback === 'function') {
      callback({ clientT0: data.t0, serverT1: Date.now() });
    }
  });
}

module.exports = { setupClockSync };
