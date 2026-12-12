let context: AudioContext | null = null;
let soundEnabled = true;
let musicTimer: ReturnType<typeof setInterval> | null = null;
let musicGain: GainNode | null = null;
let chordIndex = 0;
function audioContext() { context ??= new AudioContext(); void context.resume(); return context; }
export function setSound(enabled: boolean) { soundEnabled = enabled; }
export function sound(kind: 'select' | 'move' | 'attack' | 'heal' | 'win' | 'blade' | 'spear' | 'bow' | 'spell' | 'fire' | 'shield' | 'device' | 'miss' | 'swing' | 'channel' | 'phase') {
  if (!soundEnabled) return;
  try {
    const ctx = audioContext();
    const designs: Partial<Record<typeof kind, { frequencies: number[]; wave: OscillatorType; duration: number }>> = {
      swing: { frequencies: [260, 440], wave: 'triangle', duration: .056 },
      channel: { frequencies: [440, 659, 880], wave: 'sine', duration: .14 },
      blade: { frequencies: [900, 430, 160], wave: 'triangle', duration: .13 }, spear: { frequencies: [480, 220], wave: 'sawtooth', duration: .12 }, bow: { frequencies: [1150, 780, 240], wave: 'triangle', duration: .10 },
      spell: { frequencies: [330, 660, 990], wave: 'sine', duration: .24 }, fire: { frequencies: [170, 270, 90], wave: 'sawtooth', duration: .20 }, shield: { frequencies: [523, 784, 1047], wave: 'sine', duration: .24 },
      device: { frequencies: [740, 554, 370], wave: 'square', duration: .12 }, miss: { frequencies: [650, 950], wave: 'sine', duration: .07 }, phase: { frequencies: [294, 440], wave: 'triangle', duration: .23 },
    };
    const design = designs[kind];
    if (design) {
      design.frequencies.forEach((frequency, i) => {
        const oscillator = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + i * .045;
        oscillator.type = design.wave; oscillator.frequency.setValueAtTime(frequency, t); oscillator.frequency.exponentialRampToValueAtTime(Math.max(55, frequency * .55), t + design.duration);
        gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(design.wave === 'sawtooth' || design.wave === 'square' ? .025 : .05, t + .012); gain.gain.exponentialRampToValueAtTime(.001, t + design.duration);
        oscillator.connect(gain); gain.connect(ctx.destination); oscillator.start(t); oscillator.stop(t + design.duration + .02);
      });
      return;
    }
    const notes = kind === 'win' ? [293.66, 369.99, 440, 587.33] : kind === 'attack' ? [140, 95] : kind === 'heal' ? [440, 659.25] : kind === 'move' ? [220, 293.66] : [523.25];
    notes.forEach((freq, i) => {
      const oscillator = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + i * 0.065;
      oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(kind === 'attack' ? 0.09 : 0.035, t + 0.015); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      oscillator.connect(gain); gain.connect(ctx.destination); oscillator.start(t); oscillator.stop(t + 0.25);
    });
  } catch { /* Audio is optional when unavailable. */ }
}
export function setMusic(enabled: boolean) {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  if (musicGain && context) { musicGain.gain.linearRampToValueAtTime(0, context.currentTime + 0.5); musicGain = null; }
  if (!enabled) return;
  try {
    const ctx = audioContext(), master = ctx.createGain(); master.gain.value = 0.026; master.connect(ctx.destination); musicGain = master;
    const chords = [[146.83, 220, 293.66, 349.23], [130.81, 196, 261.63, 329.63], [116.54, 174.61, 233.08, 293.66], [130.81, 196, 261.63, 349.23]];
    const play = () => {
      const chord = chords[chordIndex++ % chords.length];
      chord.forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.5; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.5); g.gain.exponentialRampToValueAtTime(0.001, t + 4.2); o.connect(g); g.connect(master); o.start(t); o.stop(t + 4.5); });
    };
    play(); musicTimer = setInterval(play, 4000);
  } catch { /* Music is opt-in. */ }
}
