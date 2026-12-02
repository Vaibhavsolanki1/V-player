type AudioCallbacks = {
  onTimeUpdate: (position: number, duration: number) => void;
  onEnded: () => void;
  onPlaying: () => void;
  onPaused: () => void;
  onError: (message: string) => void;
  onFrequencySample?: (eqBars: number[], spectrum: number[]) => void;
};

/**
 * Generates a warm, mellow offline retro synth chord progression WAV Blob
 * so the pre-loaded sample vinyl track works immediately without network access.
 */
function createOfflineDemoWavBlob(durationSeconds = 232): Blob {
  const sampleRate = 22050;
  const loopSeconds = 8;
  const loopSamples = sampleRate * loopSeconds;
  const totalSamples = Math.floor(sampleRate * durationSeconds);

  // Build an 8-second chill synthwave loop once, then tile into PCM buffer
  const loopBuffer = new Float32Array(loopSamples);
  const chords = [
    [146.83, 220.0, 261.63, 329.63], // Dm7
    [130.81, 196.0, 246.94, 293.66], // Cmaj7
    [116.54, 174.61, 220.0, 261.63], // Bbmaj7
    [110.0, 164.81, 220.0, 261.63],  // Am7
  ];

  for (let i = 0; i < loopSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.floor(t / 2) % chords.length;
    const chordT = t % 2;
    const freqs = chords[chordIdx];

    // Soft attack & release per 2s bar
    const env = Math.min(1, chordT / 0.18) * Math.min(1, (2 - chordT) / 0.25);
    let sample = 0;
    for (let f = 0; f < freqs.length; f++) {
      const detune = 1 + (f % 2 === 0 ? 0.002 : -0.002);
      sample += Math.sin(2 * Math.PI * freqs[f] * detune * t) * 0.14;
      sample += Math.sin(2 * Math.PI * freqs[f] * 0.5 * t) * 0.05;
    }

    // Subtle analog vinyl warmth pulse
    const pulse = 0.85 + 0.15 * Math.sin(2 * Math.PI * 0.5 * t);
    // Gentle vinyl crackle grain
    const crackle = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 0.004;
    loopBuffer[i] = Math.max(-0.9, Math.min(0.9, sample * env * pulse + crackle));
  }

  const dataByteLength = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const val = loopBuffer[i % loopSamples];
    view.setInt16(offset, val < 0 ? val * 0x8000 : val * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

class AudioEngine {
  private audio: HTMLAudioElement;
  private currentObjectUrl: string | null = null;
  private demoBlobUrl: string | null = null;
  private callbacks: AudioCallbacks | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private gainNode: GainNode | null = null;
  private leftGainNode: GainNode | null = null;
  private rightGainNode: GainNode | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private eqTimer: number | null = null;
  private pendingBalance = 0;
  private pendingVolume = 0.78;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';

    this.audio.addEventListener('timeupdate', () => {
      this.callbacks?.onTimeUpdate(
        this.audio.currentTime || 0,
        Number.isFinite(this.audio.duration) ? this.audio.duration : 0,
      );
    });

    this.audio.addEventListener('ended', () => {
      this.stopEqSampler();
      this.callbacks?.onEnded();
    });

    this.audio.addEventListener('play', () => {
      this.startEqSampler();
      this.callbacks?.onPlaying();
    });

    this.audio.addEventListener('pause', () => {
      this.stopEqSampler();
      this.callbacks?.onPaused();
    });

    this.audio.addEventListener('error', () => {
      this.stopEqSampler();
      this.callbacks?.onError('Unable to decode or play selected audio file.');
    });
  }

  setCallbacks(callbacks: AudioCallbacks): void {
    this.callbacks = callbacks;
  }

  private ensureAnalyser(): void {
    if (this.analyser || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.audioCtx = new AudioCtx();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 64;
      this.sourceNode = this.audioCtx.createMediaElementSource(this.audio);

      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.value = this.pendingVolume;
      this.gainNode.channelCount = 2;
      this.gainNode.channelCountMode = 'explicit';
      this.gainNode.channelInterpretation = 'speakers';

      if (
        typeof this.audioCtx.createChannelSplitter === 'function' &&
        typeof this.audioCtx.createChannelMerger === 'function'
      ) {
        const splitter = this.audioCtx.createChannelSplitter(2);
        const merger = this.audioCtx.createChannelMerger(2);
        this.leftGainNode = this.audioCtx.createGain();
        this.rightGainNode = this.audioCtx.createGain();
        this.applyStereoBalance(this.pendingBalance);

        this.sourceNode.connect(this.gainNode);
        this.gainNode.connect(splitter);
        splitter.connect(this.leftGainNode, 0);
        splitter.connect(this.rightGainNode, 1);
        this.leftGainNode.connect(merger, 0, 0);
        this.rightGainNode.connect(merger, 0, 1);
        merger.connect(this.analyser);
      } else {
        this.sourceNode.connect(this.gainNode);
        this.gainNode.connect(this.analyser);
      }

      this.analyser.connect(this.audioCtx.destination);
      // When Web Audio routes audio through GainNode, keep HTMLAudioElement at full level
      // so mobile WebViews do not double-attenuate or ignore element volume.
      this.audio.volume = 1;
    } catch {
      this.gainNode = null;
      this.leftGainNode = null;
      this.rightGainNode = null;
      this.audio.volume = this.pendingVolume;
    }
  }

  private applyStereoBalance(balance: number): void {
    const leftGain = balance > 0 ? Math.max(0, 1 - balance) : 1;
    const rightGain = balance < 0 ? Math.max(0, 1 + balance) : 1;
    if (this.leftGainNode) {
      this.leftGainNode.gain.value = leftGain;
    }
    if (this.rightGainNode) {
      this.rightGainNode.gain.value = rightGain;
    }
  }

  private startEqSampler(): void {
    if (this.eqTimer !== null) return;
    const bandCount = 16;
    this.eqTimer = window.setInterval(() => {
      if (!this.callbacks?.onFrequencySample) return;

      if (this.analyser) {
        const bins = new Uint8Array(this.analyser.frequencyBinCount);
        this.analyser.getByteFrequencyData(bins);
        const spectrum: number[] = [];
        for (let i = 0; i < bandCount; i++) {
          const binIdx = Math.min(bins.length - 1, Math.floor((i / bandCount) * (bins.length * 0.75)));
          const level = Math.max(1, Math.round(((bins[binIdx] ?? 0) / 255) * 8));
          spectrum.push(level);
        }
        const bars = [
          Math.max(2, Math.round(((bins[1] ?? 0) / 255) * 10)),
          Math.max(2, Math.round(((bins[3] ?? 0) / 255) * 10)),
        ];
        this.callbacks.onFrequencySample(bars, spectrum);
      } else {
        const t = this.audio.currentTime;
        const spectrum = Array.from({ length: bandCount }, (_, idx) =>
          Math.max(1, Math.min(8, Math.round(2 + Math.abs(Math.sin(t * 4.5 + idx * 0.55)) * 6))),
        );
        this.callbacks.onFrequencySample(
          [
            4 + Math.round(Math.abs(Math.sin(t * 5.2)) * 5),
            3 + Math.round(Math.abs(Math.cos(t * 4.1)) * 6),
          ],
          spectrum,
        );
      }
    }, 110);
  }

  private stopEqSampler(): void {
    if (this.eqTimer !== null) {
      window.clearInterval(this.eqTimer);
      this.eqTimer = null;
    }
    this.callbacks?.onFrequencySample?.([1, 1], new Array(16).fill(1));
  }

  async loadAndPlayBlob(blob: Blob, startPosition = 0): Promise<void> {
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
    const url = URL.createObjectURL(blob);
    this.currentObjectUrl = url;
    await this.playUrl(url, startPosition);
  }

  async playDemoTrack(durationSeconds: number, startPosition = 0): Promise<void> {
    if (!this.demoBlobUrl) {
      const demoBlob = createOfflineDemoWavBlob(durationSeconds);
      this.demoBlobUrl = URL.createObjectURL(demoBlob);
    }
    await this.playUrl(this.demoBlobUrl, startPosition);
  }

  private async playUrl(url: string, startPosition = 0): Promise<void> {
    this.ensureAnalyser();
    if (this.audioCtx?.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }

    if (this.audio.src !== url) {
      this.audio.src = url;
    }

    if (startPosition > 0) {
      this.audio.currentTime = startPosition;
    }

    await this.audio.play();
  }

  async resume(): Promise<void> {
    this.ensureAnalyser();
    if (this.audioCtx?.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }
    await this.audio.play();
  }

  pause(): void {
    this.audio.pause();
  }

  stop(): void {
    this.audio.pause();
    this.audio.currentTime = 0;
  }

  seek(seconds: number): void {
    if (!Number.isFinite(seconds)) return;
    const max = Number.isFinite(this.audio.duration) ? this.audio.duration : seconds;
    this.audio.currentTime = Math.max(0, Math.min(seconds, max));
  }

  setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.pendingVolume = clamped;
    if (this.gainNode) {
      this.gainNode.gain.value = clamped;
      this.audio.volume = 1;
    } else {
      this.audio.volume = clamped;
    }
  }

  setBalance(balance: number): void {
    const clamped = Math.max(-1, Math.min(1, balance));
    this.pendingBalance = clamped;
    this.applyStereoBalance(clamped);
  }

  setPlaybackRate(rate: number): void {
    this.audio.playbackRate = rate;
  }

  async setOutputDevice(deviceId: string): Promise<boolean> {
    const mediaEl = this.audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    if (typeof mediaEl.setSinkId !== 'function') {
      return false;
    }
    try {
      await mediaEl.setSinkId(deviceId === 'default' ? '' : deviceId);
      return true;
    } catch {
      return false;
    }
  }

  getStereoBalanceGains(): { left: number; right: number; balance: number } {
    return {
      left: this.leftGainNode?.gain.value ?? (this.pendingBalance > 0 ? Math.max(0, 1 - this.pendingBalance) : 1),
      right: this.rightGainNode?.gain.value ?? (this.pendingBalance < 0 ? Math.max(0, 1 + this.pendingBalance) : 1),
      balance: this.pendingBalance,
    };
  }

  getPlaybackSnapshot(): { isPlaying: boolean; position: number; duration: number; hasSource: boolean } {
    return {
      isPlaying: !this.audio.paused && !this.audio.ended,
      position: this.audio.currentTime || 0,
      duration: Number.isFinite(this.audio.duration) ? this.audio.duration : 0,
      hasSource: Boolean(this.audio.src),
    };
  }
}

export const audioEngine = new AudioEngine();

