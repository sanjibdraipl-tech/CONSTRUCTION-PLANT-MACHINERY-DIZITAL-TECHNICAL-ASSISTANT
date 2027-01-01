/**
 * PLANTMITRA - Gemini Live Real-Time Two-Way Audio Client (`gemini-3.8-live`)
 * Mobile-hardened across all 4 stages:
 *   1. Mobile browser: single native-rate AudioContext (unlocked synchronously on tap),
 *      AudioWorklet PCM capture (with ScriptProcessorNode fallback), anti-aliased 16kHz downsampling,
 *      flexible getUserMedia constraints with { audio: true } fallback, and in-app WebView warning.
 *   2. WebSocket (WSS): explicit ws_connected ack, 20s mobile handshake timeout,
 *      automatic reconnect on mobile network flickers ('online' + 'visibilitychange').
 *   3. Gemini Live AI: server-verified gemini-3.8-live (v1beta), live transcripts, barge-in, goAway rollover.
 *   4. Mobile speaker: handles both 'suspended' and 'interrupted' AudioContext states,
 *      50ms mobile jitter buffer, DynamicsCompressor + GainNode boost, and automatic
 *      HTMLAudioElement WAV fallback / one-tap "Enable Speaker" recovery when autoplay is blocked.
 */

import { AudioOutputMode, VoiceLanguage } from './voiceAgent';
import { Equipment } from '../types';

export const LIVE_VOICE_MODEL = 'gemini-3.8-live';

export type LiveConnectionStatus = 'disconnected' | 'connecting' | 'reconnecting' | 'connected' | 'error';
export type LiveDisplayStatus =
  | 'Connecting'
  | 'Connected'
  | 'Listening'
  | 'AI Responding'
  | 'Reconnecting'
  | 'Disconnected';
export type MicPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';
export type PipelineStepState = 'idle' | 'pending' | 'ok' | 'warn' | 'error';
export type SessionResumptionStatus = 'none' | 'active' | 'resuming' | 'resumed' | 'failed';
export type LiveAuthStatus = 'idle' | 'verifying' | 'valid' | 'expired' | 'missing_backend' | 'failed';
export type AudioInputEngine = 'AudioWorklet' | 'ScriptProcessor' | 'none';
export type AudioOutputStatus = 'idle' | 'running' | 'suspended' | 'interrupted' | 'fallback_wav';

export interface LivePipelineStatus {
  mic: PipelineStepState;
  ws: PipelineStepState;
  ai: PipelineStepState;
  speaker: PipelineStepState;
}

export interface LiveConnectOptions {
  voiceName: string;
  outputMode: AudioOutputMode;
  language?: VoiceLanguage;
  equipmentContext?: Equipment;
  withMic?: boolean;
}

export interface LiveVoiceState {
  status: LiveConnectionStatus;
  displayStatus: LiveDisplayStatus;
  micPermission: MicPermissionState;
  isMicActive: boolean;
  isMuted: boolean;
  isModelSpeaking: boolean;
  speakerBlocked: boolean;
  micLevel: number; // 0-100 live RMS input volume
  liveUserTranscript: string;
  liveModelTranscript: string;
  error: string | null;
  audioError: string | null;
  modelName: string;
  latencyMs: number | null;
  reconnectAttempt: number;
  maxReconnectAttempts: number;
  resumptionStatus: SessionResumptionStatus;
  hasSessionHandle: boolean;
  wsReadyState: string;
  wsTarget: string;
  authStatus: LiveAuthStatus;
  setupComplete: boolean;
  audioInputEngine: AudioInputEngine;
  audioOutputStatus: AudioOutputStatus;
  internetStatus: 'online' | 'offline';
  networkType: string;
  deviceLabel: string;
  lastCloseCode: number | null;
  lastCloseReason: string | null;
  lastGoAwayTimeLeft: string | null;
  pipeline: LivePipelineStatus;
}

export interface LiveVoiceCallbacks {
  onStateChange?: (state: LiveVoiceState) => void;
  onUserTurnFinalized?: (text: string) => void;
  onModelTurnFinalized?: (text: string, wavBase64?: string) => void;
}

const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 16000];
const HEARTBEAT_INTERVAL_MS = 20000;
const HANDSHAKE_TIMEOUT_MS = 20000;
const AUTH_TIMEOUT_MS = 6000;
const WS_MAX_BUFFERED_BYTES = 256 * 1024;
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const WORKLET_PROCESSOR_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = [];
    this._targetSize = 2048;
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const ch = input[0];
    for (let i = 0; i < ch.length; i++) {
      this._buffer.push(ch[i]);
    }
    while (this._buffer.length >= this._targetSize) {
      const slice = new Float32Array(this._buffer.splice(0, this._targetSize));
      this.port.postMessage(slice, [slice.buffer]);
    }
    return true;
  }
}
registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
`;

function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile|Redmi|MIUI/i.test(navigator.userAgent || '');
}

function isEmbeddedWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|Line\/|Twitter|WhatsApp|Snapchat|; wv\)/i.test(ua);
}

function detectDeviceBrowserLabel(): string {
  if (typeof navigator === 'undefined') return 'Unknown';
  const ua = navigator.userAgent || '';
  const os = /Android/i.test(ua)
    ? /Redmi|MIUI|Xiaomi/i.test(ua)
      ? 'Android (Redmi/MIUI)'
      : 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS X/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'Unknown OS';
  const browser = isEmbeddedWebView()
    ? 'In-App WebView'
    : /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua) && !/OPR\//i.test(ua)
    ? 'Chrome'
    : /Firefox\//i.test(ua)
    ? 'Firefox'
    : /Safari\//i.test(ua)
    ? 'Safari'
    : 'Browser';
  return `${os} • ${browser}${isMobileBrowser() ? ' (Mobile)' : ' (Desktop)'}`;
}

function getNetworkEffectiveType(): string {
  if (typeof navigator === 'undefined') return 'unknown';
  const conn = (navigator as unknown as { connection?: { effectiveType?: string; type?: string } }).connection;
  return conn?.effectiveType || conn?.type || (navigator.onLine ? 'connected' : 'offline');
}

function resolveBackendEndpoints(): { apiBase: string; wsBase: string; wsTargetLabel: string } {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  const configuredApi = (env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const configuredWs = (env.VITE_LIVE_WS_URL || '').trim().replace(/\/+$/, '');

  if (typeof window === 'undefined') {
    return { apiBase: configuredApi, wsBase: configuredWs, wsTargetLabel: configuredWs || '/api/live' };
  }

  const defaultProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const apiBase = configuredApi || '';

  let wsBase = configuredWs;
  if (!wsBase) {
    if (configuredApi) {
      try {
        const u = new URL(configuredApi);
        wsBase = `${u.protocol === 'https:' ? 'wss:' : 'ws:'}//${u.host}/api/live`;
      } catch {
        wsBase = `${defaultProto}//${window.location.host}/api/live`;
      }
    } else {
      wsBase = `${defaultProto}//${window.location.host}/api/live`;
    }
  }

  return { apiBase, wsBase, wsTargetLabel: wsBase };
}

