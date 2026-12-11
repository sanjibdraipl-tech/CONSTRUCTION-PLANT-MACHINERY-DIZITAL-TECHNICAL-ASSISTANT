/**
 * PLANT AND MACHINERY - Full Two-Way Audio & Text Engine
 * Supports:
 * - Reliable Microphone Voice Input (MediaRecorder + Gemini 3.5 Transcribe + SpeechRecognition live captions/fallback)
 * - Live Mic Input Level Meter (micLevel 0-100) so users see their voice is being captured
 * - Dual Response Mode: "Audio + Text Reply" (default) vs "Text Only"
 * - Output Tuning: Normal Speaker Mode (default, loudspeaker with GainNode boost) vs Headphone Mode
 * - Autoplay-safe AudioContext (with DynamicsCompressor + GainNode) -> Blob HTMLAudioElement -> Web Speech Synthesis cascade
 * - Per-message Play / Pause / Stop / Replay Audio controls with WAV caching
 */

export type AudioOutputMode = 'headphone' | 'speaker';
export type ResponseMode = 'audio-text' | 'text-only';
export type GentsVoiceType = 'fenrir' | 'puck' | 'charon';
export type VoiceLanguage = 'auto' | 'bn-IN' | 'hi-IN' | 'en-IN';
export type ResolvedVoiceLanguage = 'bn-IN' | 'hi-IN' | 'en-IN';

export function detectTextLanguage(text: string): ResolvedVoiceLanguage {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  return 'en-IN';
}

function truncateSpeechText(text: string, maxLen = 780, softMin = 500): string {
  if (text.length <= maxLen) return text;
  const slice = text.slice(softMin, maxLen);
  const match = slice.search(/[.!?।](?:\s|$)/);
  if (match !== -1) {
    return text.slice(0, softMin + match + 1).trim();
  }
  const spaceIdx = text.lastIndexOf(' ', maxLen - 10);
  return (spaceIdx > softMin ? text.slice(0, spaceIdx) : text.slice(0, maxLen - 10)).trim() + '...';
}

export interface VoiceState {
  isPlaying: boolean;
  isPaused: boolean;
  isLoading: boolean;
  isListening: boolean;
  isTranscribing: boolean;
  micLevel: number; // 0-100 live input volume indicator
  micError: string | null;
  audioError: string | null;
  currentMessageId: string | null;
  currentSpeechText: string;
  voiceName: string; // 'Fenrir' | 'Puck' | 'Charon' | 'Zephyr' | 'Kore'
  audioOutputMode: AudioOutputMode; // 'speaker' | 'headphone'
  responseMode: ResponseMode; // 'audio-text' | 'text-only'
  language: VoiceLanguage; // 'auto' | 'bn-IN' | 'hi-IN' | 'en-IN'
  source: 'gemini-tts' | 'web-speech' | 'none';
  speedRate: number;
}

export type VoiceStateListener = (state: VoiceState) => void;

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

class VoiceAgentEngine {
  private sharedAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private audioContext: AudioContext | null = null;
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private activeBackend: 'audio-context' | 'html-audio' | 'web-speech' | null = null;
  private playToken = 0;
  private speechChunkCancelled = false;
  private audioCache: Map<string, { audioData: string; mimeType: string }> = new Map();
  private listeners: Set<VoiceStateListener> = new Set();

  // Mic capture state
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private recordedChunks: BlobPart[] = [];
  private micContext: AudioContext | null = null;
  private micAnalyserInterval: number | null = null;
  private recognition: any = null;
  private liveRecognizedText = '';
  private activeOnResult: ((transcript: string, isFinal: boolean) => void) | null = null;
  private activeOnEnd: (() => void) | null = null;
  private activeOnError: ((err: unknown) => void) | null = null;
  private listeningSessionToken = 0;

  private state: VoiceState = {
    isPlaying: false,
    isPaused: false,
    isLoading: false,
    isListening: false,
    isTranscribing: false,
    micLevel: 0,
    micError: null,
    audioError: null,
    currentMessageId: null,
    currentSpeechText: '',
    voiceName: 'Fenrir', // Default: Senior Chief P&M Engineer (Gents Voice)
    audioOutputMode: 'speaker', // Default: Normal Speaking Mode (No Headphone Required)
    responseMode: 'audio-text', // Default: Audio + Text Reply
    language: 'auto', // Default: Auto-detect বাংলা / हिन्दी / English
    source: 'none',
    speedRate: 1.0,
  };

