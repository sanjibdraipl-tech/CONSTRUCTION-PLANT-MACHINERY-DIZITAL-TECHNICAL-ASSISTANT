/**
 * PLANTMITRA - Gemini Live Real-Time Two-Way Audio Client (`gemini-3.8-live`)
 * - Bidirectional raw PCM streaming over WebSocket (/api/live -> v1beta BidiGenerateContent)
 * - Mic Input: 16kHz mono 16-bit PCM little-endian (echoCancellation, noiseSuppression, autoGainControl, hardware resampling)
 * - Speaker Output: 24kHz mono 16-bit PCM gaplessly scheduled via AudioContext + DynamicsCompressor + GainNode boost
 * - Explicit microphone permission detection & recovery messaging
 * - Autoplay-safe synchronous AudioContext unlock on connect gesture + auto-resume on arrival
 * - Instant barge-in interruption, live input/output transcriptions, mute with audioStreamEnd signal
 * - Automatic exponential-backoff reconnection (preserving granted MediaStream) + goAway rollover + 20s heartbeat
 * - Per-turn WAV recording for instant Replay inside the transcript
 */

import { AudioOutputMode, VoiceLanguage } from './voiceAgent';
import { Equipment } from '../types';

export const LIVE_VOICE_MODEL = 'gemini-3.8-live';

export type LiveConnectionStatus = 'disconnected' | 'connecting' | 'reconnecting' | 'connected' | 'error';
export type MicPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

export interface LiveConnectOptions {
  voiceName: string;
  outputMode: AudioOutputMode;
  language?: VoiceLanguage;
  equipmentContext?: Equipment;
  withMic?: boolean;
}

export interface LiveVoiceState {
  status: LiveConnectionStatus;
  micPermission: MicPermissionState;
  isMicActive: boolean;
  isMuted: boolean;
  isModelSpeaking: boolean;
  micLevel: number; // 0-100 live RMS input volume
  liveUserTranscript: string;
  liveModelTranscript: string;
  error: string | null;
  modelName: string;
  latencyMs: number | null;
  reconnectAttempt: number;
  maxReconnectAttempts: number;
}

export interface LiveVoiceCallbacks {
  onStateChange?: (state: LiveVoiceState) => void;
  onUserTurnFinalized?: (text: string) => void;
  onModelTurnFinalized?: (text: string, wavBase64?: string) => void;
}

const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 12000];
const HEARTBEAT_INTERVAL_MS = 20000;

class GeminiLiveVoiceClient {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private outputCompressor: DynamicsCompressorNode | null = null;
  private outputGain: GainNode | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private micSilentGain: GainNode | null = null;

  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private nextStartTime = 0;
  private currentTurnPcmChunks: Int16Array[] = [];
  private lastUserSpeechAt = 0;
  private firstAudioRecorded = false;
  private outputMode: AudioOutputMode = 'speaker';
  private callbacks: LiveVoiceCallbacks = {};

  private isSessionReady = false;
  private manualDisconnect = false;
  private fatalErrorReceived = false;
  private connectionGeneration = 0;
  private lastOptions: LiveConnectOptions | null = null;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private goAwayPending = false;
  private permissionChecked = false;

  private state: LiveVoiceState = {
    status: 'disconnected',
    micPermission: 'unknown',
    isMicActive: false,
    isMuted: false,
    isModelSpeaking: false,
    micLevel: 0,
    liveUserTranscript: '',
    liveModelTranscript: '',
    error: null,
    modelName: LIVE_VOICE_MODEL,
    latencyMs: null,
    reconnectAttempt: 0,
    maxReconnectAttempts: RECONNECT_DELAYS_MS.length,
  };

  public getState(): LiveVoiceState {
    return { ...this.state };
  }