class GeminiLiveVoiceClient {
  private ws: WebSocket | null = null;

  // Single shared AudioContext avoids Android/iOS dual-context muting & VOICE_COMMUNICATION routing glitches
  private audioCtx: AudioContext | null = null;
  private outputCompressor: DynamicsCompressorNode | null = null;
  private outputGain: GainNode | null = null;
  private fallbackAudioEl: HTMLAudioElement | null = null;
  private fallbackBlobUrl: string | null = null;

  private mediaStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private workletBlobUrl: string | null = null;
  private workletLoaded = false;
  private scriptProcessor: ScriptProcessorNode | null = null;
  private micSilentGain: GainNode | null = null;

  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private nextStartTime = 0;
  private currentTurnPcmChunks: Int16Array[] = [];
  private heardAnyWebAudioThisTurn = false;
  private lastUserSpeechAt = 0;
  private firstAudioRecorded = false;
  private outputMode: AudioOutputMode = 'speaker';
  private callbacks: LiveVoiceCallbacks = {};

  private isSessionReady = false;
  private isConnecting = false;
  private pendingMicPromise: Promise<MediaStream> | null = null;
  private latestSessionHandle: string | null = null;
  private authTicket: string | null = null;
  private authTicketExpiresAt = 0;
  private lastPongAt = 0;
  private stalePingTimer: number | null = null;
  private manualDisconnect = false;
  private fatalErrorReceived = false;
  private connectionGeneration = 0;
  private lastOptions: LiveConnectOptions | null = null;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private goAwayPending = false;
  private permissionChecked = false;
  private lifecycleListenersAttached = false;
  private lastMicEmitAt = 0;
  private usedFallbackWavThisTurn = false;

  private state: LiveVoiceState = {
    status: 'disconnected',
    displayStatus: 'Disconnected',
    micPermission: 'unknown',
    isMicActive: false,
    isMuted: false,
    isModelSpeaking: false,
    speakerBlocked: false,
    micLevel: 0,
    liveUserTranscript: '',
    liveModelTranscript: '',
    error: null,
    audioError: null,
    modelName: LIVE_VOICE_MODEL,
    latencyMs: null,
    reconnectAttempt: 0,
    maxReconnectAttempts: RECONNECT_DELAYS_MS.length,
    resumptionStatus: 'none',
    hasSessionHandle: false,
    wsReadyState: 'CLOSED',
    wsTarget: resolveBackendEndpoints().wsTargetLabel,
    authStatus: 'idle',
    setupComplete: false,
    audioInputEngine: 'none',
    audioOutputStatus: 'idle',
    internetStatus: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online',
    networkType: getNetworkEffectiveType(),
    deviceLabel: detectDeviceBrowserLabel(),
    lastCloseCode: null,
    lastCloseReason: null,
    lastGoAwayTimeLeft: null,
    pipeline: {
      mic: 'idle',
      ws: 'idle',
      ai: 'idle',
      speaker: 'idle',
    },
  };

  constructor() {
    this.attachLifecycleListeners();
  }

  private formatWsReadyState(ws: WebSocket | null): string {
    if (!ws) return 'CLOSED';
    switch (ws.readyState) {
      case WebSocket.CONNECTING:
        return 'CONNECTING';
      case WebSocket.OPEN:
        return 'OPEN';
      case WebSocket.CLOSING:
        return 'CLOSING';
      default:
        return 'CLOSED';
    }
  }

  private computeDisplayStatus(): LiveDisplayStatus {
    if (this.state.status === 'connecting') return 'Connecting';
    if (this.state.status === 'reconnecting') return 'Reconnecting';
    if (this.state.status === 'connected') {
      if (this.state.isModelSpeaking) return 'AI Responding';
      if (this.state.isMicActive && !this.state.isMuted) return 'Listening';
      return 'Connected';
    }
    return 'Disconnected';
  }

  private attachLifecycleListeners() {
    if (this.lifecycleListenersAttached || typeof window === 'undefined') return;
    this.lifecycleListenersAttached = true;

    const resumeAudioIfNeeded = () => {
      if (!this.audioCtx || this.audioCtx.state === 'closed') return;
      const s = this.audioCtx.state as string;
      if (s === 'suspended' || s === 'interrupted') {
        this.audioCtx
          .resume()
          .then(() => {
            if (this.audioCtx?.state === 'running') {
              this.state.speakerBlocked = false;
              this.state.audioError = null;
              if (this.state.pipeline.speaker === 'warn') {
                this.state.pipeline = { ...this.state.pipeline, speaker: 'ok' };
              }
              this.emitState();
            }
          })
          .catch((err) => {
            this.state.audioError = err?.message || 'Could not resume AudioContext.';
            console.warn('[PlantMitra Live] Audio resume warning:', err);
          });
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        // Tell Gemini Live the current user audio segment paused while Android Chrome freezes the tab
        if (this.ws && this.ws.readyState === WebSocket.OPEN && this.isSessionReady && !this.state.isMuted) {
          this.sendAudioStreamEnd();
        }
        return;
      }

      if (document.visibilityState === 'visible') {
        resumeAudioIfNeeded();
        if (this.manualDisconnect || !this.lastOptions || this.fatalErrorReceived) return;

        if (this.state.status === 'connected' && this.ws && this.ws.readyState === WebSocket.OPEN) {
          // Probe for stale half-open TCP sockets after MIUI/Android background sleep
          const probeSentAt = Date.now();
          try {
            this.ws.send(JSON.stringify({ type: 'ping' }));
            if (this.stalePingTimer !== null) window.clearTimeout(this.stalePingTimer);
            this.stalePingTimer = window.setTimeout(() => {
              this.stalePingTimer = null;
              if (
                !this.manualDisconnect &&
                this.state.status === 'connected' &&
                this.lastPongAt < probeSentAt
              ) {
                console.warn('[PlantMitra Live] Stale WebSocket detected after tab resume — reconnecting with session handle.');
                this.scheduleReconnect(
                  this.connectionGeneration,
                  200,
                  'Resuming interrupted voice session...'
                );
              }
            }, 4000);
          } catch {
            this.scheduleReconnect(this.connectionGeneration, 200, 'Resuming interrupted voice session...');
          }
        } else if (this.state.status === 'error') {
          this.scheduleReconnect(this.connectionGeneration, 300, 'Resuming live voice connection...');
        }
      }
    });

