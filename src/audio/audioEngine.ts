class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientStarted = false;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.35;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.35, this.ctx.currentTime, 0.05);
    }
  }

  public startAmbient() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.ambientStarted) return;
    this.ambientStarted = true;

    try {
      this.ambientGain = ctx.createGain();
      this.ambientGain.gain.value = 0.06;
      this.ambientGain.connect(this.masterGain);

      // Gentle coastal harmonic drone (A2 + E3)
      const freqs = [110, 164.81, 220];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        osc.type = idx === 1 ? 'triangle' : 'sine';
        osc.frequency.value = f;
        filter.type = 'lowpass';
        filter.frequency.value = 320;
        const voiceGain = ctx.createGain();
        voiceGain.gain.value = idx === 2 ? 0.15 : 0.35;
        osc.connect(filter);
        filter.connect(voiceGain);
        voiceGain.connect(this.ambientGain!);
        osc.start();
      });
    } catch {
      // Ignore audio errors in headless environments
    }
  }

  public playTone(
    freq: number,
    duration = 0.12,
    type: OscillatorType = 'sine',
    volume = 0.25,
    slideTo?: number
  ) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore
    }
  }

  public playClick() {
    this.playTone(580, 0.06, 'triangle', 0.14, 420);
  }

  public playScannerPulse() {
    this.playTone(320, 0.35, 'sine', 0.22, 880);
    setTimeout(() => this.playTone(660, 0.25, 'triangle', 0.14, 990), 90);
  }

  public playBubble() {
    const base = 360 + Math.random() * 240;
    this.playTone(base, 0.09, 'sine', 0.12, base * 1.45);
  }

  public playGeigerClick() {
    this.playTone(1400 + Math.random() * 500, 0.025, 'square', 0.09);
  }

  public playSonarPing() {
    this.playTone(1046.5, 0.42, 'sine', 0.18, 980);
  }

  public playTargetLocked() {
    this.playTone(523.25, 0.12, 'triangle', 0.22);
    setTimeout(() => this.playTone(659.25, 0.14, 'triangle', 0.22), 80);
    setTimeout(() => this.playTone(783.99, 0.22, 'sine', 0.25), 160);
  }

  public playVictoryFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.24, 'triangle', 0.24), idx * 95);
    });
  }
}

export const audioEngine = new ProceduralAudioEngine();