  public setCallbacks(callbacks: LiveVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  public async checkMicPermission(): Promise<MicPermissionState> {
    if (typeof window === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.state.micPermission = 'unsupported';
      this.emitState();
      return 'unsupported';
    }

    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      try {
        const perm = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        const mapped: MicPermissionState =
          perm.state === 'granted' || perm.state === 'denied' || perm.state === 'prompt' ? perm.state : 'unknown';
        this.state.micPermission = mapped;
        this.emitState();

        if (!this.permissionChecked) {
          this.permissionChecked = true;
          perm.onchange = () => {
            this.state.micPermission =
              perm.state === 'granted' || perm.state === 'denied' || perm.state === 'prompt' ? perm.state : 'unknown';
            if (perm.state === 'denied') {
              this.state.error =
                'Microphone permission denied. Enable microphone access in your browser site settings (lock icon) and reconnect.';
            } else if (perm.state === 'granted' && this.state.error?.toLowerCase().includes('microphone permission')) {
              this.state.error = null;
            }
            this.emitState();
          };
        }
        return mapped;
      } catch {
        return this.state.micPermission;
      }
    }
    return this.state.micPermission;
  }

  public setOutputMode(mode: AudioOutputMode) {
    this.outputMode = mode;
    if (this.lastOptions) {
      this.lastOptions = { ...this.lastOptions, outputMode: mode };
    }
    if (this.outputGain && this.outputCtx) {
      this.outputGain.gain.setTargetAtTime(mode === 'speaker' ? 1.45 : 1.0, this.outputCtx.currentTime, 0.02);
    }
  }

  public setMuted(muted: boolean) {
    this.state.isMuted = muted;
    if (muted) {
      this.state.micLevel = 0;
      if (this.ws && this.ws.readyState === WebSocket.OPEN && this.isSessionReady) {
        try {
          this.ws.send(JSON.stringify({ type: 'audio_stream_end' }));
        } catch (_) {}
      }
    }
    this.emitState();
  }

  private emitState() {
    this.callbacks.onStateChange?.({ ...this.state });
  }

