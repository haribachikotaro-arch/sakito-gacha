export type SoundName = "point" | "paper"
  | "pull" | "tension" | "latch"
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

  function play(name: SoundName, durationMs?: number) {
    if (name === "pull") {
      noise(.075, 0, .11, "bandpass", 730);
    } else if (name === "tension" || name === "latch" || name === "click") {
      noise(.028, 0, .17, "bandpass", name === "latch" ? 2400 : 1450);
    } else if (name === "toss") {
      noise(.20, 0, .34, "bandpass", 1050);
      noise(.095, .035, .24, "highpass", 2600);
      sweep(490, 1570, .13, 0, "sine", .22);
    } else if (name === "coin" || name === "metal") {
      noise(.035, 0, .31, "highpass", 2500);
      tone(1730, .17, 0, "sine", .25);
      tone(2911, .085, 0, "sine", .14);
      tone(4120, .07, 0, "sine", .08);
      tone(2217, .15, .045, "sine", .16);
    } else if (name === "crank") {
      noise(.055, 0, .21, "bandpass", 1500);
      sweep(320, 160, .075, 0, "triangle", .16);
    } else if (name === "detent") {
      noise(.11, 0, .46, "bandpass", 930);
      sweep(210, 95, .16, 0, "triangle", .33);
      noise(.07, .055, .3, "lowpass", 520);
    } else if (name === "impact") {
      noise(.11, 0, .44, "lowpass", 580);
      noise(.035, 0, .20, "bandpass", 2100);
    } else if (name === "eject") {
      noise(.085, 0, .43, "bandpass", 880);
      sweep(260, 460, .095, .015, "triangle", .20);
      noise(.045, .063, .24, "bandpass", 1850);
    } else if (name === "tray") {
      noise(.048, 0, .32, "bandpass", 1280);
      tone(375, .07, 0, "sine", .21);
    } else if (name === "shakeLight" || name === "shake") {
      const strong = name === "shake";
      const duration = (durationMs ?? (strong ? 960 : 210)) / 1000;
      const count = Math.max(2, Math.round(duration * 26));
      for (let index = 0; index < count; index++) {
        const progress = index / count;
        const offset = duration * (index + Math.random() * .5) / count;
        noise(Math.min(.024, duration - offset), offset, (strong ? .19 + progress * .15 : .12) + Math.random() * .12,
          "bandpass", 800 + progress * 700 + Math.random() * 900);
      }
    } else if (name === "open") {
      noise(.045, 0, .53, "highpass", 2900);
      noise(.11, .018, .36, "bandpass", 680);
      tone(135, .14, 0, "sine", .36);
      tone(1568, .18, .04, "sine", .22);
      tone(2349, .18, .075, "sine", .16);
    } else if (name === "paper") {
      noise(.05, 0, .27, "highpass", 2500);
    } else if (name === "point") {
      noise(.04, 0, .35, "highpass", 2900);
      tone(880, .13);
      tone(1175, .14, .08);
    } else if (name === "rare" || name === "win") {
      noise(.04, 0, .38, "highpass", 2900);
      const notes = name === "rare" ? [1047, 1319, 1568, 2093] : [1047, 1319, 1568];
      for (const [index, note] of notes.entries()) {
        const offset = index * .075;
        noise(.024, offset, .15, "highpass", 2700);
        tone(note, .27, offset, "triangle", .32);
        tone(note * 2, .14, offset, "sine", .14);
      }
      tone(523, .32, (notes.length - 1) * .075, "sine", .22);
    } else if (name === "miss") {
      noise(.045, 0, .24, "bandpass", 1300);
      tone(659, .13, .02, "triangle", .25);
      tone(880, .15, .075, "sine", .20);
    } else if (name === "result") noise(.046, 0, .25, "bandpass", 1580);
  }

  function dispose() {
    restoreSession();
    if (context && context.state !== "closed") void context.close().catch(() => {});
    context = null;
    master = null;
  }

  return { play, unlock, update, dispose };
}
