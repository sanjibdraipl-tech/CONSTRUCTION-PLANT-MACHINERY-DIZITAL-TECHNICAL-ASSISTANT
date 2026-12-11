/**
 * PLANTMITRA - Gemini Live Audio-to-Audio Client (`gemini-4-live`)
 * Real-time bidirectional PCM streaming over WebSocket (/api/live):
 * - Input: 16kHz mono 16-bit PCM (with hardware sample-rate resampling + echo cancellation)
 * - Output: 24kHz mono 16-bit PCM gaplessly scheduled via AudioContext + Compressor + GainNode boost
 * - Supports instant barge-in interruption, live input/output transcriptions, mute toggle, and zero-cost WAV replay
 */

import { AudioOutputMode } from './voiceAgent';
import { Equipment } from '../types';

export type LiveConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface LiveVoiceState {
  status: LiveConnectionStatus;
  isMicActive: boolean;
  isMuted: boolean;
  isModelSpeaking: boolean;
  micLevel: number; // 0-100
  liveUserTranscript: string;
  liveModelTranscript: string;
  error: string | null;
  modelName: string;
  latencyMs: number | null;
}

export interface LiveVoiceCallbacks {
  onStateChange?: (state: LiveVoiceState) => void;
  onUserTurnFinalized?: (text: string) => void;
  onModelTurnFinalized?: (text: string, wavDataUri?: string) => void;
}

class GeminiLiveVoiceClient {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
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

  private state: LiveVoiceState = {
    status: 'disconnected',
    isMicActive: false,
    isMuted: false,
    isModelSpeaking: false,
    micLevel: 0,
    liveUserTranscript: '',
    liveModelTranscript: '',
    error: null,
    modelName: 'gemini-4-live',
    latencyMs: null,
  };

  public getState(): LiveVoiceState {
    return { ...this.state };
  }

  public setCallbacks(callbacks: LiveVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  public setOutputMode(mode: AudioOutputMode) {
    this.outputMode = mode;
    if (this.outputGain && this.outputCtx) {
      this.outputGain.gain.setTargetAtTime(mode === 'speaker' ? 1.45 : 1.0, this.outputCtx.currentTime, 0.02);
    }
  }

  public setMuted(muted: boolean) {
    this.state.isMuted = muted;
    if (muted) {
      this.state.micLevel = 0;
    }
    this.emitState();
  }

  private emitState() {
    this.callbacks.onStateChange?.({ ...this.state });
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
      this.outputGain = gain;

      // Connect buffers to compressor upstream; store compressor via gain connection helper
      this.outputCompressor = compressor;
    }
    if (this.outputCtx.state === 'suspended') {
      this.outputCtx.resume().catch(() => {});
    }
  }

  private outputCompressor: DynamicsCompressorNode | null = null;