  private clearTimers() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private startHeartbeat(ws: WebSocket, gen: number) {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
    }
    this.heartbeatTimer = window.setInterval(() => {
      if (gen !== this.connectionGeneration || ws.readyState !== WebSocket.OPEN) return;
      try {
        ws.send(JSON.stringify({ type: 'ping' }));
      } catch (_) {}
    }, HEARTBEAT_INTERVAL_MS);
  }

  private ensureOutputAudioReady() {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio API is not supported in this browser.');
    }
    if (!this.outputCtx || this.outputCtx.state === 'closed') {
      this.outputCtx = new AudioCtx({ sampleRate: 24000 });
      const compressor = this.outputCtx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.2;

      const gain = this.outputCtx.createGain();
      gain.gain.value = this.outputMode === 'speaker' ? 1.45 : 1.0;

      compressor.connect(gain);
      gain.connect(this.outputCtx.destination);
      this.outputCompressor = compressor;
      this.outputGain = gain;
    }
    if (this.outputCtx.state === 'suspended') {
      this.outputCtx.resume().catch(() => {});
    }
    // Play a 1-sample silent impulse inside the user interaction gesture to guarantee autoplay unlock
    try {
      const silentBuf = this.outputCtx.createBuffer(1, 1, 24000);
      const src = this.outputCtx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(this.outputCtx.destination);
      src.start(0);
    } catch (_) {}
  }

  private async ensureMicStream(): Promise<MediaStream> {
    if (this.mediaStream && this.mediaStream.getAudioTracks().some((t) => t.readyState === 'live')) {
      return this.mediaStream;
    }

    if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      this.state.micPermission = 'unsupported';
      throw new Error('Microphone requires an HTTPS secure connection.');
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      this.state.micPermission = 'unsupported';
      throw new Error('Microphone API is unavailable in this browser. Type your question below instead.');
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      this.mediaStream = stream;
      this.state.micPermission = 'granted';
      return stream;
    } catch (err: any) {
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.state.micPermission = 'denied';
        throw new Error(
          'Microphone permission blocked. Click the lock/site icon in your browser address bar, allow Microphone, and tap Start Live Voice again.'
        );
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        throw new Error('No microphone detected on this device. Connect a mic or headset and try again.');
      }
      if (name === 'NotReadableError' || name === 'TrackStartError') {
        throw new Error('Microphone is currently busy in another app or tab. Close the other app and try again.');
      }
      throw new Error(err?.message || 'Unable to access microphone.');
    }
  }

  public async connect(options: LiveConnectOptions): Promise<boolean> {
    this.closeSocketOnly();
    this.clearTimers();
    this.clearPlaybackQueue();

    const gen = ++this.connectionGeneration;
    this.manualDisconnect = false;
    this.fatalErrorReceived = false;
    this.goAwayPending = false;
    this.isSessionReady = false;
    this.lastOptions = { ...options };
    this.outputMode = options.outputMode;

    this.state = {
      ...this.state,
      status: 'connecting',
      isMuted: false,
      isModelSpeaking: false,
      micLevel: 0,
      liveUserTranscript: '',
      liveModelTranscript: '',
      error: null,
      modelName: LIVE_VOICE_MODEL,
      latencyMs: null,
      reconnectAttempt: 0,
    };
    this.emitState();

    try {
      // Unlock 24kHz speaker output synchronously inside user gesture
      this.ensureOutputAudioReady();

      if (options.withMic !== false) {
        const stream = await this.ensureMicStream();
        if (gen !== this.connectionGeneration || this.manualDisconnect) {
          this.cleanupMic(true);
          return false;
        }
        this.ensureMicProcessor(stream);
      }

      return await this.openWebSocket(options, gen);
    } catch (err: any) {
      if (gen !== this.connectionGeneration) return false;
      this.cleanupMic(true);
      this.state.status = 'error';
      this.state.error = err?.message || 'Unable to start Gemini Live session.';
      this.emitState();
      return false;
    }
  }

  public async reconnectNow(): Promise<boolean> {
    if (!this.lastOptions) return false;
    return this.connect(this.lastOptions);
  }

  private openWebSocket(options: LiveConnectOptions, gen: number): Promise<boolean> {
    this.closeSocketOnly();
    this.isSessionReady = false;

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const params = new URLSearchParams({
      voice: options.voiceName || 'Fenrir',
      outputMode: options.outputMode || 'speaker',
      language: options.language || 'auto',
    });
    const wsUrl = `${wsProtocol}//${window.location.host}/api/live?${params.toString()}`;

    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const settle = (value: boolean) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      };

      const handshakeTimeout = window.setTimeout(() => {
        if (gen !== this.connectionGeneration || this.isSessionReady) return;
        try {
          ws.close(4000, 'Handshake timeout');
        } catch (_) {}
      }, 12000);

      ws.onopen = () => {
        if (gen !== this.connectionGeneration || this.manualDisconnect) {
          window.clearTimeout(handshakeTimeout);
          ws.close(1000, 'Stale connection');
          settle(false);
          return;
        }
        this.startHeartbeat(ws, gen);
        ws.send(
          JSON.stringify({
            type: 'setup',
            voiceName: options.voiceName || 'Fenrir',
            audioOutputMode: options.outputMode || 'speaker',
            language: options.language || 'auto',
            equipmentContext: options.equipmentContext || null,
          })
        );
      };

      ws.onmessage = (event) => {
        if (gen !== this.connectionGeneration || this.manualDisconnect) return;
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'pong') return;

          if (msg.type === 'ready') {
            window.clearTimeout(handshakeTimeout);
            this.isSessionReady = true;
            this.goAwayPending = false;
            this.state.status = 'connected';
            this.state.modelName = msg.model || LIVE_VOICE_MODEL;
            this.state.reconnectAttempt = 0;
            this.state.error = null;
            this.emitState();
            settle(true);
            return;
          }

          if (msg.type === 'go_away') {
            // Server warned session is rotating; proactively reconnect keeping mic stream open
            this.goAwayPending = true;
            if (!this.state.isModelSpeaking) {
              this.scheduleReconnect(gen, 200, 'Refreshing live voice session...');
            }
            return;
          }

          if (msg.type === 'input_transcript' && msg.text) {
            this.state.liveUserTranscript += msg.text;
            this.lastUserSpeechAt = performance.now();
            this.firstAudioRecorded = false;
            this.emitState();
            return;
          }

          if (msg.type === 'output_transcript' && msg.text) {
            if (this.state.liveUserTranscript.trim()) {
              this.callbacks.onUserTurnFinalized?.(this.state.liveUserTranscript.trim());
              this.state.liveUserTranscript = '';
            }
            this.state.liveModelTranscript += msg.text;
            this.emitState();
            return;
          }

          if (msg.type === 'audio' && msg.data) {
            if (this.state.liveUserTranscript.trim()) {
              this.callbacks.onUserTurnFinalized?.(this.state.liveUserTranscript.trim());
              this.state.liveUserTranscript = '';
            }
            if (!this.firstAudioRecorded && this.lastUserSpeechAt > 0) {
              this.firstAudioRecorded = true;
              this.state.latencyMs = Math.max(40, Math.round(performance.now() - this.lastUserSpeechAt));
            }
            this.enqueuePcm24kAudio(msg.data);
            return;
          }

          if (msg.type === 'interrupted') {
            this.clearPlaybackQueue();
            this.finalizeModelTurn(false);
            return;
          }

          if (msg.type === 'turn_complete') {
            this.finalizeModelTurn(true);
            if (this.goAwayPending) {
              this.scheduleReconnect(gen, 250, 'Refreshing live voice session...');
            }
            return;
          }

          if (msg.type === 'error') {
            window.clearTimeout(handshakeTimeout);
            this.state.error = msg.message || 'Gemini Live session error.';
            if (msg.fatal) {
              this.fatalErrorReceived = true;
              this.state.status = 'error';
              this.cleanupMic(true);
            }
            this.emitState();
            settle(false);
            return;
          }

          if (msg.type === 'closed') {
            window.clearTimeout(handshakeTimeout);
            if (msg.recoverable === false) {
              this.fatalErrorReceived = true;
            }
          }
        } catch (err) {
          console.warn('[GeminiLiveVoiceClient] Failed to parse server message:', err);
        }
      };

      ws.onerror = () => {
        if (gen !== this.connectionGeneration || this.manualDisconnect) return;
        window.clearTimeout(handshakeTimeout);
        settle(false);
      };

      ws.onclose = (ev) => {
        window.clearTimeout(handshakeTimeout);
        if (this.heartbeatTimer !== null) {
          window.clearInterval(this.heartbeatTimer);
          this.heartbeatTimer = null;
        }
        this.isSessionReady = false;
        if (this.ws === ws) {
          this.ws = null;
        }

        if (gen !== this.connectionGeneration || this.manualDisconnect) {
          settle(false);
          return;
        }

        const isCleanClose = ev.code === 1000 && !this.goAwayPending;
        if (!isCleanClose && !this.fatalErrorReceived && this.lastOptions) {
          const attemptIdx = this.state.reconnectAttempt;
          if (attemptIdx < RECONNECT_DELAYS_MS.length) {
            const delay = RECONNECT_DELAYS_MS[attemptIdx];
            this.scheduleReconnect(gen, delay);
            settle(false);
            return;
          }
          this.state.error = this.state.error || 'Connection dropped after multiple reconnect attempts. Tap Reconnect to resume.';
          this.state.status = 'error';
        } else if (this.fatalErrorReceived) {
          this.state.status = 'error';
        } else {
          this.state.status = 'disconnected';
        }

        this.cleanupMic(true);
        this.emitState();
        settle(false);
      };
    });
  }

  private scheduleReconnect(gen: number, delayMs: number, statusMessage?: string) {
    if (gen !== this.connectionGeneration || this.manualDisconnect || !this.lastOptions) return;
    if (this.reconnectTimer !== null) return;

    const nextAttempt = this.state.reconnectAttempt + 1;
    this.state.reconnectAttempt = nextAttempt;
    this.state.status = 'reconnecting';
    this.state.error = statusMessage || null;
    this.emitState();

    this.closeSocketOnly();

    this.reconnectTimer = window.setTimeout(async () => {
      this.reconnectTimer = null;
      if (gen !== this.connectionGeneration || this.manualDisconnect || !this.lastOptions) return;
      try {
        if (this.lastOptions.withMic !== false) {
          const stream = await this.ensureMicStream();
          this.ensureMicProcessor(stream);
        }
        await this.openWebSocket(this.lastOptions, gen);
      } catch (err: any) {
        if (gen !== this.connectionGeneration) return;
        this.cleanupMic(true);
        this.state.status = 'error';
        this.state.error = err?.message || 'Reconnection failed.';
        this.emitState();
      }
    }, delayMs);
  }

  private ensureMicProcessor(stream: MediaStream) {
    if (this.processor && this.inputCtx && this.inputCtx.state !== 'closed') {
      if (this.inputCtx.state === 'suspended') {
        this.inputCtx.resume().catch(() => {});
      }
      this.state.isMicActive = true;
      return;
    }

    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.inputCtx = new AudioCtx({ sampleRate: 16000 });
    if (this.inputCtx.state === 'suspended') {
      this.inputCtx.resume().catch(() => {});
    }

    const source = this.inputCtx.createMediaStreamSource(stream);
    const processor = this.inputCtx.createScriptProcessor(2048, 1, 1);
    const silentGain = this.inputCtx.createGain();
    silentGain.gain.value = 0;

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(this.inputCtx.destination);

    this.processor = processor;
    this.micSilentGain = silentGain;
    this.state.isMicActive = true;
    this.emitState();

    const actualSampleRate = this.inputCtx.sampleRate || 16000;

    processor.onaudioprocess = (event) => {
      const inputData = event.inputBuffer.getChannelData(0);

      let sumSquares = 0;
      for (let i = 0; i < inputData.length; i++) {
        sumSquares += inputData[i] * inputData[i];
      }
      const rms = Math.sqrt(sumSquares / inputData.length);
      const level = this.state.isMuted ? 0 : Math.min(100, Math.round(rms * 420));
      if (Math.abs(level - this.state.micLevel) >= 3) {
        this.state.micLevel = level;
        this.emitState();
      }

      if (this.state.isMuted || !this.isSessionReady || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
        return;
      }

      if (rms > 0.015) {
        this.lastUserSpeechAt = performance.now();
        this.firstAudioRecorded = false;
      }

      const pcm16k = this.resampleTo16kInt16(inputData, actualSampleRate);
      const base64Pcm = this.int16ToBase64(pcm16k);
      try {
        this.ws.send(JSON.stringify({ type: 'audio', data: base64Pcm }));
      } catch (_) {}
    };
  }

  private resampleTo16kInt16(input: Float32Array, inputRate: number): Int16Array {
    if (inputRate === 16000) {
      const out = new Int16Array(input.length);
      for (let i = 0; i < input.length; i++) {
        const s = Math.max(-1, Math.min(1, input[i]));
        out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return out;
    }

    const ratio = inputRate / 16000;
    const newLength = Math.round(input.length / ratio);
    const out = new Int16Array(newLength);
    for (let i = 0; i < newLength; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = input[idx] ?? 0;
      const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
      const sample = Math.max(-1, Math.min(1, s0 + frac * (s1 - s0)));
      out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    }
    return out;
  }

  private int16ToBase64(pcm: Int16Array): string {
    const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  private base64ToInt16(base64: string): Int16Array {
    const binary = atob(base64);
    const byteLen = binary.length;
    const buffer = new ArrayBuffer(byteLen);
    const view = new Uint8Array(buffer);
    for (let i = 0; i < byteLen; i++) {
      view[i] = binary.charCodeAt(i);
    }
    return new Int16Array(buffer);
  }

  private enqueuePcm24kAudio(base64Pcm: string) {
    if (!this.outputCtx || this.outputCtx.state === 'closed') {
      this.ensureOutputAudioReady();
    }
    if (!this.outputCtx || !this.outputCompressor) return;
    if (this.outputCtx.state === 'suspended') {
      this.outputCtx.resume().catch(() => {});
    }

    const pcm16 = this.base64ToInt16(base64Pcm);
    if (pcm16.length === 0) return;
    this.currentTurnPcmChunks.push(pcm16);

    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i] / 32768;
    }

    const audioBuffer = this.outputCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = this.outputCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.outputCompressor);

    const now = this.outputCtx.currentTime;
    const startAt = Math.max(now + 0.01, this.nextStartTime);
    this.nextStartTime = startAt + audioBuffer.duration;

    this.activeSources.add(source);
    if (!this.state.isModelSpeaking) {
      this.state.isModelSpeaking = true;
      this.emitState();
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0 && this.state.isModelSpeaking) {
        this.state.isModelSpeaking = false;
        this.emitState();
      }
    };

    source.start(startAt);
  }

  public clearPlaybackQueue() {
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch (_) {}
    }
    this.activeSources.clear();
    this.nextStartTime = 0;
    if (this.state.isModelSpeaking) {
      this.state.isModelSpeaking = false;
      this.emitState();
    }
  }

  private finalizeModelTurn(includeWav: boolean) {
    const transcript = this.state.liveModelTranscript.trim();
    const chunks = this.currentTurnPcmChunks;
    this.currentTurnPcmChunks = [];
    this.state.liveModelTranscript = '';

    let wavBase64: string | undefined;
    if (includeWav && chunks.length > 0) {
      wavBase64 = this.pcmChunksToWavBase64(chunks, 24000);
    }

    if (transcript || wavBase64) {
      this.callbacks.onModelTurnFinalized?.(
        transcript || 'Spoken response delivered via Gemini Live.',
        wavBase64
      );
    }
    this.emitState();
  }

  private pcmChunksToWavBase64(chunks: Int16Array[], sampleRate: number): string {
    const totalSamples = chunks.reduce((acc, c) => acc + c.length, 0);
    const dataByteLen = totalSamples * 2;
    const wavBuffer = new ArrayBuffer(44 + dataByteLen);
    const view = new DataView(wavBuffer);

    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataByteLen, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataByteLen, true);

    let offset = 44;
    for (const chunk of chunks) {
      for (let i = 0; i < chunk.length; i++) {
        view.setInt16(offset, chunk[i], true);
        offset += 2;
      }
    }

    const bytes = new Uint8Array(wavBuffer);
    let binary = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      binary += String.fromCharCode(...bytes.subarray(i, i + step));
    }
    return btoa(binary);
  }

  public sendText(text: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.isSessionReady || !text.trim()) {
      return false;
    }
    this.ensureOutputAudioReady();
    this.lastUserSpeechAt = performance.now();
    this.firstAudioRecorded = false;
    this.ws.send(JSON.stringify({ type: 'text', text: text.trim() }));
    return true;
  }

  private closeSocketOnly() {
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'end' }));
          this.ws.close(1000, 'Client reset');
        } else if (this.ws.readyState === WebSocket.CONNECTING) {
          this.ws.close();
        }
      } catch (_) {}
      this.ws = null;
    }
    this.isSessionReady = false;
  }

  private cleanupMic(stopTracks: boolean) {
    if (this.processor) {
      try {
        this.processor.onaudioprocess = null;
        this.processor.disconnect();
      } catch (_) {}
      this.processor = null;
    }
    if (this.micSilentGain) {
      try {
        this.micSilentGain.disconnect();
      } catch (_) {}
      this.micSilentGain = null;
    }
    if (stopTracks && this.mediaStream) {
      try {
        this.mediaStream.getTracks().forEach((t) => t.stop());
      } catch (_) {}
      this.mediaStream = null;
    }
    if (this.inputCtx) {
      try {
        this.inputCtx.close().catch(() => {});
      } catch (_) {}
      this.inputCtx = null;
    }
    this.state.isMicActive = false;
    this.state.micLevel = 0;
  }

  public disconnect() {
    this.connectionGeneration++;
    this.manualDisconnect = true;
    this.goAwayPending = false;
    this.clearTimers();
    this.clearPlaybackQueue();
    this.cleanupMic(true);
    this.closeSocketOnly();
    this.currentTurnPcmChunks = [];
    this.state.status = 'disconnected';
    this.state.isMicActive = false;
    this.state.isMuted = false;
    this.state.reconnectAttempt = 0;
    this.state.liveUserTranscript = '';
    this.state.liveModelTranscript = '';
    this.emitState();
  }
}

export const liveVoiceClient = new GeminiLiveVoiceClient();
