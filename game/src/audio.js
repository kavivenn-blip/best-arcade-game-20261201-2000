// Sound, minimal by design: short WebAudio beeps, synthesised, no audio files.
// The judge never hears them; a human player gets feedback for coins, hits, FLASH
// and waves. M toggles mute; the mute state is drawn in the HUD.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context !== null && context.state === 'suspended') context.resume();
    return context;
  }

  function beep(frequency, seconds, type, volume) {
    if (muted) return;
    const audio = ensure();
    if (audio === null) return;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + seconds);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + seconds);
  }

  return {
    coin() { beep(880, 0.09, 'sine', 0.12); },
    kilau() { beep(1320, 0.18, 'triangle', 0.14); },
    hit() { beep(160, 0.25, 'sawtooth', 0.16); },
    wave() { beep(660, 0.12, 'sine', 0.12); setTimeout(() => beep(990, 0.14, 'sine', 0.12), 110); },
    over() { beep(220, 0.4, 'triangle', 0.14); setTimeout(() => beep(147, 0.5, 'triangle', 0.12), 180); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() { return muted; },
  };
}