  constructor() {
    if (typeof window !== 'undefined') {
      const savedVoice = localStorage.getItem('pm_voice_name');
      if (savedVoice) this.state.voiceName = savedVoice;

      const savedOutputMode = localStorage.getItem('pm_audio_mode') as AudioOutputMode;
      this.state.audioOutputMode = savedOutputMode === 'headphone' ? 'headphone' : 'speaker';

      const savedResponseMode = localStorage.getItem('pm_response_mode') as ResponseMode;
      this.state.responseMode = savedResponseMode === 'text-only' ? 'text-only' : 'audio-text';

      const savedLang = localStorage.getItem('pm_voice_lang') as VoiceLanguage;
      if (savedLang === 'auto' || savedLang === 'bn-IN' || savedLang === 'hi-IN' || savedLang === 'en-IN') {
        this.state.language = savedLang;
      }

      const savedRate = localStorage.getItem('pm_voice_rate');
      if (savedRate) this.state.speedRate = parseFloat(savedRate) || 1.0;

      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.getVoices();
        } catch (_) {}
      }
    }
  }

  public subscribe(listener: VoiceStateListener): () => void {
    this.listeners.add(listener);
    listener({ ...this.state });
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    const snapshot = { ...this.state };
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  /**
   * Synchronously unlock AudioContext, HTMLAudioElement, and window.speechSynthesis
   * inside a user interaction (Send / Mic / Play / Prompt click) so speaker output is never blocked.
   */
  public unlockAudio() {
    if (typeof window === 'undefined') return;

    this.state.audioError = null;

    // 1. Unlock Web Audio API AudioContext
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!this.audioContext || this.audioContext.state === 'closed') {
          this.audioContext = new AudioCtx();
        }
        if (this.audioContext.state === 'suspended') {
          this.audioContext.resume().catch(() => {});
        }
        const buffer = this.audioContext.createBuffer(1, 1, 22050);
        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(this.audioContext.destination);
        source.start(0);
      }
    } catch (_) {}

    // 2. Unlock persistent HTMLAudioElement
    try {
      if (!this.sharedAudio) {
        this.sharedAudio = new Audio();
        this.sharedAudio.preload = 'auto';
      }
      this.sharedAudio.volume = 1.0;
      this.sharedAudio.muted = false;
      if (!this.state.isPlaying && !this.state.isPaused && !this.state.isLoading) {
        this.sharedAudio.src = SILENT_WAV_DATA_URI;
        const p = this.sharedAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!this.state.isPlaying && !this.state.isLoading && this.sharedAudio) {
              this.sharedAudio.pause();
            }
          }).catch(() => {});
        }
      }
    } catch (_) {}

    // 3. Unlock browser SpeechSynthesis
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
        if (!window.speechSynthesis.speaking) {
          const primer = new SpeechSynthesisUtterance('');
          primer.volume = 0;
          window.speechSynthesis.speak(primer);
        }
      }
    } catch (_) {}
  }

  public setVoiceName(voiceName: string) {
    this.state.voiceName = voiceName;
    if (typeof window !== 'undefined') {
      localStorage.setItem('pm_voice_name', voiceName);
    }
    this.notify();
  }

  public setAudioOutputMode(mode: AudioOutputMode) {
    this.state.audioOutputMode = mode;
    if (typeof window !== 'undefined') {
      localStorage.setItem('pm_audio_mode', mode);
    }
    if (mode === 'speaker') {
      if (this.state.voiceName === 'Kore') this.state.voiceName = 'Fenrir';
    } else {
      if (this.state.voiceName === 'Puck') this.state.voiceName = 'Fenrir';
    }
    this.notify();
  }

  public setResponseMode(mode: ResponseMode) {
    this.state.responseMode = mode;
    if (typeof window !== 'undefined') {
      localStorage.setItem('pm_response_mode', mode);
    }
    if (mode === 'text-only') {
      this.stop();
    } else {
      this.notify();
    }
  }

  public setLanguage(language: VoiceLanguage) {
    this.state.language = language;
    if (typeof window !== 'undefined') {
      localStorage.setItem('pm_voice_lang', language);
    }
    this.notify();
  }

  public setSpeedRate(rate: number) {
    this.state.speedRate = rate;
    if (this.sharedAudio) {
      this.sharedAudio.playbackRate = rate;
    }
    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.playbackRate.value = rate;
      } catch (_) {}
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem('pm_voice_rate', rate.toString());
    }
    this.notify();
  }

  private resolveRecognitionLang(): ResolvedVoiceLanguage {
    if (this.state.language !== 'auto') return this.state.language;
    if (typeof navigator !== 'undefined') {
      const navLang = (navigator.language || '').toLowerCase();
      if (navLang.startsWith('bn')) return 'bn-IN';
      if (navLang.startsWith('hi')) return 'hi-IN';
    }
    return 'en-IN';
  }

  public cleanTextForSpeech(text: string, lang?: ResolvedVoiceLanguage): string {
    if (!text) return '';

    const effectiveLang = lang || detectTextLanguage(text);
    const currencyWord = effectiveLang === 'bn-IN' ? 'টাকা ' : effectiveLang === 'hi-IN' ? 'रुपये ' : 'Rupees ';

    let clean = text
      .replace(/```[\s\S]*?```/g, '')
      .replace(/^#+\s+/gm, '')
      .replace(/[*_~`]/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\|[^\n]+\|/g, '')
      .replace(/₹/g, currencyWord)
      .replace(/\s+/g, ' ')
      .trim();

    if (effectiveLang === 'en-IN') {
      clean = clean
        .replace(/\bP&M\b/g, 'Plant and Machinery')
        .replace(/\bNHAI\b/g, 'N-H-A-I Highway')
        .replace(/\bHMR\b/g, 'Hour Meter Reading')
        .replace(/\bLOTO\b/g, 'Lockout Tagout')
        .replace(/\bTBM\b/g, 'Tunnel Boring Machine')
        .replace(/\bEPB\b/g, 'Earth Pressure Balance')
        .replace(/\bSLG\b/g, 'Segment Launching Girder')
        .replace(/\bHDD\b/g, 'Horizontal Directional Drilling')
        .replace(/\bTPH\b/g, 'Tons per Hour')
        .replace(/\bRMC\b/g, 'Ready Mix Concrete')
        .replace(/\bHMP\b/g, 'Hot Mix Plant')
        .replace(/\bWMM\b/g, 'Wet Mix Macadam')
        .replace(/\bDG\b/g, 'Diesel Generator')
        .replace(/\bLMI\b/g, 'Load Moment Indicator')
        .replace(/\bMTTR\b/g, 'Mean Time to Repair')
        .replace(/\bMTBF\b/g, 'Mean Time Between Failures')
        .replace(/\bRCA\b/g, 'Root Cause Analysis')
        .replace(/\bOEM\b/g, 'Original Equipment Manufacturer');
    }

    return clean;
  }

  /**
   * Speak technical text aloud on the speaker using Gemini TTS (AudioContext + Gain boost -> Blob Audio -> Web Speech fallback).
   */
  public async speak(
    rawText: string,
    options?: {
      messageId?: string;
      voiceName?: string;
      outputMode?: AudioOutputMode;
      language?: VoiceLanguage;
      forceRefresh?: boolean;
      onStart?: () => void;
      onEnd?: () => void;
      onError?: (err: unknown) => void;
    }
  ): Promise<void> {
    this.stop();
    const token = ++this.playToken;

    const requestedLang = options?.language ?? this.state.language;
    const effectiveLang: ResolvedVoiceLanguage =
      requestedLang === 'bn-IN' || requestedLang === 'hi-IN' || requestedLang === 'en-IN'
        ? requestedLang
        : detectTextLanguage(rawText);

    const clean = this.cleanTextForSpeech(rawText, effectiveLang);
    if (!clean) return;

    const speechPrompt = truncateSpeechText(clean, 780, 500);
    const voice = options?.voiceName || this.state.voiceName || 'Fenrir';
    const mode = options?.outputMode || this.state.audioOutputMode || 'speaker';
    const messageId = options?.messageId || null;

    this.state.isLoading = true;
    this.state.audioError = null;
    this.state.currentMessageId = messageId;
    this.state.currentSpeechText = speechPrompt;
    this.notify();

    const cacheKey = `${voice}:${mode}:${effectiveLang}:${speechPrompt}`;

    try {
      let cached = !options?.forceRefresh ? this.audioCache.get(cacheKey) : undefined;

      if (!cached) {
        const res = await fetch('/api/voice/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: speechPrompt,
            voiceName: voice,
            audioOutputMode: mode,
            language: effectiveLang,
          }),
        });

        if (token !== this.playToken) return;

        const data = await res.json();
        if (data.success && data.audioData) {
          cached = {
            audioData: data.audioData,
            mimeType: data.mimeType || 'audio/wav',
          };
          if (this.audioCache.size >= 30) {
            const oldestKey = this.audioCache.keys().next().value;
            if (oldestKey) this.audioCache.delete(oldestKey);
          }
          this.audioCache.set(cacheKey, cached);
        }
      }

      if (token !== this.playToken) return;

      if (cached?.audioData) {
        const played = await this.playWavBase64(
          cached.audioData,
          cached.mimeType,
          token,
          mode,
          effectiveLang,
          speechPrompt,
          options
        );
        if (played) return;
      }

      if (token !== this.playToken) return;
      this.fallbackWebSpeech(speechPrompt, mode, effectiveLang, token, options);
    } catch (err) {
      if (token !== this.playToken) return;
      console.warn('TTS request error, falling back to browser Web Speech API:', err);
      this.fallbackWebSpeech(speechPrompt, mode, effectiveLang, token, options);
    }
  }

  /**
   * Play a pre-captured WAV base64 buffer directly (used for instant replay of Gemini Live responses).
   */
  public async playWavBase64Clip(base64Audio: string, fallbackText: string, messageId?: string): Promise<void> {
    this.stop();
    const token = ++this.playToken;
    this.state.currentMessageId = messageId || null;
    this.state.currentSpeechText = fallbackText;
    this.state.audioError = null;
    this.notify();

    const played = await this.playWavBase64(
      base64Audio,
      'audio/wav',
      token,
      this.state.audioOutputMode || 'speaker',
      detectTextLanguage(fallbackText),
      fallbackText
    );
    if (!played && token === this.playToken) {
      await this.speak(fallbackText, { messageId });
    }
  }

  private base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
    const binaryStr = atob(base64);
    const len = binaryStr.length;
    const buffer = new ArrayBuffer(len);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
  }

  private async playWavBase64(
    base64Audio: string,
    mimeType: string,
    token: number,
    mode: AudioOutputMode,
    lang: ResolvedVoiceLanguage,
    speechPrompt: string,
    options?: {
      onStart?: () => void;
      onEnd?: () => void;
      onError?: (err: unknown) => void;
    }
  ): Promise<boolean> {
    const bytes = this.base64ToUint8Array(base64Audio);

    // Attempt 1: Unlocked Web Audio API AudioContext with DynamicsCompressor + GainNode boost for loudspeakers
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!this.audioContext || this.audioContext.state === 'closed') {
          this.audioContext = new AudioCtx();
        }
        if (this.audioContext.state === 'suspended') {
          await this.audioContext.resume();
        }

        const decoded = await this.audioContext.decodeAudioData(bytes.buffer.slice(0));
        if (token !== this.playToken) return true;

        const source = this.audioContext.createBufferSource();
        source.buffer = decoded;
        source.playbackRate.value = this.state.speedRate;

        // Clean compression + loudspeaker gain boost in Normal Speaker Mode
        const compressor = this.audioContext.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.knee.value = 18;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.2;

        const gainNode = this.audioContext.createGain();
        gainNode.gain.value = mode === 'speaker' ? 1.45 : 1.0;

        source.connect(compressor);
        compressor.connect(gainNode);
        gainNode.connect(this.audioContext.destination);

        this.activeBufferSource = source;
        this.activeBackend = 'audio-context';

        source.onended = () => {
          if (token !== this.playToken) return;
          this.activeBufferSource = null;
          this.activeBackend = null;
          this.state.isPlaying = false;
          this.state.isPaused = false;
          this.state.isLoading = false;
          this.state.currentMessageId = null;
          this.notify();
          options?.onEnd?.();
        };

        this.state.isLoading = false;
        this.state.isPlaying = true;
        this.state.isPaused = false;
        this.state.source = 'gemini-tts';
        this.state.audioError = null;
        this.notify();
        options?.onStart?.();

        source.start(0);
        return true;
      }
    } catch (ctxErr) {
      console.warn('AudioContext playback failed, trying Blob HTMLAudioElement:', ctxErr);
    }

    // Attempt 2: Blob URL on persistent HTMLAudioElement (never huge data: URI)
    try {
      if (!this.sharedAudio) {
        this.sharedAudio = new Audio();
      }
      if (this.activeObjectUrl) {
        URL.revokeObjectURL(this.activeObjectUrl);
        this.activeObjectUrl = null;
      }

      const blob = new Blob([bytes.buffer.slice(0)], { type: mimeType || 'audio/wav' });
      const blobUrl = URL.createObjectURL(blob);
      this.activeObjectUrl = blobUrl;

      const audio = this.sharedAudio;
      audio.volume = 1.0;
      audio.muted = false;
      audio.src = blobUrl;
      audio.playbackRate = this.state.speedRate;

      audio.onplay = () => {
        if (token !== this.playToken) return;
        this.activeBackend = 'html-audio';
        this.state.isLoading = false;
        this.state.isPlaying = true;
        this.state.isPaused = false;
        this.state.source = 'gemini-tts';
        this.state.audioError = null;
        this.notify();
        options?.onStart?.();
      };

      audio.onended = () => {
        if (token !== this.playToken) return;
        this.activeBackend = null;
        this.state.isPlaying = false;
        this.state.isPaused = false;
        this.state.isLoading = false;
        this.state.currentMessageId = null;
        if (this.activeObjectUrl) {
          URL.revokeObjectURL(this.activeObjectUrl);
          this.activeObjectUrl = null;
        }
        this.notify();
        options?.onEnd?.();
      };

      audio.onerror = () => {
        if (token !== this.playToken) return;
        this.activeBackend = null;
        console.warn('Blob HTMLAudioElement error, falling back to Web Speech Synthesis');
        this.fallbackWebSpeech(speechPrompt, mode, lang, token, options);
      };

      await audio.play();
      return true;
    } catch (htmlAudioErr) {
      console.warn('Blob HTMLAudioElement playback blocked or failed:', htmlAudioErr);
      return false;
    }
  }

  /**
   * Browser SpeechSynthesis fallback with language-aware voice matching (BN/HI/EN)
   * and sentence chunking (including Bengali/Hindi Dari '।') to avoid Chrome long-utterance cutoff
   */
  private fallbackWebSpeech(
    text: string,
    mode: AudioOutputMode,
    lang: ResolvedVoiceLanguage,
    token: number,
    options?: { onStart?: () => void; onEnd?: () => void; onError?: (err: unknown) => void }
  ) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.state.isLoading = false;
      this.state.isPlaying = false;
      this.state.currentMessageId = null;
      this.state.audioError = 'Audio playback is not supported in this browser.';
      this.notify();
      options?.onError?.(new Error('Speech synthesis is not supported on this browser'));
      return;
    }

    this.speechChunkCancelled = false;
    window.speechSynthesis.cancel();

    const voices = window.speechSynthesis.getVoices();
    const langPrefix = lang.split('-')[0].toLowerCase();
    const matchedVoice =
      voices.find(
        (v) =>
          v.lang.toLowerCase() === lang.toLowerCase() &&
          (v.name.toLowerCase().includes('male') ||
            v.name.toLowerCase().includes('ravi') ||
            v.name.toLowerCase().includes('bashkar') ||
            v.name.toLowerCase().includes('madhur'))
      ) ||
      voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
      (langPrefix === 'en'
        ? voices.find((v) => v.name.toLowerCase().includes('male') && v.lang.toLowerCase().startsWith('en')) ||
          voices.find((v) => v.name.toLowerCase().includes('david') || v.name.toLowerCase().includes('george'))
        : undefined) ||
      voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
      voices[0];

    // Split into <= 180 char chunks on sentence boundaries including Bengali/Hindi Dari (।)
    const sentences = text.match(/[^.!?।]+[.!?।]*\s*/g) || [text];
    const chunks: string[] = [];
    let current = '';
    for (const s of sentences) {
      if ((current + s).length > 180 && current.trim()) {
        chunks.push(current.trim());
        current = s;
      } else {
        current += s;
      }
    }
    if (current.trim()) chunks.push(current.trim());

    let idx = 0;
    const speakNextChunk = () => {
      if (token !== this.playToken || this.speechChunkCancelled || idx >= chunks.length) {
        if (token === this.playToken) {
          this.activeBackend = null;
          this.state.isPlaying = false;
          this.state.isPaused = false;
          this.state.isLoading = false;
          this.state.currentMessageId = null;
          this.notify();
          options?.onEnd?.();
        }
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[idx]);
      utterance.lang = matchedVoice?.lang || lang;
      utterance.volume = 1.0;
      utterance.rate = mode === 'speaker' ? Math.max(0.9, this.state.speedRate * 0.95) : this.state.speedRate;
      utterance.pitch = 0.95;
      if (matchedVoice) utterance.voice = matchedVoice;

      utterance.onstart = () => {
        if (token !== this.playToken) return;
        this.activeBackend = 'web-speech';
        this.state.isLoading = false;
        this.state.isPlaying = true;
        this.state.isPaused = false;
        this.state.source = 'web-speech';
        this.state.audioError = null;
        this.notify();
        if (idx === 0) options?.onStart?.();
      };

      utterance.onend = () => {
        if (token !== this.playToken || this.speechChunkCancelled) return;
        idx++;
        speakNextChunk();
      };

      utterance.onerror = (e) => {
        if (token !== this.playToken) return;
        this.activeBackend = null;
        this.state.isPlaying = false;
        this.state.isPaused = false;
        this.state.isLoading = false;
        this.state.currentMessageId = null;
        this.state.audioError = 'Click Play on the message to hear audio on speaker.';
        this.notify();
        options?.onError?.(e);
      };

      window.speechSynthesis.speak(utterance);
    };

    speakNextChunk();
  }

  public pause() {
    if (this.activeBackend === 'audio-context' && this.audioContext && this.audioContext.state === 'running') {
      this.audioContext.suspend().catch(() => {});
      this.state.isPlaying = false;
      this.state.isPaused = true;
      this.notify();
    } else if (this.activeBackend === 'html-audio' && this.sharedAudio && !this.sharedAudio.paused) {
      this.sharedAudio.pause();
      this.state.isPlaying = false;
      this.state.isPaused = true;
      this.notify();
    } else if (
      this.activeBackend === 'web-speech' &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      window.speechSynthesis.speaking
    ) {
      window.speechSynthesis.pause();
      this.state.isPlaying = false;
      this.state.isPaused = true;
      this.notify();
    }
  }

  public resume() {
    if (this.activeBackend === 'audio-context' && this.audioContext && this.audioContext.state === 'suspended') {
      this.audioContext.resume().catch(() => {});
      this.state.isPlaying = true;
      this.state.isPaused = false;
      this.notify();
    } else if (this.activeBackend === 'html-audio' && this.sharedAudio && this.sharedAudio.paused) {
      this.sharedAudio.play().catch(() => {});
      this.state.isPlaying = true;
      this.state.isPaused = false;
      this.notify();
    } else if (
      this.activeBackend === 'web-speech' &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      window.speechSynthesis.paused
    ) {
      window.speechSynthesis.resume();
      this.state.isPlaying = true;
      this.state.isPaused = false;
      this.notify();
    }
  }

  public stop() {
    this.playToken++;
    this.speechChunkCancelled = true;

    if (this.sharedAudio) {
      try {
        this.sharedAudio.onplay = null;
        this.sharedAudio.onended = null;
        this.sharedAudio.onerror = null;
        this.sharedAudio.pause();
        this.sharedAudio.currentTime = 0;
      } catch (_) {}
    }

    if (this.activeObjectUrl) {
      try {
        URL.revokeObjectURL(this.activeObjectUrl);
      } catch (_) {}
      this.activeObjectUrl = null;
    }

    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.onended = null;
        this.activeBufferSource.stop();
        this.activeBufferSource.disconnect();
      } catch (_) {}
      this.activeBufferSource = null;
    }

    if (this.audioContext && this.audioContext.state === 'suspended') {
      this.audioContext.resume().catch(() => {});
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}
    }

    this.activeBackend = null;
    this.state.isPlaying = false;
    this.state.isPaused = false;
    this.state.isLoading = false;
    this.state.currentMessageId = null;
    this.notify();
  }

  /**
   * Capture user speech cleanly via MediaRecorder + Gemini 3.5 Transcribe
   * with live micLevel visualizer and Web Speech Recognition live caption preview/fallback.
   */
  public async startListening(
    onResult: (transcript: string, isFinal: boolean) => void,
    onEnd?: () => void,
    onError?: (err: unknown) => void
  ): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    this.stopListening();
    this.stop();
    this.unlockAudio();

    const sessionToken = ++this.listeningSessionToken;
    this.liveRecognizedText = '';
    this.activeOnResult = onResult;
    this.activeOnEnd = onEnd || null;
    this.activeOnError = onError || null;
    this.state.micError = null;
    this.state.micLevel = 0;

    // Try MediaRecorder first (works reliably across Chrome, Safari, Edge, Firefox & iframes)
    if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        if (sessionToken !== this.listeningSessionToken) {
          stream.getTracks().forEach((t) => t.stop());
          return false;
        }

        this.mediaStream = stream;
        this.recordedChunks = [];

        // Live microphone level meter + silence auto-stop detection
        let speechDetected = false;
        let lastSoundTime = Date.now();
        const recordingStartedAt = Date.now();

        try {
          const AudioCtx =
            window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            this.micContext = new AudioCtx();
            const micSource = this.micContext.createMediaStreamSource(stream);
            const analyser = this.micContext.createAnalyser();
            analyser.fftSize = 256;
            micSource.connect(analyser);
            const dataArray = new Uint8Array(analyser.frequencyBinCount);

            this.micAnalyserInterval = window.setInterval(() => {
              if (sessionToken !== this.listeningSessionToken || !this.state.isListening) return;
              analyser.getByteFrequencyData(dataArray);
              let sum = 0;
              for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
              const avg = sum / dataArray.length;
              const normalized = Math.min(100, Math.round((avg / 80) * 100));
              this.state.micLevel = normalized;
              this.notify();

              if (normalized > 12) {
                speechDetected = true;
                lastSoundTime = Date.now();
              } else if (
                speechDetected &&
                Date.now() - recordingStartedAt > 1800 &&
                Date.now() - lastSoundTime > 2200
              ) {
                // User finished speaking cleanly -> auto stop & transcribe
                this.stopListening();
              }
            }, 100);
          }
        } catch (_) {}

        const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
        const chosenMimeType =
          typeof MediaRecorder !== 'undefined'
            ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || ''
            : '';

        const recorder = chosenMimeType
          ? new MediaRecorder(stream, { mimeType: chosenMimeType })
          : new MediaRecorder(stream);
        this.mediaRecorder = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            this.recordedChunks.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          this.cleanupMicStream();
          if (sessionToken !== this.listeningSessionToken) return;

          const audioBlob = new Blob(this.recordedChunks, {
            type: chosenMimeType || recorder.mimeType || 'audio/webm',
          });
          this.recordedChunks = [];

          if (audioBlob.size < 400) {
            if (this.liveRecognizedText.trim()) {
              this.activeOnResult?.(this.liveRecognizedText.trim(), true);
            } else {
              this.state.micError = 'No voice detected. Please speak closer to the mic or type below.';
              this.notify();
            }
            this.activeOnEnd?.();
            return;
          }

          this.state.isTranscribing = true;
          this.notify();

          try {
            const base64Data = await this.blobToBase64(audioBlob);
            const res = await fetch('/api/voice/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioData: base64Data,
                mimeType: audioBlob.type || 'audio/webm',
                language: this.state.language,
              }),
            });
            const data = await res.json();

            if (sessionToken !== this.listeningSessionToken) return;
            this.state.isTranscribing = false;

            const finalText = (data.success && data.text ? data.text : this.liveRecognizedText).trim();
            if (finalText) {
              this.state.micError = null;
              this.notify();
              this.activeOnResult?.(finalText, true);
            } else {
              this.state.micError = 'Could not understand speech clearly. Please try again or type your question.';
              this.notify();
              this.activeOnError?.(new Error('Empty transcription'));
            }
          } catch (transErr) {
            if (sessionToken !== this.listeningSessionToken) return;
            this.state.isTranscribing = false;
            if (this.liveRecognizedText.trim()) {
              this.notify();
              this.activeOnResult?.(this.liveRecognizedText.trim(), true);
            } else {
              this.state.micError = 'Voice transcription failed. Please try again or type below.';
              this.notify();
              this.activeOnError?.(transErr);
            }
          } finally {
            this.activeOnEnd?.();
          }
        };

        recorder.start(250);
        this.state.isListening = true;
        this.notify();

        // Also run SpeechRecognition in parallel purely for instant live captions (never blocks MediaRecorder)
        this.startLiveCaptions();
        return true;
      } catch (micErr: unknown) {
        this.cleanupMicStream();
        const errName = (micErr as { name?: string })?.name || '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          this.state.micError =
            'Microphone permission blocked. Allow mic access in your browser site settings (lock icon) or type below.';
          this.state.isListening = false;
          this.notify();
          onError?.(micErr);
          return false;
        }
        console.warn('getUserMedia unavailable, trying SpeechRecognition fallback:', micErr);
      }
    }

    // Fallback: Standalone Web SpeechRecognition
    return this.startStandaloneSpeechRecognition(sessionToken, onResult, onEnd, onError);
  }

  private startLiveCaptions() {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      const recognition = new SpeechRec();
      this.recognition = recognition;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = this.resolveRecognitionLang();

      recognition.onresult = (event: any) => {
        let combined = '';
        for (let i = 0; i < event.results.length; ++i) {
          combined += event.results[i][0].transcript + ' ';
        }
        const cleaned = combined.trim();
        if (cleaned) {
          this.liveRecognizedText = cleaned;
          this.activeOnResult?.(cleaned, false);
        }
      };

      recognition.onerror = () => {
        // Silently ignore live-caption errors because MediaRecorder handles final audio
      };

      recognition.start();
    } catch (_) {}
  }

  private startStandaloneSpeechRecognition(
    sessionToken: number,
    onResult: (transcript: string, isFinal: boolean) => void,
    onEnd?: () => void,
    onError?: (err: unknown) => void
  ): boolean {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;
    if (!SpeechRec) {
      this.state.micError = 'Microphone capture is unavailable in this browser. Please type your question below.';
      this.notify();
      onError?.(new Error('Microphone unavailable'));
      return false;
    }

    try {
      const recognition = new SpeechRec();
      this.recognition = recognition;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = this.resolveRecognitionLang();

      recognition.onstart = () => {
        if (sessionToken !== this.listeningSessionToken) return;
        this.state.isListening = true;
        this.notify();
      };

      recognition.onresult = (event: any) => {
        if (sessionToken !== this.listeningSessionToken) return;
        let interim = '';
        let final = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) final += event.results[i][0].transcript;
          else interim += event.results[i][0].transcript;
        }
        const text = (final || interim).trim();
        if (text) {
          this.liveRecognizedText = text;
          onResult(text, Boolean(final));
        }
      };

      recognition.onerror = (event: any) => {
        if (sessionToken !== this.listeningSessionToken) return;
        this.state.isListening = false;
        this.state.micError = `Voice recognition error (${event.error}). Please allow microphone or type below.`;
        this.notify();
        onError?.(event.error);
      };

      recognition.onend = () => {
        if (sessionToken !== this.listeningSessionToken) return;
        this.state.isListening = false;
        this.notify();
        onEnd?.();
      };

      recognition.start();
      return true;
    } catch (e) {
      this.state.isListening = false;
      this.state.micError = 'Unable to access microphone. Please type your question below.';
      this.notify();
      onError?.(e);
      return false;
    }
  }

  public stopListening() {
    this.state.isListening = false;
    this.state.micLevel = 0;

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (_) {}
      this.recognition = null;
    }

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch (_) {
        this.cleanupMicStream();
      }
      this.mediaRecorder = null;
    } else {
      this.cleanupMicStream();
    }

    this.notify();
  }

  private cleanupMicStream() {
    if (this.micAnalyserInterval !== null) {
      clearInterval(this.micAnalyserInterval);
      this.micAnalyserInterval = null;
    }
    if (this.micContext) {
      try {
        this.micContext.close().catch(() => {});
      } catch (_) {}
      this.micContext = null;
    }
    if (this.mediaStream) {
      try {
        this.mediaStream.getTracks().forEach((t) => t.stop());
      } catch (_) {}
      this.mediaStream = null;
    }
  }

  private blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = result.indexOf(',');
        resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  public getState(): VoiceState {
    return { ...this.state };
  }
}

export const voiceAgent = new VoiceAgentEngine();
