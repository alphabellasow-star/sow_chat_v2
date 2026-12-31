// Pure Web Audio API ringtones & message chimes (offline-ready, no external MP3 required)

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function createCompressedOutput(ctx: AudioContext): AudioNode {
  try {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;
    comp.connect(ctx.destination);
    return comp;
  } catch {
    return ctx.destination;
  }
}

function playBellNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  volume: number
) {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();

  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, startTime);

  // Warm upper harmonic makes it cut clearly through small phone speakers
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, startTime);

  const hGain = ctx.createGain();
  hGain.gain.setValueAtTime(0.32, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.018);
  gain.gain.exponentialRampToValueAtTime(volume * 0.55, startTime + duration * 0.45);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc1.connect(gain);
  osc2.connect(hGain);
  hGain.connect(gain);
  gain.connect(dest);

  osc1.start(startTime);
  osc2.start(startTime);
  osc1.stop(startTime + duration + 0.03);
  osc2.stop(startTime + duration + 0.03);
}

function playIncomingPhrase(ctx: AudioContext, dest: AudioNode) {
  const now = ctx.currentTime + 0.02;
  // Bright, recognizable smartphone melody (two crisp ascending bars)
  const notes: Array<[number, number, number]> = [
    [523.25, 0.0, 0.22], // C5
    [659.25, 0.16, 0.22], // E5
    [783.99, 0.32, 0.24], // G5
    [1046.5, 0.48, 0.42], // C6
    [783.99, 0.98, 0.22], // G5
    [880.0, 1.14, 0.22], // A5
    [1046.5, 1.3, 0.52], // C6
  ];
  for (const [freq, offset, dur] of notes) {
    playBellNote(ctx, dest, freq, now + offset, dur, 0.32);
  }
}

/**
 * Starts a loud, clear, looping incoming call ringtone with Android vibration.
 * Returns a stop() function to halt audio and vibration immediately.
 */
export function startIncomingRingtone(): () => void {
  let stopped = false;
  let ctx: AudioContext | null = null;
  let dest: AudioNode | null = null;
  let timerId: number | null = null;

  const ensureCtx = () => {
    if (stopped) return null;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    if (!ctx || ctx.state === 'closed') {
      ctx = new Ctor();
      dest = createCompressedOutput(ctx);
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    return ctx;
  };

  const triggerRing = () => {
    if (stopped) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([500, 220, 500, 220, 500]);
      }
    } catch {
      // Ignore vibration restrictions
    }
    try {
      const c = ensureCtx();
      if (c && dest) {
        playIncomingPhrase(c, dest);
      }
    } catch {
      // Ignore autoplay errors until first user gesture
    }
  };

  // Retry resuming AudioContext on first user interaction if blocked initially
  const onGesture = () => {
    if (stopped) return;
    try {
      const c = ensureCtx();
      if (c && c.state === 'suspended') {
        void c.resume().catch(() => undefined);
      }
    } catch {
      // Ignore
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('touchstart', onGesture, { passive: true });
  }

  triggerRing();
  if (typeof window !== 'undefined') {
    timerId = window.setInterval(triggerRing, 2500);
  }

  return () => {
    stopped = true;
    if (timerId !== null && typeof window !== 'undefined') {
      window.clearInterval(timerId);
      timerId = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('touchstart', onGesture);
    }
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(0);
      }
    } catch {
      // Ignore
    }
    if (ctx) {
      void ctx.close().catch(() => undefined);
      ctx = null;
      dest = null;
    }
  };
}

/**
 * Starts a subtle, classic dual-tone ringback sound while waiting for callee to answer.
 */
export function startOutgoingRingback(): () => void {
  let stopped = false;
  let ctx: AudioContext | null = null;
  let timerId: number | null = null;

  const playTone = () => {
    if (stopped) return;
    try {
      const Ctor = getAudioContextCtor();
      if (!Ctor) return;
      if (!ctx || ctx.state === 'closed') {
        ctx = new Ctor();
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
      const now = ctx.currentTime + 0.02;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const gain = ctx.createGain();
      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.value = 440;
      o2.frequency.value = 480;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.04);
      gain.gain.setValueAtTime(0.08, now + 0.92);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.02);

      o1.connect(gain);
      o2.connect(gain);
      gain.connect(ctx.destination);
      o1.start(now);
      o2.start(now);
      o1.stop(now + 1.05);
      o2.stop(now + 1.05);
    } catch {
      // Ignore autoplay restriction
    }
  };

  playTone();
  if (typeof window !== 'undefined') {
    timerId = window.setInterval(playTone, 3200);
  }

  return () => {
    stopped = true;
    if (timerId !== null && typeof window !== 'undefined') {
      window.clearInterval(timerId);
      timerId = null;
    }
    if (ctx) {
      void ctx.close().catch(() => undefined);
      ctx = null;
    }
  };
}

/**
 * Plays a single crisp two-note chime when a new message or voice note arrives.
 */
export function playMessageChime(): void {
  try {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return;
    const ctx = new Ctor();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    const dest = createCompressedOutput(ctx);
    const now = ctx.currentTime + 0.01;
    playBellNote(ctx, dest, 587.33, now, 0.16, 0.2); // D5
    playBellNote(ctx, dest, 880.0, now + 0.11, 0.24, 0.22); // A5
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Ignore autoplay errors
  }
}

/**
 * Plays one full ringtone phrase for testing in Settings.
 */
export function previewRingtoneOnce(): void {
  const stop = startIncomingRingtone();
  if (typeof window !== 'undefined') {
    window.setTimeout(stop, 2000);
  }
}