  public async connect(options: {
    voiceName: string;
    outputMode: AudioOutputMode;
    equipmentContext?: Equipment;
    withMic?: boolean;
  }): Promise<boolean> {
    this.disconnect();
    this.outputMode = options.outputMode;
    this.state = {
      status: 'connecting',
      isMicActive: false,
      isMuted: false,
      isModelSpeaking: false,
      micLevel: 0,
      liveUserTranscript: '',
      liveModelTranscript: '',
      error: null,
      modelName: 'gemini-4-live',
      latencyMs: null,
    };
    this.emitState();

    try {
      // Unlock & prepare 24kHz speaker output synchronously on user tap
      this.ensureOutputAudioReady();

      // Request microphone stream with hardware echo cancellation (critical for speaker mode without headphones)
      const withMic = options.withMic !== false;
      if (withMic) {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
          throw new Error('Microphone API unavailable. Allow HTTPS/mic permission or type below.');
        }
        this.mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      }

      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProtocol}//${window.location.host}/api/live?voice=${encodeURIComponent(
        options.voiceName || 'Fenrir'
      )}&outputMode=${encodeURIComponent(options.outputMode)}`;

      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      return await new Promise<boolean>((resolve) => {
        let settled = false;

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'setup',
              voiceName: options.voiceName || 'Fenrir',
              audioOutputMode: options.outputMode,
              equipmentContext: options.equipmentContext || null,
            })
          );

          if (this.mediaStream) {
            this.startMicStreaming(this.mediaStream);
          }
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);

            if (msg.type === 'ready') {
              this.state.status = 'connected';
              this.state.modelName = msg.model || 'gemini-4-live';
              this.state.error = null;
              this.emitState();
              if (!settled) {
                settled = true;
                resolve(true);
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
              // Finalize user turn once model begins responding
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
              return;
            }

            if (msg.type === 'error') {
              this.state.status = 'error';
              this.state.error = msg.message || 'Gemini Live session error.';
              this.emitState();
              if (!settled) {
                settled = true;
                resolve(false);
              }
              return;
            }

            if (msg.type === 'closed') {
              if (this.state.status !== 'error') {
                this.state.status = 'disconnected';
              }
              this.cleanupMic();
              this.emitState();
              if (!settled) {
                settled = true;
                resolve(false);
              }
            }
          } catch (err) {
            console.warn('[GeminiLiveVoiceClient] Failed to parse server message:', err);
          }
        };

        ws.onerror = () => {
          this.state.status = 'error';
          this.state.error = 'WebSocket connection to Gemini Live server failed.';
          this.cleanupMic();
          this.emitState();
          if (!settled) {
            settled = true;
            resolve(false);
          }
        };

        ws.onclose = () => {
          this.cleanupMic();
          if (this.state.status !== 'error') {
            this.state.status = 'disconnected';
          }
          this.state.isMicActive = false;
          this.emitState();
          if (!settled) {
            settled = true;
            resolve(false);
          }
        };
      });
    } catch (err: any) {
      const errName = err?.name || '';
      const friendlyMsg =
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
          ? 'Microphone permission blocked. Allow mic access in browser settings (lock icon) to use Gemini Live voice.'
          : err?.message || 'Unable to start Gemini Live session.';
      this.cleanupMic();
      this.state.status = 'error';
      this.state.error = friendlyMsg;
      this.emitState();
      return false;
    }
  }

  private startMicStreaming(stream: MediaStream) {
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
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

      const inputData = event.inputBuffer.getChannelData(0);

      // Compute RMS level for live UI visualizer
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

      if (this.state.isMuted) return;

      if (rms > 0.015) {
        this.lastUserSpeechAt = performance.now();
        this.firstAudioRecorded = false;
      }

      const pcm16k = this.resampleTo16kInt16(inputData, actualSampleRate);
      const base64Pcm = this.int16ToBase64(pcm16k);
      this.ws.send(JSON.stringify({ type: 'audio', data: base64Pcm }));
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
    this.ensureOutputAudioReady();
    if (!this.outputCtx || !this.outputCompressor) return;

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
    this.state.isModelSpeaking = false;
    this.emitState();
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
        transcript || 'Spoken engineering response delivered via Gemini Live audio.',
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
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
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
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !text.trim()) return false;
    this.lastUserSpeechAt = performance.now();
    this.firstAudioRecorded = false;
    this.ws.send(JSON.stringify({ type: 'text', text: text.trim() }));
    return true;
  }

  private cleanupMic() {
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
    if (this.mediaStream) {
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
    this.clearPlaybackQueue();
    this.cleanupMic();
    this.currentTurnPcmChunks = [];
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'end' }));
        }
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }
    this.state.status = 'disconnected';
    this.state.isMicActive = false;
    this.state.isMuted = false;
    this.state.liveUserTranscript = '';
    this.state.liveModelTranscript = '';
    this.emitState();
  }
}

export const liveVoiceClient = new GeminiLiveVoiceClient();