    window.addEventListener('offline', () => {
      if (this.manualDisconnect || !this.lastOptions) return;
      console.warn('[PlantMitra Live] Browser went offline.');
      this.clearTimers();
      this.state.error = 'Mobile network offline — waiting for signal to resume...';
      this.state.status = 'reconnecting';
      this.setPipeline({ ws: 'warn', ai: 'idle' });
      this.emitState();
    });

    window.addEventListener('online', () => {
      if (
        !this.manualDisconnect &&
        this.lastOptions &&
        !this.fatalErrorReceived &&
        (this.state.status === 'reconnecting' || this.state.status === 'error')
      ) {
        console.log('[PlantMitra Live] Network restored — reconnecting with session resumption.');
        this.clearTimers();
        this.state.reconnectAttempt = 0;
        this.scheduleReconnect(this.connectionGeneration, 200, 'Network restored. Resuming voice session...');
      }
    });

    window.addEventListener('pageshow', resumeAudioIfNeeded);
  }

  public getState(): LiveVoiceState {
    return {
      ...this.state,
      displayStatus: this.computeDisplayStatus(),
      wsReadyState: this.formatWsReadyState(this.ws),
      pipeline: { ...this.state.pipeline },
    };
  }

  public setCallbacks(callbacks: LiveVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  private setPipeline(patch: Partial<LivePipelineStatus>) {
    this.state.pipeline = { ...this.state.pipeline, ...patch };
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
              this.setPipeline({ mic: 'error' });
              this.state.error =
                'Microphone permission denied. Allow Microphone in your browser site settings (lock icon) and reconnect.';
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
    if (this.outputGain && this.audioCtx && this.audioCtx.state !== 'closed') {
      this.outputGain.gain.setTargetAtTime(mode === 'speaker' ? 1.55 : 1.0, this.audioCtx.currentTime, 0.02);
    }
  }

  public sendAudioStreamEnd() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.isSessionReady) {
      try {
        this.ws.send(JSON.stringify({ type: 'audio_stream_end' }));
      } catch (_) {}
    }
  }

  public setMuted(muted: boolean) {
    this.state.isMuted = muted;
    if (muted) {
      this.state.micLevel = 0;
      this.sendAudioStreamEnd();
    }
    this.emitState();
  }

  private emitState() {
    this.state.displayStatus = this.computeDisplayStatus();
    this.state.wsReadyState = this.formatWsReadyState(this.ws);
    this.state.hasSessionHandle = Boolean(this.latestSessionHandle);
    this.state.setupComplete = this.isSessionReady;
    this.state.internetStatus = typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online';
    this.state.networkType = getNetworkEffectiveType();
    if (this.usedFallbackWavThisTurn && this.state.isModelSpeaking) {
      this.state.audioOutputStatus = 'fallback_wav';
    } else if (this.audioCtx) {
      const s = this.audioCtx.state as string;
      this.state.audioOutputStatus =
        s === 'running' ? 'running' : s === 'interrupted' ? 'interrupted' : s === 'suspended' ? 'suspended' : 'idle';
    } else {
      this.state.audioOutputStatus = 'idle';
    }
    this.callbacks.onStateChange?.(this.getState());
  }

  /**
   * Pre-flight check against /api/live/auth to:
   * 1. Immediately detect static-only hosting (e.g., Netlify without a Node WebSocket server).
   * 2. Verify backend Gemini credentials are configured without exposing any API key.
   * 3. Fetch/refresh a short-lived HMAC session ticket held only in JS memory.
   */
  private async verifyAuthAndBackend(forceRefresh = false): Promise<{ ok: boolean; fatal?: boolean; error?: string }> {
    const now = Date.now();
    if (!forceRefresh && this.authTicket && this.authTicketExpiresAt - now > 30_000) {
      this.state.authStatus = 'valid';
      return { ok: true };
    }

    const { apiBase } = resolveBackendEndpoints();
    const authUrl = `${apiBase}/api/live/auth`;
    this.state.authStatus = 'verifying';
    this.emitState();

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);

    try {
      const res = await fetch(authUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        cache: 'no-store',
      });
      const contentType = res.headers.get('content-type') || '';

      // Classic Netlify / static-host symptom: SPA fallback returns index.html (text/html) or 404/405 for /api/*
      if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
        this.authTicket = null;
        this.authTicketExpiresAt = 0;
        this.state.authStatus = 'missing_backend';
        const isNetlify = typeof window !== 'undefined' && /netlify\.app$/i.test(window.location.hostname);
        const msg = isNetlify
          ? 'Voice WebSocket backend (/api/live) is not hosted on this Netlify static site. Open the full-stack app URL or set VITE_API_BASE_URL to your Node backend server.'
          : `Voice backend endpoint (/api/live/auth) unavailable on ${window.location.host} (HTTP ${res.status}, ${contentType || 'non-JSON'}). This host cannot serve WebSocket voice.`;
        return { ok: false, fatal: true, error: msg };
      }

      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.authConfigured) {
        this.authTicket = null;
        this.authTicketExpiresAt = 0;
        this.state.authStatus = 'failed';
        return {
          ok: false,
          fatal: res.status === 503,
          error: data?.error || `Voice authentication check failed (HTTP ${res.status}).`,
        };
      }

      this.authTicket = typeof data.ticket === 'string' ? data.ticket : null;
      this.authTicketExpiresAt = typeof data.expiresAt === 'number' ? data.expiresAt : Date.now() + 240_000;
      this.state.authStatus = 'valid';
      return { ok: true };
    } catch (err: any) {
      this.state.authStatus = 'failed';
      if (err?.name === 'AbortError') {
        return {
          ok: false,
          fatal: false,
          error: 'Backend auth check timed out. Check your connection and retry.',
        };
      }
      return {
        ok: false,
        fatal: false,
        error: `Could not reach voice backend (${err?.message || 'network error'}).`,
      };
    } finally {
      window.clearTimeout(timeoutId);
    }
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
    if (this.stalePingTimer !== null) {
      window.clearTimeout(this.stalePingTimer);
      this.stalePingTimer = null;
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

  /**
   * Synchronously initialize & unlock the single shared AudioContext + fallback HTMLAudioElement
   * inside a user gesture so mobile Chrome / Redmi / iOS Safari never block mic or speaker audio.
   */
  private ensureSharedAudioContext(): AudioContext {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio API is not supported in this browser.');
    }

    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      // Use device native sample rate (typically 48kHz / 44.1kHz on mobile) to avoid silent failures on Android/iOS
      this.audioCtx = new AudioCtx();
      this.workletLoaded = false;

      const compressor = this.audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.2;

      const gain = this.audioCtx.createGain();
      gain.gain.value = this.outputMode === 'speaker' ? 1.55 : 1.0;

      compressor.connect(gain);
      gain.connect(this.audioCtx.destination);
      this.outputCompressor = compressor;
      this.outputGain = gain;

      this.audioCtx.onstatechange = () => {
        if (!this.audioCtx) return;
        const st = this.audioCtx.state as string;
        if (st === 'running') {
          if (this.state.speakerBlocked || this.state.pipeline.speaker === 'warn') {
            this.state.speakerBlocked = false;
            this.setPipeline({ speaker: this.state.isModelSpeaking ? 'ok' : 'ok' });
            this.emitState();
          }
        } else if ((st === 'suspended' || st === 'interrupted') && this.isSessionReady) {
          this.state.speakerBlocked = true;
          this.setPipeline({ speaker: 'warn' });
          this.emitState();
        }
      };
    }

    const ctxState = this.audioCtx.state as string;
    if (ctxState === 'suspended' || ctxState === 'interrupted') {
      this.audioCtx.resume().catch(() => {});
    }

    // Play a 1-sample silent buffer synchronously to guarantee mobile speaker unlock
    try {
      const silentBuf = this.audioCtx.createBuffer(1, 1, this.audioCtx.sampleRate);
      const src = this.audioCtx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(this.audioCtx.destination);
      src.start(0);
    } catch (_) {}

    // Also unlock persistent HTMLAudioElement for fallback WAV playback on strict mobile browsers
    try {
      if (!this.fallbackAudioEl) {
        this.fallbackAudioEl = new Audio();
        this.fallbackAudioEl.preload = 'auto';
        (this.fallbackAudioEl as any).playsInline = true;
      }
      this.fallbackAudioEl.volume = 1.0;
      this.fallbackAudioEl.muted = false;
      if (!this.state.isModelSpeaking) {
        this.fallbackAudioEl.src = SILENT_WAV_DATA_URI;
        const p = this.fallbackAudioEl.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!this.state.isModelSpeaking && this.fallbackAudioEl?.src === SILENT_WAV_DATA_URI) {
              this.fallbackAudioEl.pause();
            }
          }).catch(() => {});
        }
      }
    } catch (_) {}

    return this.audioCtx;
  }

  /**
   * User-triggered recovery action when mobile browser pauses/blocks speaker output.
   */
  public async unlockSpeaker(): Promise<boolean> {
    try {
      const ctx = this.ensureSharedAudioContext();
      if ((ctx.state as string) !== 'running') {
        await Promise.race([
          ctx.resume(),
          new Promise<void>((r) => window.setTimeout(r, 1200)),
        ]);
      }
      const ok = ctx.state === 'running';
      this.state.speakerBlocked = !ok;
      this.setPipeline({ speaker: ok ? 'ok' : 'warn' });
      this.emitState();
      return ok;
    } catch {
      return false;
    }
  }

  private async ensureMicStream(): Promise<MediaStream> {
    if (this.mediaStream && this.mediaStream.getAudioTracks().some((t) => t.readyState === 'live')) {
      return this.mediaStream;
    }
    // Single-flight lock prevents duplicate getUserMedia() prompts/streams on rapid mobile double-taps
    if (this.pendingMicPromise) {
      return this.pendingMicPromise;
    }

    const acquire = async (): Promise<MediaStream> => {
      if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
        this.state.micPermission = 'unsupported';
        this.state.audioError = 'HTTPS required for mobile microphone.';
        this.setPipeline({ mic: 'error' });
        throw new Error('Mobile microphone requires an HTTPS secure link. Open the https:// app URL in Chrome or Safari.');
      }

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        this.state.micPermission = 'unsupported';
        this.state.audioError = 'getUserMedia API unavailable.';
        this.setPipeline({ mic: 'error' });
        if (isEmbeddedWebView()) {
          throw new Error(
            'In-app browser detected (WhatsApp/Instagram/etc.). Tap the 3-dot menu and choose "Open in Chrome" or "Open in Safari" for voice.'
          );
        }
        throw new Error('Microphone API is unavailable in this browser. Open in Chrome or Safari, or type your question below.');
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
        this.state.audioError = null;
        return stream;
      } catch (err: any) {
        const name = err?.name || '';
        // Some Android devices (e.g. Redmi/MIUI) reject strict constraint objects
        if (name === 'OverconstrainedError' || name === 'TypeError') {
          try {
            const fallbackStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            this.mediaStream = fallbackStream;
            this.state.micPermission = 'granted';
            this.state.audioError = null;
            return fallbackStream;
          } catch (fallbackErr: any) {
            err = fallbackErr;
          }
        }

        const finalName = err?.name || '';
        this.state.audioError = `${finalName || 'MicError'}: ${err?.message || 'Microphone access failed'}`;
        console.error('[PlantMitra Live] Microphone error:', this.state.audioError);

        if (finalName === 'NotAllowedError' || finalName === 'PermissionDeniedError') {
          this.state.micPermission = 'denied';
          this.setPipeline({ mic: 'error' });
          throw new Error(
            'Microphone permission blocked. Tap the lock/site icon next to the URL, allow Microphone, and tap Start Live Voice again.'
          );
        }
        if (finalName === 'NotFoundError' || finalName === 'DevicesNotFoundError') {
          this.setPipeline({ mic: 'error' });
          throw new Error('No microphone detected on this device. Connect a mic or headset and try again.');
        }
        if (finalName === 'NotReadableError' || finalName === 'TrackStartError') {
          this.setPipeline({ mic: 'error' });
          throw new Error('Microphone is busy in another app or call. Close other apps and try again.');
        }
        this.setPipeline({ mic: 'error' });
        throw new Error(err?.message || 'Unable to access microphone.');
      }
    };

    this.pendingMicPromise = acquire().finally(() => {
      this.pendingMicPromise = null;
    });
    return this.pendingMicPromise;
  }

  public async connect(options: LiveConnectOptions, preserveSessionHandle = false): Promise<boolean> {
    // Prevent duplicate concurrent WebSocket/mic creation when tapping rapidly on Android Chrome
    const sameConfig =
      this.lastOptions &&
      this.lastOptions.language === options.language &&
      this.lastOptions.voiceName === options.voiceName &&
      this.lastOptions.outputMode === options.outputMode;
    if (this.isConnecting && sameConfig) {
      console.log('[PlantMitra Live] Ignoring duplicate connect() while handshake is already in progress.');
      return false;
    }

    if (!preserveSessionHandle) {
      this.latestSessionHandle = null;
      this.state.resumptionStatus = 'none';
    }

    this.closeSocketOnly();
    this.clearTimers();
    this.clearPlaybackQueue();

    const gen = ++this.connectionGeneration;
    this.isConnecting = true;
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
      speakerBlocked: false,
      micLevel: 0,
      liveUserTranscript: '',
      liveModelTranscript: '',
      error: null,
      audioError: null,
      modelName: LIVE_VOICE_MODEL,
      latencyMs: null,
      reconnectAttempt: 0,
      pipeline: {
        mic: options.withMic !== false ? 'pending' : 'idle',
        ws: 'pending',
        ai: 'idle',
        speaker: 'pending',
      },
    };
    this.emitState();

    try {
      // 1. Unlock single shared AudioContext synchronously inside user tap gesture
      const ctx = this.ensureSharedAudioContext();
      this.setPipeline({ speaker: ctx.state === 'running' ? 'ok' : 'warn' });
      if ((ctx.state as string) !== 'running') {
        this.state.speakerBlocked = true;
      }

      // 2. Pre-flight backend & auth ticket verification (detects Netlify static-only deploys immediately)
      const authCheck = await this.verifyAuthAndBackend(false);
      if (gen !== this.connectionGeneration || this.manualDisconnect) return false;
      if (!authCheck.ok) {
        this.fatalErrorReceived = Boolean(authCheck.fatal);
        this.setPipeline({ ws: 'error', ai: 'idle' });
        this.state.status = 'error';
        this.state.error = authCheck.error || 'Voice backend authentication failed.';
        this.emitState();
        return false;
      }

      // 3. Acquire & attach microphone stream onto the SAME AudioContext
      if (options.withMic !== false) {
        const stream = await this.ensureMicStream();
        if (gen !== this.connectionGeneration || this.manualDisconnect) {
          this.cleanupMic(true);
          return false;
        }
        await this.ensureMicProcessor(stream);
        this.setPipeline({ mic: 'ok' });
        this.emitState();
      }

      // 4. Open secure WebSocket (/api/live -> gemini-3.8-live)
      return await this.openWebSocket(options, gen);
    } catch (err: any) {
      if (gen !== this.connectionGeneration) return false;
      this.cleanupMic(false);
      this.state.status = 'error';
      this.state.error = err?.message || 'Unable to start Gemini Live session.';
      this.emitState();
      return false;
    } finally {
      if (gen === this.connectionGeneration) {
        this.isConnecting = false;
      }
    }
  }

  public async reconnectNow(): Promise<boolean> {
    if (!this.lastOptions) return false;
    return this.connect(this.lastOptions, Boolean(this.latestSessionHandle));
  }

  private openWebSocket(options: LiveConnectOptions, gen: number): Promise<boolean> {
    this.closeSocketOnly();
    this.isSessionReady = false;
    this.setPipeline({ ws: 'pending', ai: 'idle' });
    this.emitState();

    const { wsBase, wsTargetLabel } = resolveBackendEndpoints();
    const params = new URLSearchParams({
      voice: options.voiceName || 'Fenrir',
      outputMode: options.outputMode || 'speaker',
      language: options.language || 'auto',
    });
    if (this.authTicket) {
      params.set('ticket', this.authTicket);
    }
    const wsUrl = `${wsBase}?${params.toString()}`;
    const safeWsLogUrl = `${wsTargetLabel}?voice=${encodeURIComponent(options.voiceName || 'Fenrir')}&language=${encodeURIComponent(options.language || 'auto')}`;
    this.state.wsTarget = wsTargetLabel;

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch (err: any) {
      this.setPipeline({ ws: 'error' });
      this.state.status = 'error';
      this.state.error = `Could not open secure WebSocket (${wsTargetLabel}). Check your connection and reload.`;
      this.emitState();
      return Promise.resolve(false);
    }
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
        this.state.error =
          this.state.pipeline.ws === 'ok'
            ? 'Gemini Live AI took too long to respond on mobile network. Retrying...'
            : 'Secure WebSocket connection timed out. Check mobile data / Wi-Fi and retry.';
        this.setPipeline({
          ws: this.state.pipeline.ws === 'ok' ? 'ok' : 'error',
          ai: this.state.pipeline.ws === 'ok' ? 'error' : 'idle',
        });
        this.emitState();
        try {
          ws.close(4000, 'Handshake timeout');
        } catch (_) {}
      }, HANDSHAKE_TIMEOUT_MS);

      ws.onopen = () => {
        if (gen !== this.connectionGeneration || this.manualDisconnect) {
          window.clearTimeout(handshakeTimeout);
          ws.close(1000, 'Stale connection');
          settle(false);
          return;
        }
        console.log('[PlantMitra Live] WebSocket Connected:', safeWsLogUrl, '| readyState:', this.formatWsReadyState(ws));
        this.setPipeline({ ws: 'ok', ai: 'pending' });
        if (this.latestSessionHandle) {
          this.state.resumptionStatus = 'resuming';
        }
        this.emitState();
        this.startHeartbeat(ws, gen);
        ws.send(
          JSON.stringify({
            type: 'setup',
            voiceName: options.voiceName || 'Fenrir',
            audioOutputMode: options.outputMode || 'speaker',
            language: options.language || 'auto',
            equipmentContext: options.equipmentContext || null,
            resumeHandle: this.latestSessionHandle || undefined,
          })
        );
      };

      ws.onmessage = (event) => {
        if (gen !== this.connectionGeneration || this.manualDisconnect) return;
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'pong') {
            this.lastPongAt = Date.now();
            if (this.stalePingTimer !== null) {
              window.clearTimeout(this.stalePingTimer);
              this.stalePingTimer = null;
            }
            return;
          }

          // Log meaningful Gemini Live control events without flooding the console on every PCM audio frame
          if (msg.type !== 'audio' && msg.type !== 'input_transcript' && msg.type !== 'output_transcript') {
            console.log('[PlantMitra Live] Gemini Message Received:', msg.type);
          }

          if (msg.type === 'ws_connected') {
            this.setPipeline({ ws: 'ok', ai: 'pending' });
            this.emitState();
            return;
          }

          if (msg.type === 'session_resumption') {
            if (msg.resumable && msg.handle) {
              this.latestSessionHandle = msg.handle;
              this.state.resumptionStatus = 'active';
              this.emitState();
            }
            return;
          }

          if (msg.type === 'session_resumption_reset') {
            console.warn('[PlantMitra Live] Session resumption handle expired; starting fresh session:', msg.reason);
            this.latestSessionHandle = null;
            this.state.resumptionStatus = 'failed';
            this.emitState();
            return;
          }

          if (msg.type === 'ready') {
            window.clearTimeout(handshakeTimeout);
            this.isSessionReady = true;
            this.goAwayPending = false;
            this.lastPongAt = Date.now();
            this.state.status = 'connected';
            this.state.modelName = msg.model || LIVE_VOICE_MODEL;
            this.state.reconnectAttempt = 0;
            this.state.error = null;
            if (msg.resumed) {
              this.state.resumptionStatus = 'resumed';
              console.log('[PlantMitra Live] Session resumed seamlessly from previous handle.');
            } else if (this.state.resumptionStatus === 'resuming') {
              this.state.resumptionStatus = 'failed';
            }
            this.setPipeline({
              ws: 'ok',
              ai: 'ok',
              speaker: this.audioCtx?.state === 'running' ? 'ok' : 'warn',
            });
            this.emitState();
            settle(true);
            return;
          }

          if (msg.type === 'go_away') {
            this.goAwayPending = true;
            this.state.lastGoAwayTimeLeft = typeof msg.timeLeft === 'string' ? msg.timeLeft : 'imminent';
            this.emitState();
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
            this.setPipeline({ ai: 'error' });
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

      ws.onerror = (error) => {
        if (gen !== this.connectionGeneration || this.manualDisconnect) return;
        console.error('[PlantMitra Live] WebSocket Error:', error);
        window.clearTimeout(handshakeTimeout);
        this.setPipeline({ ws: 'error' });
        if (!this.state.error) {
          this.state.error = 'WebSocket error on mobile network. Reconnecting automatically...';
        }
        this.emitState();
        settle(false);
      };

      ws.onclose = (event) => {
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
          console.log(
            '[PlantMitra Live] WebSocket Closed (clean/manual):',
            event.code,
            event.reason || '(no reason)',
            'wasClean:',
            event.wasClean
          );
          settle(false);
          return;
        }

        console.error(
          '[PlantMitra Live] WebSocket Closed:',
          event.code,
          event.reason || '(no reason)',
          'wasClean:',
          event.wasClean,
          'readyState:',
          this.formatWsReadyState(ws),
          'resumption:',
          this.state.resumptionStatus
        );

        this.state.lastCloseCode = event.code;
        this.state.lastCloseReason = event.reason || null;

        const isCleanClose = event.code === 1000 && event.wasClean && !this.goAwayPending;
        const isTicketExpired = event.code === 4401;
        const isFatalCloseCode = event.code === 1007 || event.code === 1008 || event.code === 1003;
        if (isTicketExpired) {
          this.authTicket = null;
          this.authTicketExpiresAt = 0;
          this.state.authStatus = 'expired';
        }
        const closeDetail =
          event.code === 1006
            ? 'Network interrupted or secure socket dropped (1006).'
            : isTicketExpired
            ? 'Voice session ticket expired — refreshing automatically (4401).'
            : event.code === 1008
            ? 'Server rejected connection (1008 — check API key or origin).'
            : event.code === 4000
            ? 'Connection handshake timed out (4000).'
            : event.reason
            ? `${event.reason} (code ${event.code})`
            : `Connection closed (code ${event.code}).`;

        if (isFatalCloseCode) {
          this.fatalErrorReceived = true;
          this.state.error = closeDetail;
          this.state.status = 'error';
          this.setPipeline({ ws: 'error' });
        } else if (!isCleanClose && !this.fatalErrorReceived && this.lastOptions) {
          const attemptIdx = this.state.reconnectAttempt;
          if (attemptIdx < RECONNECT_DELAYS_MS.length) {
            // Controlled exponential backoff with small jitter to prevent mobile reconnect storms
            const baseDelay = RECONNECT_DELAYS_MS[attemptIdx];
            const jitter = Math.floor(Math.random() * 400);
            this.scheduleReconnect(
              gen,
              baseDelay + jitter,
              `${closeDetail} Reconnecting (${attemptIdx + 1}/${RECONNECT_DELAYS_MS.length})...`
            );
            settle(false);
            return;
          }
          this.state.error = `${closeDetail} Tap Reconnect after checking your signal.`;
          this.state.status = 'error';
          this.setPipeline({ ws: 'error' });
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
    this.setPipeline({ ws: 'pending', ai: 'idle' });
    this.emitState();

    this.closeSocketOnly();

    this.reconnectTimer = window.setTimeout(async () => {
      this.reconnectTimer = null;
      if (gen !== this.connectionGeneration || this.manualDisconnect || !this.lastOptions) return;
      try {
        this.ensureSharedAudioContext();
        const authCheck = await this.verifyAuthAndBackend(this.state.authStatus === 'expired');
        if (gen !== this.connectionGeneration || this.manualDisconnect || !this.lastOptions) return;
        if (!authCheck.ok) {
          this.fatalErrorReceived = Boolean(authCheck.fatal);
          this.setPipeline({ ws: 'error', ai: 'idle' });
          this.state.status = 'error';
          this.state.error = authCheck.error || 'Voice backend authentication failed.';
          this.emitState();
          return;
        }
        if (this.lastOptions.withMic !== false) {
          const stream = await this.ensureMicStream();
          await this.ensureMicProcessor(stream);
          this.setPipeline({ mic: 'ok' });
        }
        await this.openWebSocket(this.lastOptions, gen);
      } catch (err: any) {
        if (gen !== this.connectionGeneration) return;
        this.cleanupMic(false);
        this.state.status = 'error';
        this.state.error = err?.message || 'Reconnection failed.';
        this.emitState();
      }
    }, delayMs);
  }

  private handleMicSamples(inputData: Float32Array, actualSampleRate: number) {
    let sumSquares = 0;
    for (let i = 0; i < inputData.length; i++) {
      sumSquares += inputData[i] * inputData[i];
    }
    const rms = Math.sqrt(sumSquares / inputData.length);
    const level = this.state.isMuted ? 0 : Math.min(100, Math.round(rms * 460));
    const now = performance.now();
    if (Math.abs(level - this.state.micLevel) >= 4 && now - this.lastMicEmitAt > 65) {
      this.lastMicEmitAt = now;
      this.state.micLevel = level;
      this.emitState();
    }

    if (this.state.isMuted || !this.isSessionReady || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return;
    }

    if (rms > 0.014) {
      this.lastUserSpeechAt = now;
      this.firstAudioRecorded = false;
    }

    // Mobile uplink backpressure guard: prevent choking slow 4G/hotspot WebSockets (code 1006)
    if (this.ws.bufferedAmount > WS_MAX_BUFFERED_BYTES) {
      return;
    }

    const pcm16k = this.downsampleTo16kInt16(inputData, actualSampleRate);
    if (pcm16k.length === 0) return;
    const base64Pcm = this.int16ToBase64(pcm16k);
    try {
      this.ws.send(JSON.stringify({ type: 'audio', data: base64Pcm }));
    } catch (_) {}
  }

  private async ensureMicProcessor(stream: MediaStream) {
    const ctx = this.ensureSharedAudioContext();

    if ((this.workletNode || this.scriptProcessor) && ctx.state !== 'closed') {
      const st = ctx.state as string;
      if (st === 'suspended' || st === 'interrupted') {
        ctx.resume().catch(() => {});
      }
      this.state.isMicActive = true;
      return;
    }

    const source = ctx.createMediaStreamSource(stream);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;
    silentGain.connect(ctx.destination);

    this.micSource = source;
    this.micSilentGain = silentGain;
    const actualSampleRate = ctx.sampleRate || 48000;

    // Prefer AudioWorkletNode (off-main-thread, reliable on Android Chrome & iOS Safari)
    if (typeof AudioWorkletNode !== 'undefined' && ctx.audioWorklet) {
      try {
        if (!this.workletLoaded) {
          const blob = new Blob([WORKLET_PROCESSOR_CODE], { type: 'application/javascript' });
          this.workletBlobUrl = URL.createObjectURL(blob);
          await ctx.audioWorklet.addModule(this.workletBlobUrl);
          this.workletLoaded = true;
        }
        const node = new AudioWorkletNode(ctx, 'pcm-capture-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          channelCount: 1,
        });
        node.port.onmessage = (event) => {
          const samples = event.data;
          if (samples instanceof Float32Array) {
            this.handleMicSamples(samples, actualSampleRate);
          }
        };
        source.connect(node);
        node.connect(silentGain);
        this.workletNode = node;
        this.state.audioInputEngine = 'AudioWorklet';
        this.state.isMicActive = true;
        return;
      } catch (workletErr) {
        if (this.workletBlobUrl) {
          try {
            URL.revokeObjectURL(this.workletBlobUrl);
          } catch (_) {}
          this.workletBlobUrl = null;
        }
        console.warn('[GeminiLiveVoiceClient] AudioWorklet unavailable, falling back to ScriptProcessor:', workletErr);
      }
    }

    // Fallback: ScriptProcessorNode
    const processor = ctx.createScriptProcessor(2048, 1, 1);
    processor.onaudioprocess = (event) => {
      this.handleMicSamples(event.inputBuffer.getChannelData(0), actualSampleRate);
    };
    source.connect(processor);
    processor.connect(silentGain);
    this.scriptProcessor = processor;
    this.state.audioInputEngine = 'ScriptProcessor';
    this.state.isMicActive = true;
  }

  /**
   * Anti-aliased boxcar-averaged downsampler (48kHz / 44.1kHz -> 16kHz Int16 PCM).
   * Dramatically improves speech clarity from Android/iOS microphones vs naive point-sampling.
   */
  private downsampleTo16kInt16(input: Float32Array, inputRate: number): Int16Array {
    if (inputRate === 16000) {
      const out = new Int16Array(input.length);
      for (let i = 0; i < input.length; i++) {
        const s = Math.max(-1, Math.min(1, input[i]));
        out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return out;
    }

    const ratio = inputRate / 16000;
    const newLength = Math.floor(input.length / ratio);
    if (newLength <= 0) return new Int16Array(0);

    const out = new Int16Array(newLength);
    let offsetResult = 0;
    let offsetBuffer = 0;

    while (offsetResult < newLength) {
      const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
        accum += input[i];
        count++;
      }
      const avg = count > 0 ? accum / count : 0;
      const sample = Math.max(-1, Math.min(1, avg));
      out[offsetResult] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
    return out;
  }

  private int16ToBase64(pcm: Int16Array): string {
    // Explicitly encode little-endian 16-bit PCM mono bytes regardless of host endianness
    const buffer = new ArrayBuffer(pcm.length * 2);
    const view = new DataView(buffer);
    for (let i = 0; i < pcm.length; i++) {
      view.setInt16(i * 2, pcm[i], true);
    }
    const bytes = new Uint8Array(buffer);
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
    const sampleCount = Math.floor(byteLen / 2);
    if (sampleCount <= 0) return new Int16Array(0);
    const buffer = new ArrayBuffer(sampleCount * 2);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < sampleCount * 2; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const view = new DataView(buffer);
    const out = new Int16Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      out[i] = view.getInt16(i * 2, true);
    }
    return out;
  }

  private enqueuePcm24kAudio(base64Pcm: string) {
    let ctx: AudioContext;
    try {
      ctx = this.ensureSharedAudioContext();
    } catch {
      return;
    }
    if (!this.outputCompressor) return;

    const ctxState = ctx.state as string;
    if (ctxState === 'suspended' || ctxState === 'interrupted') {
      ctx.resume().catch(() => {});
    }

    const pcm16 = this.base64ToInt16(base64Pcm);
    if (pcm16.length === 0) return;
    this.currentTurnPcmChunks.push(pcm16);

    // If AudioContext is blocked/suspended on mobile, remember PCM and let turn_complete fallback play via <audio>
    if (ctx.state !== 'running') {
      if (!this.state.speakerBlocked) {
        this.state.speakerBlocked = true;
        this.setPipeline({ speaker: 'warn' });
        this.emitState();
      }
      return;
    }

    this.heardAnyWebAudioThisTurn = true;
    if (this.state.speakerBlocked) {
      this.state.speakerBlocked = false;
    }

    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i] / 32768;
    }

    // Web Audio automatically resamples 24kHz AudioBuffer to device native output rate
    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.outputCompressor);

    const now = ctx.currentTime;
    const jitterPad = isMobileBrowser() ? 0.055 : 0.015;
    const startAt = this.nextStartTime > now ? this.nextStartTime : now + jitterPad;
    this.nextStartTime = startAt + audioBuffer.duration;

    this.activeSources.add(source);
    if (!this.state.isModelSpeaking) {
      this.state.isModelSpeaking = true;
      this.setPipeline({ speaker: 'ok' });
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

  private playFallbackWavOnElement(wavBase64: string) {
    try {
      const binary = atob(wavBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes.buffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);

      if (this.fallbackBlobUrl) {
        try {
          URL.revokeObjectURL(this.fallbackBlobUrl);
        } catch (_) {}
      }
      this.fallbackBlobUrl = url;

      if (!this.fallbackAudioEl) {
        this.fallbackAudioEl = new Audio();
        (this.fallbackAudioEl as any).playsInline = true;
      }

      const audio = this.fallbackAudioEl;
      audio.volume = 1.0;
      audio.muted = false;
      audio.src = url;
      audio.onplay = () => {
        this.usedFallbackWavThisTurn = true;
        this.state.isModelSpeaking = true;
        this.state.speakerBlocked = false;
        this.setPipeline({ speaker: 'ok' });
        this.emitState();
      };
      audio.onended = () => {
        this.usedFallbackWavThisTurn = false;
        this.state.isModelSpeaking = false;
        this.emitState();
      };
      audio.play().catch(() => {
        this.state.speakerBlocked = true;
        this.setPipeline({ speaker: 'warn' });
        this.emitState();
      });
    } catch {
      this.state.speakerBlocked = true;
      this.setPipeline({ speaker: 'warn' });
      this.emitState();
    }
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
    if (this.fallbackAudioEl && !this.fallbackAudioEl.paused) {
      try {
        this.fallbackAudioEl.pause();
        this.fallbackAudioEl.currentTime = 0;
      } catch (_) {}
    }
    if (this.state.isModelSpeaking) {
      this.state.isModelSpeaking = false;
      this.emitState();
    }
  }

  private finalizeModelTurn(includeWav: boolean) {
    const transcript = this.state.liveModelTranscript.trim();
    const chunks = this.currentTurnPcmChunks;
    const heardWebAudio = this.heardAnyWebAudioThisTurn;
    this.currentTurnPcmChunks = [];
    this.state.liveModelTranscript = '';
    this.heardAnyWebAudioThisTurn = false;

    let wavBase64: string | undefined;
    if (includeWav && chunks.length > 0) {
      wavBase64 = this.pcmChunksToWavBase64(chunks, 24000);
    }

    // Mobile speaker safety net: if Web Audio stayed suspended during the turn, play full WAV via HTMLAudioElement
    if (includeWav && wavBase64 && !heardWebAudio) {
      this.playFallbackWavOnElement(wavBase64);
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
    try {
      this.ensureSharedAudioContext();
    } catch (_) {}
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
    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch (_) {}
      this.workletNode = null;
    }
    if (this.scriptProcessor) {
      try {
        this.scriptProcessor.onaudioprocess = null;
        this.scriptProcessor.disconnect();
      } catch (_) {}
      this.scriptProcessor = null;
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch (_) {}
      this.micSource = null;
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
    this.state.isMicActive = false;
    this.state.micLevel = 0;
    if (stopTracks) {
      this.state.audioInputEngine = 'none';
    }
  }

  public disconnect() {
    this.connectionGeneration++;
    this.isConnecting = false;
    this.manualDisconnect = true;
    this.goAwayPending = false;
    this.latestSessionHandle = null;
    this.usedFallbackWavThisTurn = false;
    this.clearTimers();
    this.clearPlaybackQueue();
    this.cleanupMic(true);
    this.closeSocketOnly();
    this.currentTurnPcmChunks = [];
    this.heardAnyWebAudioThisTurn = false;
    this.state.status = 'disconnected';
    this.state.isMicActive = false;
    this.state.isMuted = false;
    this.state.speakerBlocked = false;
    this.state.reconnectAttempt = 0;
    this.state.resumptionStatus = 'none';
    this.state.lastGoAwayTimeLeft = null;
    this.state.liveUserTranscript = '';
    this.state.liveModelTranscript = '';
    this.setPipeline({ mic: 'idle', ws: 'idle', ai: 'idle', speaker: 'idle' });
    this.emitState();
  }
}

export const liveVoiceClient = new GeminiLiveVoiceClient();
