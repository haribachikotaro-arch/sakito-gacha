export type SoundName =
  | "charge" | "burst" | "pull" | "tension" | "latch"
  | "toss" | "coin" | "metal" | "click" | "crank" | "impact"
  | "detent" | "eject" | "tray" | "shakeLight" | "shake" | "open"
  | "rare" | "miss" | "win" | "result";

export interface SoundSettings {
  enabled: () => boolean;
  volume: () => number;
}

// A shared graph keeps mute and volume changes consistent across cues.
export function createGachaAudio(settings: SoundSettings) {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  let previousSessionType: string | undefined;

  function audio(): AudioContext | null {
    if (!settings.enabled()) return null;
    try {
      if (!context || !master) {
        const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextConstructor) return null;
        context = new AudioContextConstructor();
        master = context.createGain();
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.knee.value = 18;
        compressor.ratio.value = 3.2;
        compressor.attack.value = .004;
        compressor.release.value = .18;
        const room = context.createConvolver();
        const tail = context.createGain();
        const impulseLength = Math.floor(context.sampleRate * .24);
        const impulse = context.createBuffer(1, impulseLength, context.sampleRate);
        const samples = impulse.getChannelData(0);
        for (let index = 0; index < impulseLength; index += 1) {
          const t = index / impulseLength;
          samples[index] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.8);
        }
        room.buffer = impulse;
        tail.gain.value = .12;
        master.connect(compressor);
        master.connect(room);
        room.connect(tail);
        tail.connect(compressor);
        compressor.connect(context.destination);
      }
      if (!context || !master) return null;
      update();
      return context;
    } catch {
      return null;
    }
  }

  function update() {
    const audible = settings.enabled() && settings.volume() > 0;
    if (master) master.gain.value = audible ? settings.volume() / 100 * .18 : 0;
    if (!audible) restoreSession();
  }

  function restoreSession() {
    if (!session || previousSessionType === undefined) return;
    session.type = previousSessionType;
    previousSessionType = undefined;
  }

  function unlock() {
    if (!settings.enabled() || settings.volume() <= 0) return;
    if (session && session.type !== "playback") {
      // iOS treats Web Audio as ambient audio by default, which is muted by Silent Mode.
      previousSessionType ??= session.type;
      session.type = "playback";
    }
    const ctx = audio();
    if (!ctx) {
      restoreSession();
      return;
    }
    if (ctx.state !== "running") {
      // Start a source during the gesture as well as resuming the context.
      const source = ctx.createBufferSource();
      source.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      source.connect(ctx.destination);
      source.onended = () => source.disconnect();
      source.start();
    }
    void ctx.resume().catch(() => {});
  }

  function tone(freq: number, duration = .1, offset = 0, type: OscillatorType = "triangle", power = .45) {
    const ctx = audio();
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const time = ctx.currentTime + offset;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(.001, time);
    gain.gain.exponentialRampToValueAtTime(power, time + .008);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(time);
    osc.stop(time + duration + .03);
  }

  function sweep(from: number, to: number, duration: number, offset = 0, type: OscillatorType = "sine", power = .18) {
    const ctx = audio();
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const time = ctx.currentTime + offset;
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.linearRampToValueAtTime(to, time + duration);
    gain.gain.setValueAtTime(.001, time);
    gain.gain.exponentialRampToValueAtTime(power, time + .012);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(time);
    osc.stop(time + duration + .03);
  }

  function noise(duration: number, offset = 0, power = .14, filterType: BiquadFilterType = "lowpass", cutoff = 1800) {
    const ctx = audio();
    if (!ctx || !master) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) {
      samples[index] = (Math.random() * 2 - 1) * (1 - index / length * .34);
    }
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const time = ctx.currentTime + offset;
    source.buffer = buffer;
    filter.type = filterType;
    filter.frequency.setValueAtTime(cutoff, time);
    gain.gain.setValueAtTime(.001, time);
    gain.gain.exponentialRampToValueAtTime(power, time + .006);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(time);
    source.stop(time + duration + .025);
  }

  function startCharge(duration: number) {
    const ctx = audio();
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const attackEnd = now + duration * .12;
    const end = now + duration;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(145, now);
    oscillator.frequency.exponentialRampToValueAtTime(560, end);
    envelope.gain.setValueAtTime(.001, now);
    envelope.gain.linearRampToValueAtTime(.13, attackEnd);
    envelope.gain.linearRampToValueAtTime(.19, end);
    envelope.gain.linearRampToValueAtTime(0, end + .04);
    oscillator.connect(envelope).connect(master);
    oscillator.start(now);
    oscillator.stop(end + .04);
    return () => {
      const time = ctx.currentTime;
      if (time >= end) return;
      const level = time < attackEnd
        ? .001 + .129 * (time - now) / (attackEnd - now)
        : .13 + .06 * (time - attackEnd) / (end - attackEnd);
      envelope.gain.cancelScheduledValues(time);
      envelope.gain.setValueAtTime(level, time);
      envelope.gain.linearRampToValueAtTime(0, time + .03);
      oscillator.stop(time + .03);
    };
  }

  function chargePulse(strength: number) {
    const duration = .23 - strength * .11;
    const pitch = 310 + strength * 230;
    sweep(pitch, pitch * 1.8, duration, 0, "sine", .16 + strength * .09);
    noise(duration, 0, .07 + strength * .04, "bandpass", 980 + strength * 950);
  }

  function play(name: SoundName, durationMs?: number) {
    if (name === "charge") {
      sweep(90, 260, .48, 0, "sawtooth", .14);
      noise(.2, .02, .12, "lowpass", 460);
    }
    if (name === "burst") {
      noise(.38, 0, .2, "highpass", 2300);
      sweep(240, 1050, .42, 0, "sine", .2);
      [784, 1047, 1568].forEach((freq, i) => tone(freq, .32, .06 + i * .07, "sine", .35));
    }
    if (name === "pull") {
      sweep(310, 115, .18, 0, "triangle", .21);
      noise(.09, .03, .12, "lowpass", 900);
    }
    if (name === "tension") {
      sweep(220, 465, .2, 0, "triangle", .16);
      tone(620, .1, .12, "sine", .22);
    }
    if (name === "latch") {
      noise(.045, 0, .12, "highpass", 3200);
      tone(880, .1, .015, "square", .18);
      tone(1175, .16, .05, "sine", .3);
    }
    if (name === "toss") {
      noise(.28, 0, .2, "bandpass", 1750);
      sweep(240, 940, .28, 0, "sawtooth", .12);
      sweep(520, 160, .16, .01, "triangle", .18);
      tone(780, .08, .02, "sine", .16);
    }
    if (name === "coin" || name === "metal") {
      noise(.1, 0, .18, "highpass", 3400);
      tone(1420, .16, .01, "sine", .42);
      tone(930, .22, .055, "triangle", .25);
      tone(360, .11, .13, "square", .16);
    }
    if (name === "click") noise(.034, 0, .09, "bandpass", 1450);
    if (name === "crank") {
      noise(.055, 0, .21, "bandpass", 1500);
      sweep(320, 160, .075, 0, "triangle", .16);
    }
    if (name === "detent") {
      noise(.09, 0, .28, "bandpass", 950);
      tone(196, .13, 0, "triangle", .25);
    }
    if (name === "impact") {
      noise(.095, 0, .24, "lowpass", 750);
      sweep(180, 75, .14, 0, "sine", .32);
    }
    if (name === "eject") {
      noise(.18, 0, .28, "bandpass", 1100);
      sweep(280, 860, .17, 0, "triangle", .24);
    }
    if (name === "tray") {
      noise(.065, 0, .2, "bandpass", 1450);
      tone(407, .09, 0, "triangle", .15);
    }
    if (name === "shakeLight" || name === "shake") {
      const strong = name === "shake";
      const duration = (durationMs ?? (strong ? 960 : 210)) / 1000;
      const strikeCount = Math.max(2, Math.round(duration * (strong ? 28 : 24)));
      const strikeLength = Math.min(.036, duration / strikeCount);
      for (let index = 0; index < strikeCount; index++) {
        const progress = index / (strikeCount - 1);
        const offset = (duration - strikeLength) * (1 - (1 - progress) ** 1.32);
        const pitch = 520 + progress * (strong ? 420 : 160) + (index % 3) * 85;
        const emphasis = index % 4 === 0 ? 1 : .68;
        noise(strikeLength, offset, emphasis * (strong ? .28 + progress * .14 : .25), "bandpass", pitch * 2.7);
        tone(pitch, strikeLength, offset, "triangle", emphasis * (strong ? .17 : .12));
      }
      if (!strong) sweep(145, 92, duration, 0, "sine", .26);
    }
    if (name === "open") {
      noise(.21, 0, .34, "bandpass", 2000);
      sweep(220, 85, .18, 0, "sine", .4);
      sweep(480, 1900, .28, .035, "triangle", .27);
    }
    if (name === "rare" || name === "win" || name === "miss") {
      const notes = name === "rare" ? [587, 784, 988, 1175, 1568]
        : name === "win" ? [523, 659, 880] : [494, 392, 330];
      noise(.12, 0, .32, "bandpass", 1800);
      sweep(180, 74, .2, 0, "sine", .42);
      notes.forEach((frequency, index) => {
        const time = index * .088;
        tone(frequency, .27, time, "triangle", .38);
        tone(frequency * 2, .18, time, "sine", name === "rare" ? .23 : .14);
      });
      if (name !== "miss") {
        const chord = name === "rare" ? [784, 988, 1175, 1568] : [523, 659, 880];
        const finale = notes.length * .088;
        chord.forEach((frequency, index) => tone(frequency, .42, finale + index * .018, "triangle", .18));
        noise(.22, finale, name === "rare" ? .31 : .2, "highpass", 2600);
      }
    }
    if (name === "result") {
      noise(.09, 0, .22, "bandpass", 1800);
      sweep(180, 90, .15, 0, "sine", .32);
      [659, 831, 988].forEach((frequency, index) => tone(frequency, .27, .04 + index * .046, "triangle", .26));
    }
  }

  function dispose() {
    restoreSession();
    if (context && context.state !== "closed") void context.close().catch(() => {});
    context = null;
    master = null;
  }

  return { play, startCharge, chargePulse, unlock, update, dispose };
}
