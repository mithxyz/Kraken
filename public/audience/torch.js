const Torch = (() => {
  let track = null;
  let supported = false;
  let ready = false;
  let flashInterval = null;

  async function init() {
    // Torch requires secure context (HTTPS or localhost)
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });

      track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities ? track.getCapabilities() : {};

      if (!capabilities.torch) {
        track.stop();
        track = null;
        return false;
      }

      supported = true;
      ready = true;
      return true;
    } catch (e) {
      return false;
    }
  }

  async function set(on) {
    if (!ready || !track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: on }] });
    } catch (e) {
      // silently fail
    }
  }

  function cleanup() {
    if (flashInterval) { clearInterval(flashInterval); flashInterval = null; }
  }

  async function on() {
    cleanup();
    await set(true);
  }

  async function off() {
    cleanup();
    await set(false);
  }

  function flash(interval, duty) {
    cleanup();
    const onTime = interval * (duty || 0.5);
    let isOn = true;
    set(true);

    flashInterval = setInterval(() => {
      isOn = !isOn;
      set(isOn);
    }, isOn ? onTime : interval - onTime);
  }

  function strobe(rate) {
    cleanup();
    const halfPeriod = Math.max(1000 / rate / 2, 30); // min 30ms for torch
    let isOn = true;
    set(true);

    flashInterval = setInterval(() => {
      isOn = !isOn;
      set(isOn);
    }, halfPeriod);
  }

  function isSupported() { return supported; }
  function isReady() { return ready; }

  function dispose() {
    cleanup();
    if (track) {
      set(false);
      track.stop();
      track = null;
      ready = false;
    }
  }

  return { init, on, off, flash, strobe, cleanup, isSupported, isReady, dispose };
})();
