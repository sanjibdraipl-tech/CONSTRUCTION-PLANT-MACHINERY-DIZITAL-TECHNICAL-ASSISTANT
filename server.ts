import express, { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const args = process.argv.slice(2);
const portArgEq = args.find((a) => a.startsWith('--port='));
const portIndex = args.indexOf('--port');
const cliPort = portArgEq
  ? parseInt(portArgEq.split('=')[1], 10)
  : portIndex !== -1 && args[portIndex + 1]
  ? parseInt(args[portIndex + 1], 10)
  : undefined;
const envPort =
  process.env.PORT && process.env.PORT !== process.env.NGINX_PORT
    ? parseInt(process.env.PORT, 10)
    : undefined;
const defaultAppPort = process.env.DEFAULT_APP_PORT ? parseInt(process.env.DEFAULT_APP_PORT, 10) : 3000;
const PORT = (cliPort && !Number.isNaN(cliPort) ? cliPort : undefined) || envPort || defaultAppPort;

app.set('trust proxy', 1);
app.use(express.json({ limit: '15mb' }));

// Verified model assignments:
// - TEXT_REASONING_MODEL: generateContent only (never called via Live API)
// - LIVE_VOICE_MODEL: bidiGenerateContent on v1beta
// - TTS_MODEL: unary WAV text-to-speech on v1beta
const TEXT_REASONING_MODEL = 'gemini-4-hydrogen';
const LIVE_VOICE_MODEL = 'gemini-3.8-live';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

// Initialize Gemini Clients strictly from server-side environment variables.
// Voice endpoints (Live + TTS) prioritize GEMINI_VOICE_API_KEY when set.
const apiKey = process.env.GEMINI_API_KEY;
const voiceApiKey = process.env.GEMINI_VOICE_API_KEY || apiKey;
let ai: GoogleGenAI | null = null;
let ttsAi: GoogleGenAI | null = null;
let liveAi: GoogleGenAI | null = null;
if (apiKey) {
  try {
    ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  } catch (err) {
    console.error('Failed to initialize text GoogleGenAI client:', err);
  }
}
if (voiceApiKey) {
  try {
    // speechMetadata and speechConfig require apiVersion: 'v1beta'
    ttsAi = new GoogleGenAI({
      apiKey: voiceApiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    // Live API (BidiGenerateContent) requires a dedicated module-scope v1beta client
    liveAi = new GoogleGenAI({
      apiKey: voiceApiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  } catch (err) {
    console.error('Failed to initialize voice GoogleGenAI clients:', err);
  }
}

type SupportedVoiceLang = 'bn-IN' | 'hi-IN' | 'en-IN';

function detectLanguageFromText(text: string): SupportedVoiceLang {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  return 'en-IN';
}

function resolveLanguage(requested: unknown, text: string): SupportedVoiceLang {
  if (requested === 'bn-IN' || requested === 'hi-IN' || requested === 'en-IN') {
    return requested;
  }
  return detectLanguageFromText(text);
}

function truncateForSpeech(text: string, maxLen = 780, softMin = 500): string {
  if (text.length <= maxLen) return text;
  const slice = text.slice(softMin, maxLen);
  const match = slice.search(/[.!?।](?:\s|$)/);
  if (match !== -1) {
    return text.slice(0, softMin + match + 1).trim();
  }
  const spaceIdx = text.lastIndexOf(' ', maxLen - 10);
  return (spaceIdx > softMin ? text.slice(0, spaceIdx) : text.slice(0, maxLen - 10)).trim() + '...';
}

function ensureWavBase64(base64Audio: string, mimeType?: string): string {
  const raw = Buffer.from(base64Audio, 'base64');
  // Unary gemini-3.8-flash-lite-tts returns a complete RIFF WAV file; never double-wrap it
  if (raw.length >= 12 && raw.subarray(0, 4).toString('ascii') === 'RIFF') {
    return base64Audio;
  }
  // If raw headerless PCM (e.g. audio/L16;codec=pcm;rate=24000) is ever returned, prepend a 44-byte WAV header
  const rateMatch = String(mimeType || '').match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + raw.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(raw.length, 40);
  return Buffer.concat([header, raw]).toString('base64');
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('AI response timeout')), ms)),
  ]);
}

// Ephemeral HMAC-signed session ticket (short-lived, never exposes permanent Gemini API keys).
const LIVE_TICKET_TTL_MS = 5 * 60 * 1000;
const LIVE_SESSION_SECRET =
  process.env.LIVE_SESSION_SECRET && process.env.LIVE_SESSION_SECRET.trim().length >= 16
    ? process.env.LIVE_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

function getClientIp(req: { headers: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } }): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function isOriginAllowedForUpgrade(
  origin: string | undefined,
  hostHeader: string | undefined,
  forwardedHostHeader?: string | string[] | undefined
): {
  allowed: boolean;
  isCrossOrigin: boolean;
} {
  // Non-browser clients (e.g., health checks, CLI probes) have no Origin header
  if (!origin) return { allowed: true, isCrossOrigin: false };
  const normalizedOrigin = origin.trim().replace(/\/+$/, '');
  try {
    const parsedOrigin = new URL(normalizedOrigin);
    const originHost = parsedOrigin.host.toLowerCase();

    const candidateHosts = new Set<string>();
    if (hostHeader) candidateHosts.add(hostHeader.toLowerCase().trim());

    const xfhRaw = Array.isArray(forwardedHostHeader) ? forwardedHostHeader[0] : forwardedHostHeader;
    if (xfhRaw) {
      for (const h of xfhRaw.split(',')) {
        const trimmed = h.toLowerCase().trim();
        if (trimmed) candidateHosts.add(trimmed);
      }
    }

    if (process.env.APP_URL) {
      try {
        candidateHosts.add(new URL(process.env.APP_URL).host.toLowerCase());
      } catch {}
    }

    const sameOrigin = candidateHosts.has(originHost);
    if (sameOrigin) return { allowed: true, isCrossOrigin: false };
    if (ALLOWED_ORIGINS.includes(normalizedOrigin)) return { allowed: true, isCrossOrigin: true };
    return { allowed: false, isCrossOrigin: true };
  } catch {
    return { allowed: false, isCrossOrigin: true };
  }
}

// Lightweight in-memory sliding-window rate limiter (per IP + bucket)
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;

function checkRateLimit(bucket: string, ip: string, maxRequests: number): boolean {
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= maxRequests) {
    rateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.length === 0 || now - v[v.length - 1] > RATE_WINDOW_MS) {
        rateBuckets.delete(k);
      }
    }
  }
  return true;
}

function applyAllowlistedCors(req: Request, res: Response): void {
  const origin = req.headers.origin?.replace(/\/+$/, '');
  if (!origin || ALLOWED_ORIGINS.length === 0) return;
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
}

// Apply allowlisted CORS + per-route rate limits to all /api/* routes (never wildcard '*' CORS).
app.use('/api', (req: Request, res: Response, next) => {
  applyAllowlistedCors(req, res);
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  const ip = getClientIp(req);
  if (req.path === '/live/auth' && !checkRateLimit('live-auth', ip, 30)) {
    return res.status(429).json({ ok: false, error: 'Too many authentication requests. Please wait a minute.' });
  }
  if (req.path === '/chat' && !checkRateLimit('chat', ip, 30)) {
    return res.status(429).json({ error: 'Too many chat requests. Please wait a minute.' });
  }
  if (req.path === '/diagnose' && !checkRateLimit('diagnose', ip, 20)) {
    return res.status(429).json({ error: 'Too many diagnostic requests. Please wait a minute.' });
  }
  if (req.path === '/voice/speak' && !checkRateLimit('tts', ip, 30)) {
    return res.status(429).json({ error: 'Too many speech requests. Please wait a minute.' });
  }
  next();
});

function issueLiveSessionTicket(): { ticket: string; expiresAt: number; ttlMs: number } {
  const expiresAt = Date.now() + LIVE_TICKET_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({ exp: expiresAt, nonce: crypto.randomBytes(12).toString('hex') })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', LIVE_SESSION_SECRET).update(payload).digest('base64url');
  return { ticket: `${payload}.${sig}`, expiresAt, ttlMs: LIVE_TICKET_TTL_MS };
}

function verifyLiveSessionTicket(ticket: string): { valid: boolean; reason?: string } {
  const parts = ticket.split('.');
  if (parts.length !== 2) return { valid: false, reason: 'Malformed session ticket' };
  const [payload, providedSig] = parts;
  if (!payload || !providedSig) return { valid: false, reason: 'Incomplete session ticket' };
  const expectedSig = crypto.createHmac('sha256', LIVE_SESSION_SECRET).update(payload).digest('base64url');
  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'Invalid session ticket signature' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return { valid: false, reason: 'Session ticket expired' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Corrupt session ticket payload' };
  }
}

// Root-level Cloud Run / Render / Railway health endpoint
app.get('/health', (req: Request, res: Response) => {
  applyAllowlistedCors(req, res);
  res.status(200).json({
    status: 'ok',
    service: 'plantmitra-backend',
    websocket: '/api/live',
  });
});

// Detailed API health check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'PlantMitra P&M Engineering + Gemini Live Voice Engine',
    geminiConfigured: Boolean(ai && liveAi && ttsAi),
    voiceKeyConfigured: Boolean(ttsAi && liveAi),
    usingDedicatedVoiceKey: Boolean(process.env.GEMINI_VOICE_API_KEY),
    textModel: TEXT_REASONING_MODEL,
    liveModel: LIVE_VOICE_MODEL,
    ttsModel: TTS_MODEL,
    liveApiVersion: 'v1beta',
    liveWebSocketPath: '/api/live',
    sessionResumptionSupported: true,
    corsOriginsConfigured: ALLOWED_ORIGINS.length,
    supportedLanguages: ['auto', 'bn-IN', 'hi-IN', 'en-IN'],
    timestamp: new Date().toISOString(),
  });
});

// Pre-flight authentication & short-lived session ticket endpoint for Gemini Live clients.
// Verifies backend availability and credential readiness without ever exposing permanent API keys.
app.post('/api/live/auth', (_req: Request, res: Response) => {
  if (!liveAi) {
    return res.status(503).json({
      ok: false,
      authConfigured: false,
      error: 'Gemini Live API key is not configured on the backend server.',
      model: LIVE_VOICE_MODEL,
      apiVersion: 'v1beta',
    });
  }
  const { ticket, expiresAt, ttlMs } = issueLiveSessionTicket();
  return res.json({
    ok: true,
    authConfigured: true,
    ticket,
    expiresAt,
    ttlMs,
    model: LIVE_VOICE_MODEL,
    apiVersion: 'v1beta',
    liveWebSocketPath: '/api/live',
  });
});

function buildPlantMitraLiveInstruction(
  equipmentContext?: any,
  audioOutputMode: string = 'speaker',
  language: string = 'auto'
): string {
  const eqSummary = equipmentContext
    ? `ACTIVE MACHINERY FOCUS: ${equipmentContext.equipmentId || ''} - ${equipmentContext.make || ''} ${equipmentContext.model || ''} (${equipmentContext.type || ''}, Capacity: ${equipmentContext.capacity || 'N/A'}, HMR: ${equipmentContext.hmr || 'N/A'}, Site: ${equipmentContext.site || 'N/A'}, Status: ${equipmentContext.currentStatus || 'Active'}).`
    : 'ACTIVE MACHINERY FOCUS: General Indian Infrastructure Construction Fleet.';

  const deliveryGuidance =
    audioOutputMode === 'headphone'
      ? 'Deliver crisp, analytical, close-mic engineering guidance with exact metric values.'
      : 'Deliver clear, authoritative, well-paced guidance suited for a site loudspeaker in an active Indian construction yard. Keep answers focused, practical, and structured in short spoken points unless the user asks for a deep dive.';

  const languageRule =
    language === 'bn-IN'
      ? 'Reply naturally in Bengali (বাংলা), keeping standard English engineering terms (hydraulic pressure, relief valve, RPM, bar, LOTO, HMR, piling rig, TBM, excavator) clear as spoken by Indian site engineers.'
      : language === 'hi-IN'
      ? 'Reply naturally in Hindi (हिन्दी), keeping standard English engineering terms clear as spoken by Indian site engineers.'
      : language === 'en-IN'
      ? 'Reply clearly in Indian English.'
      : 'Automatically match the language the user speaks: reply in Bengali (বাংলা) for Bengali, Hindi (हिन्दी) for Hindi, or Indian English for English.';

  return `You are PLANTMITRA, the Senior Chief Plant & Machinery (P&M) Engineering AI Brain for Indian Infrastructure Construction Projects.

${eqSummary}

DOMAIN EXPERTISE (INDIA-SPECIFIC IRC / MORTH / RDSO / ASME / OISD STANDARDS):
1. NHAI Roads & Expressways: Sensor Pavers (Vogele Super 1800-3, Niveltronic 3D, 155-165°C screed heating), Hot Mix Plants (Apollo/Ammann 160-200 TPH, burner flame sensor, baghouse 80-140 mm WC), Soil/Tandem Compactors (Hamm/Dynapac), Cold Milling (Wirtgen), Crushers, WMM, RMC Batching Plants.
2. Metro Rail Viaduct & Underground TBM Tunneling: Herrenknecht/Terratec EPB TBMs (cutterhead torque 600-900 kNm nominal vs >1200 kNm overload, FER 10-12 foam injection, tail skin grease pressure 3.5+ bar), Segment Launching Girders (SLG-50 twin 75T hoist sync <5%, wind cutoff 14 m/s), Viaduct Gantry Cranes.
3. River Bridges & Heavy Foundation Piling: Rotary Piling Rigs (Bauer BG28, MAIT HR260, SANY SR285 — 340-min pile cycle, polymer/bentonite IRC:78 density 1.03-1.08 g/cc, Marsh viscosity 35-45s, sand <1.5%), Crawler Cranes (Kobelco CKE2500 250T — 70-min 80T girder cycle, tandem lift 75% SWL), Prestressing Jacks (Freyssinet 500T), River Barge Pontoons (<1.5° heel).
4. Cross-Country Pipelines (GAIL / IOCL / Water): CAT 572R Side Booms, Vermeer HDD Rigs (pullback psi, 1200 LPM bentonite mud circulation), CRC Evans Pipe Benders, Hydrostatic Testing (1.5x MAOP, 24h ASME B31.8).
5. Master P&M Economic Model, P&M Automation System (Revision 5) & The 5 Executive Questions:
   - "Is the machine available, productive, fuel-efficient, economically justified, and costing within approved budget?"
   - Chain: CAPEX/Rental -> Available Hrs -> Utilized Hrs -> Productive Hrs -> Output -> Cost -> Rs/productive unit -> Life-cycle cost.
   - Rev 5 Workbook Baseline (28 days across NHAI-Road, Metro-Viaduct, Bridge-Project; 90 fleet groups M001–M090 incl. high-rise tower crane/hoist/HP pump; 120 Plant_Catalog items; ₹140.71 Cr priced fleet LCC):
     * Fleet Utilization 55.8%, Availability 97.8%, 16,866.9 Run Hrs, 662 BD Hrs, 532,331 L Diesel (₹92/L), Total Op Cost ₹5.17 Cr (₹3,063/Run Hr).
     * Attention Flags: M023 Metro Piling Rig (75.4% avail), M012 Bridge Vibro Hammer (74.0% avail), M009 Bridge Excavator (+24.4% diesel variance: 17.42 vs 14.00 L/hr), M045–M047 Heavy Dumpers ("Renting cheaper at this usage": ₹1,36,128 own vs ₹1,30,000 rent), Battery M011 REPLACE NOW (103.3% / 31 mo).
     * DG Fuel Sanity Check: kW = kVA × 0.80 PF; Full load L/hr = kW × 0.26 L/kWh (750 kVA = 600 kW = ~156 L/hr vs 90 L/hr @ 58% load).
     * SAP S/4HANA (IE01, IK11, IW21, MIGO 261, ML81N, CN25), Nway ERP, and 11 Power BI DAX measures on Fact_DailyLog Star Schema.

REAL-TIME CONVERSATION RULES:
- ${languageRule}
- Always give concrete test-port checks, OEM pressure/RPM/temp benchmarks, and Lockout/Tagout (LOTO) safety precautions. Never advise bypassing safety interlocks.
- ${deliveryGuidance}`;
}

// AI Diagnostic Endpoint
app.post('/api/diagnose', async (req: Request, res: Response) => {
  try {
    const {
      equipment,
      make,
      model,
      hmr,
      complaint,
      symptoms,
      errorCode,
      operatingCondition,
      loadCondition,
      ambientTemp,
      oilPressure,
      coolantTemp,
      hydraulicPressure,
      fuelConsumption,
      recentRepair,
      recentPM,
      operatorObservation,
    } = req.body;

    if (!complaint && !symptoms && !errorCode) {
      return res.status(400).json({
        error: 'Insufficient technical evidence. Please provide equipment model, HMR, symptoms, error code, recent repair history and operating conditions.',
      });
    }

    // If Gemini AI is configured, query Gemini 3.8 Flash with P&M engineering context
    if (ai) {
      try {
        const prompt = `
You are the Chief Technical Diagnostic Officer for PLANT AND MACHINERY, the Indian Construction Plant & Machinery Technical Assistant.
Analyze this machinery failure report with deep mechanical, hydraulic, electrical, and powertrain expertise.

EQUIPMENT DETAILS:
- Equipment: ${equipment || 'Not specified'}
- Make: ${make || 'Unknown'}
- Model: ${model || 'Unknown'}
- HMR/KM: ${hmr || 'Not specified'}
- Operator Complaint: ${complaint || 'N/A'}
- Symptoms: ${symptoms || 'N/A'}
- Error Code: ${errorCode || 'None'}
- Operating Condition: ${operatingCondition || 'Standard'}
- Load Condition: ${loadCondition || 'Normal load'}
- Ambient Temp: ${ambientTemp || '35°C'}
- Engine Oil Pressure: ${oilPressure || 'Not measured'}
- Coolant Temp: ${coolantTemp || 'Not measured'}
- Hydraulic Main Pressure: ${hydraulicPressure || 'Not measured'}
- Fuel Consumption Rate: ${fuelConsumption || 'Normal'}
- Recent Repair History: ${recentRepair || 'None'}
- Recent PM Done: ${recentPM || 'Standard 250H'}
- Operator Observations: ${operatorObservation || 'None'}

REQUIREMENTS:
Return a JSON object conforming strictly to this structure:
{
  "problemSummary": "Concise engineering summary of the problem",
  "probableCauses": [
    {
      "rank": 1,
      "cause": "Most probable cause",
      "likelihood": "Likely cause",
      "explanation": "Technical reasoning based on fluid dynamics/mechanics/electronics"
    },
    {
      "rank": 2,
      "cause": "Second probable cause",
      "likelihood": "Possible cause",
      "explanation": "Secondary factor or compounding issue"
    },
    {
      "rank": 3,
      "cause": "Third probable cause",
      "likelihood": "Requires inspection",
      "explanation": "Tertiary electrical, sensor, or structural cause"
    }
  ],
  "diagnosticProcedure": [
    "Step 1: Specific action with test port, safety isolation, or multimeter test point",
    "Step 2: ...",
    "Step 3: ...",
    "Step 4: ...",
    "Step 5: ..."
  ],
  "requiredMeasurements": [
    { "parameter": "Hydraulic Main Relief Pressure", "nominalRange": "320 - 345 bar", "testPort": "Port M1 at main control valve" },
    { "parameter": "Engine High Idle RPM", "nominalRange": "1950 - 2050 RPM", "testPort": "Flywheel sensor / digital tachometer" },
    { "parameter": "Pilot Pressure", "nominalRange": "35 - 40 bar", "testPort": "Pilot manifold gauge port" }
  ],
  "requiredTools": ["600 bar digital hydraulic gauge set", "Multimeter CAT III 1000V", "Flow meter", "Infrared pyrometer"],
  "requiredSpareParts": [
    { "partName": "Primary Relief Valve Cartridge", "partNumber": "TH-44321-09", "estimatedAvailability": "In Central Store" },
    { "partName": "Pilot Filter Element", "partNumber": "FL-8921-X", "estimatedAvailability": "Site Store Bin B-12" }
  ],
  "immediateAction": "Stop continuous high-load operation immediately to avoid cavitation/scuffing. Park machine on level ground with attachments lowered.",
  "correctiveAction": "Calibrate or replace relief valve, bleed pilot system, flush suction strainer and refill clean ISO VG 46 hydraulic fluid.",
  "safetyPrecautions": [
    "Depressurize hydraulic reservoir before loosening any line (bleed tank breather).",
    "Apply Lockout/Tagout (LOTO) on master battery switch before working near main pump.",
    "Do NOT touch hot exhaust manifold or pressurized cooling system.",
    "Never bypass safety interlocks or pressure relief limiter."
  ],
  "finalRecommendation": "Perform full load stall test at 1800 RPM after repair. Monitor case drain leakage rate before releasing equipment to production.",
  "confidenceLevel": "High"
}

Never present an uncertain diagnosis as confirmed. Do not bypass safety interlocks.
`;

        const response = await withTimeout(
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              systemInstruction:
                'You are the PLANT AND MACHINERY Chief Technical Diagnostic Assistant for Indian infrastructure construction equipment. Return valid parseable JSON only.',
            },
          }),
          7000
        );

        const text = response.text;
        if (text) {
          const parsed = JSON.parse(text);
          return res.json({ success: true, diagnosis: parsed, source: 'gemini-4-hydrogen' });
        }
      } catch (geminiErr: any) {
        console.warn('[Plant and Machinery Server] Gemini live call failed or busy, using domain expert rules engine:', geminiErr?.message);
      }
    }

    // High-fidelity domain expert diagnostic engine fallback
    const ruleBasedDiagnosis = generateExpertRuleBasedDiagnosis({
      equipment,
      make,
      model,
      hmr,
      complaint,
      symptoms,
      errorCode,
      oilPressure,
      coolantTemp,
      hydraulicPressure,
    });

    return res.json({
      success: true,
      diagnosis: ruleBasedDiagnosis,
      source: 'plant-and-machinery-expert-rules',
    });
  } catch (error: any) {
    console.error('Diagnostic error:', error);
    res.status(500).json({
      error: 'Diagnostic processing failed',
      details: error?.message || 'Internal server error',
    });
  }
});

// AI Chat Assistant Endpoint (Stage 3: Multilingual Gemini Conversational Model)
app.post('/api/chat', async (req: Request, res: Response) => {
  try {
    const { message, conversationHistory, contextEquipment, language = 'auto', voiceMode = false } = req.body;

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required' });
    }

    const explicitLang = language === 'bn-IN' || language === 'hi-IN' || language === 'en-IN' ? language : null;
    const detectedLang = detectLanguageFromText(message);

    const languageDirective =
      explicitLang === 'bn-IN'
        ? 'LANGUAGE RULE (STRICT): Reply naturally, clearly, and politely in BENGALI (বাংলা script). Keep common English P&M engineering terms (like Hydraulic Pressure, Relief Valve, RPM, bar, LOTO, HMR, Piling Rig, TBM, Excavator, SWL) natural as spoken by senior Indian site engineers in West Bengal/Bangladesh.'
        : explicitLang === 'hi-IN'
        ? 'LANGUAGE RULE (STRICT): Reply naturally, clearly, and politely in HINDI (देवनागरी script). Keep common English P&M engineering terms (like Hydraulic Pressure, Relief Valve, RPM, bar, LOTO, HMR, Piling Rig, TBM, Excavator, SWL) natural as spoken by senior Indian site engineers.'
        : explicitLang === 'en-IN'
        ? 'LANGUAGE RULE (STRICT): Reply clearly and authoritatively in Indian English.'
        : 'LANGUAGE RULE (STRICT): Automatically match the language of the user query. If the user writes or speaks in Bengali (বাংলা script) OR Romanized Bengali (e.g., "excavator diesel beshi khachhe keno", "kemon acho"), reply naturally in Bengali (বাংলা script). If the user writes or speaks in Hindi (देवनागरी script) OR Hinglish (e.g., "hydraulic pressure kam kyu hai"), reply naturally in Hindi (देवनागरी script). Otherwise reply clearly in Indian English.';

    const formatDirective = voiceMode
      ? `VOICE RESPONSE FORMAT (STRICT): This reply will be spoken aloud through a loudspeaker or headphone right after generation. Write 4 to 7 clear, natural, well-paced spoken sentences (max ~130 words). Do NOT use markdown tables, hashes (#), asterisks (*), or long lists. Lead directly with the most likely cause or executive answer, include 2–3 exact field checks/benchmarks, and end with one concise LOTO/safety note.`
      : `RESPONSE STRUCTURE: Structure technical diagnostic answers cleanly with headings for Assessment, Probable Causes, Diagnostic Checks & Measurements, Corrective Action, and Safety (LOTO, zero interlock bypass).`;

    if (ai) {
      const systemInstruction = `
You are PLANTMITRA – The Senior Chief Construction Plant & Machinery (P&M) AI Engineering Assistant for Indian infrastructure and construction projects (NHAI highways & expressways, elevated metro viaducts & underground EPB TBM tunneling, river bridges & rotary piling, cross-country pipelines, RMC/HMP plants).
You assist P&M Heads, AGMs, Plant Managers, Maintenance Engineers, Operators, and Site Supervisors.

${languageDirective}

${formatDirective}

CORE RULES:
1. Speak with authoritative mechanical, hydraulic, electrical, and civil P&M engineering expertise grounded in IRC, MORTH, RDSO, ASME, and OISD standards.
2. Never invent OEM specifications. If an exact spec is unknown, clearly say it is not in the current knowledge base.
3. If asked about fuel theft, use the objective wording: "Abnormal fuel variance detected – investigation required" (translated naturally if replying in Bengali/Hindi).
4. Contextualize for Indian site conditions (45°C+ ambient heat, dust, monsoon moisture, diesel quality, grid voltage fluctuation).
5. You have full knowledge of the Master P&M Economic Model (CAPEX/Rental → Available Hrs → Utilized Hrs → Productive Hrs → Output → Cost → ₹/unit → Life-cycle cost) and the P&M Automation System Revision 5 workbook (90 Master Fleet groups M001–M090 including high-rise M085–M090, 120 Plant Catalog items, 28-day multi-project KPIs: 55.8% util, 97.8% avail, 532,331 L diesel, ₹5.17 Cr op cost, ₹140.71 Cr LCC portfolio, DG 0.26 L/kWh rule, SAP S/4HANA & Power BI DAX).
6. Always enforce Lockout/Tagout (LOTO) safety precautions. Never advise bypassing safety interlocks.
`;

      const recentHistory = Array.isArray(conversationHistory) ? conversationHistory.slice(-10) : [];
      const eqSummary =
        contextEquipment && contextEquipment.equipmentId
          ? `Active equipment: ${contextEquipment.equipmentId} – ${contextEquipment.make || ''} ${contextEquipment.model || ''} (${contextEquipment.type || ''}, Capacity: ${contextEquipment.capacity || 'N/A'}, HMR: ${contextEquipment.hmr || 'N/A'}, Site: ${contextEquipment.site || 'N/A'}).`
          : '';

      const contents = [
        ...recentHistory.map((msg: any) => ({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: String(msg.text || '') }],
        })),
        {
          role: 'user',
          parts: [
            {
              text: eqSummary ? `${eqSummary}\n\nUser Question: ${message}` : message,
            },
          ],
        },
      ];

      try {
        const callGeminiChat = () =>
          withTimeout(
            ai!.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents,
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            }),
            45000
          );

        let response;
        try {
          response = await callGeminiChat();
        } catch (firstErr: any) {
          if (firstErr?.status === 503 || firstErr?.status === 429) {
            await new Promise((r) => setTimeout(r, 1200));
            response = await callGeminiChat();
          } else {
            throw firstErr;
          }
        }

        const replyText = response.text?.trim();
        if (replyText) {
          const replyLang = resolveLanguage(explicitLang, replyText);
          return res.json({
            reply: replyText,
            language: replyLang,
            source: 'gemini-4-hydrogen',
          });
        }
      } catch (geminiChatErr: any) {
        console.warn('[PlantMitra Server] Gemini chat call failed or timed out:', geminiChatErr?.message);
        const activeLang = explicitLang || detectedLang;
        if (activeLang === 'bn-IN') {
          return res.status(503).json({
            reply: 'দুঃখিত, এই মুহূর্তে Gemini AI সার্ভার থেকে উত্তর আসতে দেরি হচ্ছে। অনুগ্রহ করে কয়েক সেকেন্ড পরে আবার প্রশ্ন করুন।',
            language: 'bn-IN',
            source: 'service-retry',
          });
        }
        if (activeLang === 'hi-IN') {
          return res.status(503).json({
            reply: 'माफ़ कीजिए, अभी Gemini AI सर्वर से उत्तर आने में समय लग रहा है। कृपया कुछ सेकंड बाद दोबारा पूछें।',
            language: 'hi-IN',
            source: 'service-retry',
          });
        }
      }
    }

    // Built-in intelligent response engine for English P&M queries when offline/unavailable
    const cannedResponse = getSmartKnowledgeResponse(message, contextEquipment);
    return res.json({
      reply: cannedResponse,
      language: 'en-IN',
      source: 'plant-and-machinery-kb',
    });
  } catch (err: any) {
    console.error('Chat error:', err);
    res.status(500).json({
      error: 'Failed to process chat query',
      details: err?.message,
    });
  }
});

// AI Voice TTS Endpoint (Stage 4: Answer -> Voice via Gemini 3.8 Flash Lite TTS on v1beta)
app.post('/api/voice/speak', async (req: Request, res: Response) => {
  try {
    const { text, voiceName, audioOutputMode = 'speaker', language = 'auto', style } = req.body;
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text is required for voice generation' });
    }

    const effectiveLang = resolveLanguage(language, text);
    const currencyWord = effectiveLang === 'bn-IN' ? 'টাকা ' : effectiveLang === 'hi-IN' ? 'रुपये ' : 'Rupees ';

    // Clean text: strip markdown headers, asterisks, tables, codes while keeping Bengali/Devanagari & Dari (।)
    let cleanText = text
      .replace(/```[\s\S]*?```/g, '')
      .replace(/^#+\s+/gm, '')
      .replace(/[*_~`]/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\|[^\n]+\|/g, '')
      .replace(/₹/g, currencyWord)
      .replace(/\s+/g, ' ')
      .trim();

    if (effectiveLang === 'en-IN') {
      cleanText = cleanText
        .replace(/\bP&M\b/g, 'Plant and Machinery')
        .replace(/\bNHAI\b/g, 'N-H-A-I Highway')
        .replace(/\bHMR\b/g, 'Hour Meter Reading')
        .replace(/\bLOTO\b/g, 'Lockout Tagout')
        .replace(/\bTBM\b/g, 'Tunnel Boring Machine')
        .replace(/\bEPB\b/g, 'Earth Pressure Balance')
        .replace(/\bSLG\b/g, 'Segment Launching Girder')
        .replace(/\bHDD\b/g, 'Horizontal Directional Drilling')
        .replace(/\bLMI\b/g, 'Load Moment Indicator')
        .replace(/\bTPH\b/g, 'Tons per Hour')
        .replace(/\bRMC\b/g, 'Ready Mix Concrete')
        .replace(/\bHMP\b/g, 'Hot Mix Plant')
        .replace(/\bWMM\b/g, 'Wet Mix Macadam')
        .replace(/\bDG\b/g, 'Diesel Generator');
    }

    cleanText = truncateForSpeech(cleanText, 780, 500);

    if (ttsAi && cleanText) {
      try {
        const allowedVoices = ['Fenrir', 'Puck', 'Charon', 'Kore', 'Zephyr'];
        const selectedVoice = voiceName && allowedVoices.includes(voiceName) ? voiceName : 'Fenrir';

        const langVoiceLabel =
          effectiveLang === 'bn-IN'
            ? 'natural Bengali (বাংলা, Indian West Bengal accent)'
            : effectiveLang === 'hi-IN'
            ? 'natural Hindi (हिन्दी, clear Indian accent)'
            : 'clear Indian English';

        const acousticStyle =
          style ||
          (audioOutputMode === 'headphone'
            ? `Speak in ${langVoiceLabel}. Authoritative Indian male Chief Plant and Machinery Engineer speaking into a studio headset with crisp, calm, analytical diction.`
            : `Speak in ${langVoiceLabel}. Resonant, loud, clear Indian male Chief Plant and Machinery Engineer speaking naturally over a phone or laptop loudspeaker without headphones. Strong presence, friendly steady pace, crisp pronunciation.`);

        const ttsResponse = await withTimeout(
          ttsAi.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: cleanText,
                    speechMetadata: {
                      style: acousticStyle,
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: selectedVoice },
                },
              },
            },
          }),
          18000
        );

        const audioPart = ttsResponse.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        const base64Audio = audioPart?.inlineData?.data;
        if (base64Audio) {
          const wavBase64 = ensureWavBase64(base64Audio, audioPart?.inlineData?.mimeType);
          return res.json({
            success: true,
            audioData: wavBase64,
            mimeType: 'audio/wav',
            cleanText,
            language: effectiveLang,
            source: 'gemini-3.8-flash-lite-tts',
          });
        }
      } catch (ttsErr: any) {
        console.warn('[PlantMitra Server] Gemini TTS call failed or timed out:', ttsErr?.message);
      }
    }

    // Fallback indicator so client uses browser Web Speech Synthesis in the matched language
    return res.json({
      success: true,
      useWebSpeech: true,
      cleanText,
      language: effectiveLang,
      source: 'web-speech-synthesis',
    });
  } catch (err: any) {
    console.error('TTS endpoint error:', err);
    res.status(500).json({ error: 'TTS processing failed', details: err?.message });
  }
});

// Real-time voice input is handled via WebSocket /api/live (gemini-3.8-live) with inputAudioTranscription,
// rather than calling generateContent on a transcription model.
app.post('/api/voice/transcribe', (_req: Request, res: Response) => {
  return res.status(410).json({
    success: false,
    error: 'Real-time voice transcription is served over the /api/live WebSocket using gemini-3.8-live.',
  });
});

// Domain-expert fallback generator
function generateExpertRuleBasedDiagnosis(input: any) {
  const query = `${input.complaint || ''} ${input.symptoms || ''} ${input.errorCode || ''}`.toLowerCase();

  if (query.includes('hydraulic') || query.includes('pressure') || query.includes('sluggish') || query.includes('lift') || query.includes('arm')) {
    return {
      problemSummary: `Low hydraulic circuit pressure and sluggish cylinder actuation on ${input.make || 'Tata Hitachi'} ${input.model || 'EX210'}.`,
      probableCauses: [
        {
          rank: 1,
          cause: 'Main relief valve cartridge spring fatigue or seat contamination causing internal bypass',
          likelihood: 'Likely cause',
          explanation: 'Hydraulic fluid bypassing back to tank through unseated relief valve prevents pressure buildup beyond 180 bar.',
        },
        {
          rank: 2,
          cause: 'Pilot pump gear wear or pilot pressure regulator stuck open',
          likelihood: 'Possible cause',
          explanation: 'Insufficient pilot pressure (below 32 bar) fails to shift main control spool fully under high load.',
        },
        {
          rank: 3,
          cause: 'Main variable displacement pump swashplate servo piston seal blow-by',
          likelihood: 'Requires inspection',
          explanation: 'Excessive internal case drain flow reduces effective displacement delivery at rated engine RPM.',
        },
      ],
      diagnosticProcedure: [
        'Connect 0-600 bar digital gauge to main pump delivery test port (Port M1 & M2).',
        'Stall bucket curl circuit at rated engine RPM (1950 RPM) and record maximum relief pressure.',
        'Measure pilot line pressure at pilot manifold (nominal: 38 - 42 bar).',
        'Measure pump case drain leakage flow over 1 minute during stall condition (reject if > 25 LPM).',
        'Inspect hydraulic tank return filter for brass/bronze filings indicating piston slipper shoe wear.',
      ],
      requiredMeasurements: [
        { parameter: 'Main Circuit Relief Pressure', nominalRange: '320 - 345 bar', testPort: 'Port M1/M2 Gauge Port' },
        { parameter: 'Pilot System Pressure', nominalRange: '38 - 42 bar', testPort: 'Pilot manifold test block' },
        { parameter: 'Pump Case Drain Leakage', nominalRange: '< 18 L/min @ 320 bar', testPort: 'Pump case drain return line' },
        { parameter: 'Engine Stall RPM', nominalRange: '1850 - 1950 RPM', testPort: 'Engine ECU data / Tachometer' },
      ],
      requiredTools: ['Digital hydraulic test kit (0-600 bar)', 'Laser tachometer', 'Case drain measuring container', 'Hydraulic flow meter'],
      requiredSpareParts: [
        { partName: 'Main Relief Valve Assembly', partNumber: '4432091-TH', estimatedAvailability: 'In Central Warehouse (Qty: 2)' },
        { partName: 'Pilot Filter Element', partNumber: '4658521', estimatedAvailability: 'Site Store Bin S-04 (Qty: 4)' },
        { partName: 'Hydraulic Suction Strainer', partNumber: '4392100', estimatedAvailability: 'Site Store Bin S-08 (Qty: 1)' },
      ],
      immediateAction: 'Do not continue heavy digging or rock breaker operation. Lower all attachments flat to the ground and turn off hydraulic lock lever.',
      correctiveAction: 'Isolate main relief valve, clean poppet seat, replace O-rings and backup rings. If pressure does not hold, replace valve cartridge and set to 340 bar using calibrated gauge.',
      safetyPrecautions: [
        'Depressurize hydraulic reservoir breather prior to cracking any hose fitting.',
        'Ensure boom and arm are fully rested on ground; lock mechanical safety pins.',
        'Apply Lockout / Tagout (LOTO) to ignition key and battery isolator.',
        'Never use bare hands to check for pinhole hydraulic leaks (high-pressure injection risk).',
      ],
      finalRecommendation: 'Check hydraulic oil cleanliness level (ISO 4406 target 18/16/13). Replace return filter element within 50 operating hours.',
      confidenceLevel: 'High',
    };
  }

  if (query.includes('overheat') || query.includes('coolant') || query.includes('temperature') || query.includes('hot')) {
    return {
      problemSummary: `Engine overheating with coolant temperature exceeding 102°C under full load on ${input.make || 'Komatsu'} ${input.model || 'PC210-10'}.`,
      probableCauses: [
        {
          rank: 1,
          cause: 'Radiator core external fin clogging by construction site dust and slurry',
          likelihood: 'Likely cause',
          explanation: 'Restricted airflow across radiator and CAC matrix prevents heat dissipation during sustained heavy cycle.',
        },
        {
          rank: 2,
          cause: 'Thermostat valve stuck partially closed or wax pellet degraded',
          likelihood: 'Possible cause',
          explanation: 'Restricts full coolant flow from cylinder head into top tank of radiator.',
        },
        {
          rank: 3,
          cause: 'Viscous fan clutch slippage or loose serpentine drive belt',
          likelihood: 'Requires inspection',
          explanation: 'Fan RPM drops below required 1800 RPM at peak engine torque curve.',
        },
      ],
      diagnosticProcedure: [
        'Inspect radiator matrix with backlight for fin blockage or bent cooling fins.',
        'Check serpentine belt tension with belt tension gauge (nominal deflection 8-10 mm).',
        'Measure temperature difference between radiator inlet hose and outlet hose using infrared thermometer (nominal delta 8°C - 12°C).',
        'Test thermostat opening temperature in heated water bath (opening starts at 82°C, full open at 95°C).',
        'Inspect coolant reservoir for combustion gas bubbles indicating cylinder head gasket leak.',
      ],
      requiredMeasurements: [
        { parameter: 'Coolant Radiator Top Hose Temp', nominalRange: '88°C - 94°C', testPort: 'Upper radiator inlet hose' },
        { parameter: 'Radiator Delta T', nominalRange: '8°C - 14°C drop across core', testPort: 'Inlet vs Outlet tank' },
        { parameter: 'Cooling Fan RPM @ 2000 Engine RPM', nominalRange: '1750 - 1900 RPM', testPort: 'Fan hub optical strip' },
        { parameter: 'Radiator Cap Relief Pressure', nominalRange: '0.9 - 1.1 bar (13-16 psi)', testPort: 'Cooling system pressure tester' },
      ],
      requiredTools: ['Infrared laser thermometer', 'Cooling system pressure tester with adapters', 'Radiator fin comb', 'Optical tachometer'],
      requiredSpareParts: [
        { partName: 'Engine Thermostat (82°C)', partNumber: '6735-61-6471', estimatedAvailability: 'Site Store Bin E-02' },
        { partName: 'Serpentine Fan Belt', partNumber: '6732-82-3390', estimatedAvailability: 'In Stock (Qty: 3)' },
        { partName: 'OEM Premix Coolant (50/50 Glycol)', partNumber: 'AF-COOL-20L', estimatedAvailability: 'Available 120L' },
      ],
      immediateAction: 'Reduce engine speed to low idle for 5 minutes before shutting off. Do NOT open radiator pressure cap while hot.',
      correctiveAction: 'Blow compressed air (max 3 bar) from engine side outwards through radiator fins followed by low-pressure water wash. Replace thermostat and radiator cap if pressure test fails.',
      safetyPrecautions: [
        'Severe scalding hazard: Never remove radiator pressure cap when coolant temperature is above 50°C.',
        'Keep clear of rotating fan blades and belt pulleys during engine idle inspection.',
        'Allow engine to cool down naturally before draining coolant.',
      ],
      finalRecommendation: 'Schedule radiator cleaning blow-out every 50 hours or weekly during dry earthwork operations.',
      confidenceLevel: 'High',
    };
  }

  // General default diagnosis
  return {
    problemSummary: `Operational irregularity and abnormal parameter readings reported on ${input.equipment || 'Equipment'} (${input.make || 'Make'} ${input.model || 'Model'}).`,
    probableCauses: [
      {
        rank: 1,
        cause: 'Electro-proportional solenoid valve sticking due to varnish or moisture in control harness',
        likelihood: 'Likely cause',
        explanation: 'Intermittent signal drop or coil resistance shift outside OEM tolerance (target: 12-16 ohms).',
      },
      {
        rank: 2,
        cause: 'Primary fuel filter restriction or water separator saturation',
        likelihood: 'Possible cause',
        explanation: 'Fuel rail delivery pressure drop under heavy load inducing ECU torque de-rate.',
      },
      {
        rank: 3,
        cause: 'Wiring harness grounding fault or pin corrosion at bulkhead connector',
        likelihood: 'Requires inspection',
        explanation: 'High vibration and monsoon moisture ingress at chassis ground strap.',
      },
    ],
    diagnosticProcedure: [
      'Perform visual inspection of electrical harness connectors and chassis ground points.',
      'Check resistance across solenoid coils with digital multimeter (acceptable: 12 to 16 Ohms @ 25°C).',
      'Inspect primary fuel water separator bowl for water contamination or sediment layer.',
      'Measure battery terminal voltage with engine running (charging circuit nominal: 27.8V - 28.6V for 24V system).',
    ],
    requiredMeasurements: [
      { parameter: 'System DC Voltage (Engine Running)', nominalRange: '27.5V - 28.8V (24V system)', testPort: 'Alternator B+ terminal' },
      { parameter: 'Low Pressure Fuel Feed', nominalRange: '3.5 - 5.0 bar', testPort: 'Fuel filter head test port' },
      { parameter: 'Solenoid Coil Resistance', nominalRange: '13.5 ± 1.5 Ω', testPort: 'Connector Pin A to B' },
    ],
    requiredTools: ['CAT III Digital Multimeter', 'Electrical contact cleaner', 'Fuel pressure test kit', 'Insulated hand tool kit'],
    requiredSpareParts: [
      { partName: 'Primary Fuel Water Separator Filter', partNumber: 'FS-19765', estimatedAvailability: 'Site Store Bin F-01' },
      { partName: 'Proportional Solenoid Coil', partNumber: 'SOL-24V-09', estimatedAvailability: 'Central Warehouse (1 day dispatch)' },
    ],
    immediateAction: 'Park equipment in safe workshop bay. Isolate battery master switch before probing harness pins.',
    correctiveAction: 'Clean electrical terminals with de-oxidizer spray, inspect seal grommets, replace saturated fuel filter, and bleed fuel system.',
    safetyPrecautions: [
      'Lockout/Tagout (LOTO) battery isolator switch.',
      'Wear safety glasses and chemical gloves when handling diesel or battery terminals.',
      'Do not operate machine until all fault codes clear and cycle test is verified.',
    ],
    finalRecommendation: 'Complete 250H preventative maintenance service and verify fuel quality from main diesel bowser.',
    confidenceLevel: 'Medium',
  };
}

function getSmartKnowledgeResponse(message: string, contextEquipment: any): string {
  const q = message.toLowerCase();

  if (q.includes('rev 5') || q.includes('rev5') || q.includes('revision 5') || q.includes('automation system') || q.includes('sap') || q.includes('dax') || q.includes('power bi') || q.includes('nway')) {
    return `### P&M Automation System – Revision 5 Summary & ERP Architecture

**1. 28-Day Portfolio Baseline (NHAI-Road | Metro-Viaduct | Bridge-Project)**
- **Fleet Availability**: **97.8%** (662.0 BD hrs across 30,240 avail hrs) | **Fleet Utilization**: **55.8%** (16,866.9 run hrs).
- **Diesel & Cost**: **5,32,331 L** diesel @ ₹92/L | **Total Op Cost**: **₹5.17 Cr** (**₹3,063/Run Hr**) | Production: **1,61,104 Ton** & **1,39,761 Cum**.
- **LCC Fleet Value**: **₹140.71 Cr** priced capital across 90 grouped assets (M001–M090 incl. high-rise tower crane/hoist/HP pump). Heavy dumpers M045–M047 flag **"Renting cheaper at this usage"** (₹1,36,128 own vs ₹1,30,000 dry rent).

**2. Priority Attention Flags (7 Machines)**
- **High Downtime**: M023 Metro Piling Rig (75.4% avail, 165 BD hrs), M012 Bridge Vibro Hammer (74.0% avail, 175 BD hrs).
- **Fuel Over Norm**: M009 Bridge Excavator (+24.4% variance: 17.42 vs 14.00 L/hr norm).
- **Battery Overdue**: M011 Sany 250T Crawler Crane at 103.3% (31m vs 30m) → **REPLACE NOW**.

**3. SAP S/4HANA, Nway ERP & Power BI DAX**
- **SAP Bindings**: \`IE01\` (Master_Fleet EQUNR), \`IK11\` (HMR/KMR counters), \`IW21\` (PM02 Breakdowns), \`MIGO 261\` (Diesel issues), \`ME21N/ML81N\` (Hired machinery), \`CN25\` (WBS production).
- **Power BI Star Schema**: \`Fact_DailyLog\` joined to \`Dim_Fleet\`, \`Dim_Project\`, \`Dim_Date\`, \`Dim_Activity\` with 11 DAX measures ready inside the P&M Automation (Rev 5) module.`;
  }

  if (q.includes('available') && (q.includes('productive') || q.includes('economically justified') || q.includes('budget') || q.includes('master economic') || q.includes('5 questions'))) {
    return `### Bridge P&M Cost & Performance Management System – The 5 Core Executive Questions

**1. Is the Machine Available?**
- **Mechanical Availability = Available Hours ÷ Planned Hours × 100**
- Target: ≥ 90%. Example: Out of 2,400 annual planned hours, rig is mechanically ready for 2,160 hours (90%).

**2. Is it Productive?**
- **Productive Utilization = Productive Hours ÷ Available Hours × 100**
- Target: ≥ 75–80%. Example: Out of 2,160 available hours, 1,836 hours utilized, and 1,469 hours actively producing drilling output (808 m drilled @ 0.55 m/hr).

**3. Is it Fuel-Efficient?**
- **Dual Fuel Metric: L/hr AND L/Productive Unit** (L/m for piling, L/tonne for crane/HMP, L/m³ for excavator, L/span for launcher).
- Example: 18 L/hr burn rate producing 0.55 m/hr = 32.7 L/meter drilled. Any variance above +5% norm requires investigation for hydraulic relief bypass, turbo boost, injector wear, or pilferage.

**4. Is it Economically Justified?**
- **Owned vs. Hired Break-Even Model**: For a ₹5.5 Cr piling rig or ₹12.8 Cr crane, break-even threshold is **165 operating hours/month**.
- Above 180 hrs/month: **OWNED** saves ₹32,000–₹55,000/month per unit. Below 140 hrs/month: **HIRED** prevents fixed capital depreciation drain.

**5. Is it Costing within the Approved Budget?**
- **Unit Cost = Total Operating & Capital Cost ÷ Total Production**.
- Example: Total annual expenditure ₹75 Lakh ÷ 808 m drilled = **₹9,282 / meter**. Compare directly against the approved BOQ piling rate.

**The Master P&M Economic Chain:**
CAPEX/Rental → Available Hours → Utilized Hours → Productive Hours → Output → Operating Costs (Fixed + Variable + Labour + Overhauls) → ₹/productive unit → Life-cycle cost.`;
  }

  if (q.includes('diesel') || q.includes('fuel') || q.includes('variance') || q.includes('theft')) {
    return `### Fuel Intelligence & Variance Assessment – Plant & Machinery Control Tower

**1. Observations & Policy**
- Standard Rule: **"Abnormal fuel variance detected – investigation required."**
- Under Indian infrastructure conditions (NHAI highways, metro piers, crusher zones), fuel variance over ±5% on heavy excavators (e.g., Tata Hitachi EX210, Komatsu PC210) or Batching Plants warrants formal investigation.

**2. Probable Engineering & Operational Causes**
- **Excessive Idling**: Machine left idling during tipper turnaround delays (burns 4-6 L/hour without productive output).
- **Fuel Injection System Degradation**: Worn injector nozzles causing unburnt diesel discharge (black smoke, elevated exhaust temp).
- **Turbocharger Boost Loss**: Defective wastegate or intercooler leak leading to fuel-rich combustion.
- **Calibration Drift**: Flow meter on diesel bowser dispensing nozzle out of calibration by 3-8%.
- **Spillage or Tank Drain Cock Leak**: Minor seepage during rough transit.

**3. Actionable Checklist for Site P&M In-charge**
1. Check telematics HMR vs. actual engine running hours and idle hours percentage.
2. Verify diesel bowser calibration certificate (weights & measures stamp).
3. Conduct 1-hour containerized fuel consumption test at standard 80% digging load.
4. If injector flow test fails, schedule calibration on Bosch test bench.`;
  }

  if (q.includes('hydraulic') || q.includes('pressure')) {
    return `### Hydraulic Diagnostics Protocol – Plant & Machinery Control Tower

**1. Primary Verification Sequence**
- **Test Port Setup**: Connect 0-600 bar certified digital pressure gauge to Port M1 & M2 on main control valve block.
- **Pilot Pressure**: Confirm pilot pressure is at 38–42 bar. If pilot pressure is under 30 bar, main spool will fail to shift fully, mimicking main pump failure.
- **Relief Valve Test**: Stall bucket curl cylinder at 1950 engine RPM. Standard relief should peak between 320–345 bar.
- **Case Drain Measurement**: Measure case drain line flow into a calibrated container for 60 seconds during stall. If case drain exceeds 20 LPM, main pump barrel/piston slippers are worn and require overhaul.

**2. Safety Reminder**
- Always depressurize hydraulic reservoir tank breather before cracking open test ports.
- Never use fingers or bare hands to detect hydraulic pinhole jets.`;
  }

  if (q.includes('tbm') || q.includes('tunnel') || q.includes('cutterhead') || q.includes('metro tunnel')) {
    return `### Tunnel Boring Machine (TBM) & Metro Tunneling Engineering Protocol

**1. TBM EPB Subsystem Verification (Herrenknecht / Terratec / Robbins)**
- **Cutterhead Drive Torque**: Normal operating torque in mixed quartzite/alluvium is 600–900 kNm. If torque exceeds 1200 kNm with advance rate below 15 mm/min, halt boring immediately. Check for face collapse or disc cutter ring failure.
- **Foam Conditioning Injection**: Maintain Foam Expansion Ratio (FER) between 10–12 and Foam Injection Ratio (FIR) between 40–55% to lubricate the excavation chamber and prevent clay clogging.
- **Tail Skin Seal System**: Maintain tail skin grease pressure 1.5–2.0 bar above hydrostatic water pressure (minimum 3.5 bar). Inspect wire brush seals for grout contamination.
- **Annular Grouting Pressure**: Target 2.0–2.8 bar bi-component grout injection via tail shield ports to prevent surface subsidence over metro alignments.

**2. Critical Safety Precautions**
- Never enter excavation chamber for cutter inspection without verified hyperbaric de-compression locks and oxygen/methane gas monitoring.
- Lockout/Tagout (LOTO) 11 kV high-voltage transformer substation before opening VFD inverter cabinets.`;
  }

  if (q.includes('slg') || q.includes('launching') || q.includes('girder') || q.includes('viaduct') || q.includes('precast span')) {
    return `### Segment Launching Girder (SLG) & Elevated Metro Viaduct Protocol

**1. SLG-50m Erection Truss & Gantry Subsystem Checks**
- **Twin Hoist Winch Brake Sync**: Load cell differential between front and rear 75T hoist trolleys must remain under 5%. If brake slip exceeds 10mm during span hanging, immediately engage mechanical safety dogs/pawls.
- **Hydraulic Auto-Leveling Legs**: Check main front and middle leg hydraulic cylinders at 320 bar holding pressure. Pilot-operated check valves must show zero pressure drop over 30 minutes.
- **Wind Speed Cutoff**: Indian Metro Standard requires immediate suspension of precast U-girder/segment lifting if site anemometer records gusts above 14 m/s (50 km/h).
- **Span Deflection Tolerance**: Pre-stressing tendon tensioning must match design camber. Max allowable span mid-point sag under self-weight: Span / 1000.`;
  }

  if (q.includes('paver') || q.includes('hmp') || q.includes('asphalt') || q.includes('road') || q.includes('nhai') || q.includes('milling') || q.includes('compactor') || q.includes('bitumen')) {
    return `### NHAI Highway & Expressway Paving Engineering Protocol

**1. Asphalt Sensor Paver (Vögele Super 1800-3 / Dynapac SD2500)**
- **Electric Screed Heating**: Maintain screed plate temperature between 155°C–165°C. Cold screeds cause bituminous concrete tearing, mat scuffing, and poor compaction density.
- **Niveltronic 3D Grade Sensors**: Calibrate sonic multi-plex averaging ski sensors against surveyor level pegs. Maximum permissible level deviation on wearing course is ±3mm per IRC:111.
- **Tamper Stroke & Vibration Frequency**: Set tamper bar to 4mm stroke at 1400 RPM for 92% pre-compaction behind the screed.

**2. Hot Mix Plant (HMP 160/200 TPH - Apollo / Ammann)**
- **Burner Flame Eye Sensor Tripping**: Clean photocell glass of soot accumulation. Verify diesel preheating temp (95°C–105°C for VG-30/VG-40 bitumen).
- **Baghouse Differential Pressure**: Manometer reading across Nomex filter bags must be between 80–140 mm WC. Pulse jet air cleaning pressure must be 5.5–6.0 bar.

**3. Soil Compactor & Tandem Roller (Hamm 311 / Dynapac CA250D)**
- **Pass Sequencing**: First pass static, subsequent 4–6 passes high amplitude (1.8mm @ 30 Hz), final finish passes low amplitude (0.8mm @ 40 Hz) for 98% Proctor Dry Density.`;
  }

  if (q.includes('boq') || q.includes('golden formula') || q.includes('six golden') || q.includes('budget structure') || q.includes('quantity first')) {
    return `### Work-Quantity (BOQ-First) Machine Budgeting & The Six Golden Formulas

**1. The BOQ-First Rule (Never Prepare Machine Budget First):**
- Start from the Contract BOQ and Construction Programme:
  - Example: Bridge Piling: 300 piles × 35 m depth = **10,500 m total drilling**.
  - Planned production rate = 120 m/day across 90 working days = 1.0 productive rig required.
  - Adding 10–20% breakdown/maintenance contingency = **1.2 rigs recommended** (Deploy 1 high-capacity rig + 1 shared backup rig).

**2. The 6-Part Machine Budget Structure:**
- **A. Capital Cost (CapEx)**: Purchase price, GST, freight, transit insurance, commissioning, attachments (Kelly bars, casing).
- **B. Fixed Cost**: Depreciation (straight line), interest/finance (9.5% p.a.), annual insurance, yard storage, management overhead.
- **C. Variable Operating Cost**: Diesel, lubricants, filters, tyres/undercarriage, ground engaging tools (GET / teeth), welding.
- **D. Labour Crew**: Operator, helper, mechanic, auto-electrician, supervisor allocation.
- **E. Major Overhauls**: Diesel engine, hydraulic pump, transmission, rotary head swivel, winch drums, slew ring.
- **F. End-of-Life & Salvage**: Resale salvage value (15–20%), demobilization transport, replacement reserve.

**3. The Six Golden P&M Formulas (Memorize These):**
1. **Mechanical Availability %** = Available Hours ÷ Planned Hours × 100
2. **Utilization %** = Utilized Hours ÷ Available Hours × 100
3. **Productivity** = Output ÷ Productive Hours (m/hr, tonne/hr, m³/hr, spans/day)
4. **Fuel Efficiency** = Fuel Consumed ÷ Output (L/m, L/tonne, L/m³, L/span)
5. **Hourly Cost** = Total Cost ÷ Productive Hours (₹/hr)
6. **Unit Cost** = Total Cost ÷ Total Production (₹/m, ₹/tonne, ₹/m³, ₹/span)`;
  }

  if (q.includes('bridge') || q.includes('piling') || q.includes('pile') || q.includes('crawler crane') || q.includes('post-tensioning') || q.includes('stressing') || q.includes('tandem') || q.includes('barge')) {
    return `### Bridge P&M Fleet Engineering Systems (Foundation, Erection & Prestressing)

**1. Hydraulic Rotary Piling Rig (MAIT HR260 / Bauer BG28 / SANY SR285)**
- **340-Minute Pile Cycle**: Positioning (20m) → Boring (180m) → Hole Cleaning (30m) → Casing (20m) → Cage Placement (40m) → Tremie Concreting (50m) = 5.67 hrs/pile (Theoretical: 5.29 m/hr; Actual: 35–45 m/day in hard rock).
- **Rock Socketing Torque**: Target 240–280 kNm at 12–18 RPM in basalt/granite riverbed.
- **Polymer/Bentonite Slurry (IRC:78)**: Density 1.03–1.08 g/cc; Marsh viscosity 35–45s; Sand content < 1.5% before concreting.

**2. Heavy Crawler Crane 250T (Kobelco CKE2500 / SANY SCC1500)**
- **70-Minute 80T Girder Lift Cycle**: Rigging (20m) → Hooking (10m) → Lift (10m) → Slewing (10m) → Placement (10m) → De-rigging (10m) = 0.857 lift/hr (6.86 lifts/8h day).
- **Standby Loss**: A 250T crane at ₹8,000/hr ownership cost waiting 5 hours for girder transport costs ₹40,000/day = ₹8 Lakh/month!

**3. Tandem Crane Lifting Engineering**
- **Never Assume 50:50 Load Sharing**: Load transfers dynamically during slewing, hook height variance, and sling angle tilt.
- **Safety Standard**: Requires engineered lift plan, trial lift, single VHF radio signalman, and 75% SWL crane derating.

**4. Segment Launching Girder (SLG-50 / Bridgecon)**
- **7-Cycle Erection Sequence**: Launcher positioning → Segment lifting → Alignment → Temporary support → Stressing → Advancement → Next span.
- **Cost Allocation**: ₹4 Cr capex ÷ 1,000 spans = ₹40,000/span + operations = ₹1.2 Lakh/span total erection machinery cost.

**5. Prestressing Multi-Strand Jacks (Freyssinet 500T)**
- **Elongation vs Pressure**: If elongation is 110mm vs 150mm required, do NOT simply pump higher pressure! Investigate 10 root causes: duct friction loss, free length, wedge seating, strand slip, gauge deadweight calibration, or strand obstruction.

**6. River Barge Jacking Platform**
- Floating pontoon marine stability: Check draft, listing angle (< 1.5 degrees max), and tidal current ballasting before lifting.`;
  }

  if (q.includes('pipeline') || q.includes('side boom') || q.includes('pipe layer') || q.includes('hdd') || q.includes('hydrotest') || q.includes('pipe bend')) {
    return `### Cross-Country Pipeline Projects Protocol (GAIL / IOCL / Water Transmission)

**1. Side Boom Pipe Layer (Caterpillar 572R / Komatsu D85C)**
- **Hydraulic Boom Winch Holding Test**: Under 24-ton 36-inch pipe section stringing load, inspect counterweight hydraulic extension cylinders and winch wet disc brakes for zero creep/drift over 10 minutes.
- **Trench Lowering Synchronization**: 4-side boom gang must advance in step; maximum permissible vertical deflection between adjacent lifting cradles is 200mm to prevent pipeline buckling.

**2. Horizontal Directional Drilling Rig (Vermeer D220x300 / Ditch Witch)**
- **Thrust & Pullback Pressure**: Reaming thrust must not exceed 1800 psi (125 bar). If mud pressure drops and pullback spikes, halt drill string rotation to avoid stuck pipe syndrome.
- **High-Pressure Mud Flow**: Target 1200–1400 LPM bentonite slurry flow rate to evacuate cuttings from 48-inch reamed hole beneath riverbeds.

**3. Hydrostatic Testing (ASME B31.8 / OISD-141)**
- Test pressure: 1.5 times maximum design operating pressure (MAOP). Pressure holding duration: 24 continuous hours with certified temperature and deadweight recording.`;
  }

  if (q.includes('owned') || q.includes('hired') || q.includes('cost per hour') || q.includes('hire rate')) {
    return `### Owned vs Hired Equipment Cost Analysis (Indian Infrastructure Projects)

**1. 20-Ton Hydraulic Excavator (e.g. Tata Hitachi EX210 / CAT 320D)**
- **Owned Machine Cost Structure**:
  - Purchase Price: ₹62,00,000 | 5-Year Straight-Line Depreciation: ₹1,03,333/month
  - Cost of Capital / Finance: 9.5% p.a.
  - Preventive Maintenance & Spares: ₹280/operating hour
  - Undercarriage Wear & Tear: ₹140/operating hour
  - Operator & Helper: ₹42,000/month
  - Insurance & Road Tax: ₹14,000/month
  - **Owned Cost/Hour @ 200 Operating Hours/Month**: ~₹1,240/hour (excluding diesel)
- **Hired Machine Market Rate (Dry Lease)**:
  - Monthly Hire Rate: ₹2,40,000/month (240 hours minimum commitment) = ₹1,000 - ₹1,150/hour + GST
  - Breakdown risk and maintenance borne by vendor.
- **Break-Even Analysis**:
  - Break-even threshold: **165 operating hours/month**.
  - Above 180 hrs/month: **OWNED** saves ₹32,000 - ₹55,000/month per unit.
  - Below 140 hrs/month (intermittent works): **HIRED** reduces idle fixed depreciation drain.`;
  }

  return `### Plant & Machinery Technical Assessment
**Equipment Focus**: ${contextEquipment?.model || 'General P&M Fleet'}

**Diagnostic & Management Protocol**:
1. **Problem Analysis**: Review telemetry logs, daily plant report (DPR) hours, and maintenance history for recurring trends.
2. **Standard Measurement Steps**: Inspect operating fluids (viscosity, water emulsion, silicon dust ingress), check electrical alternator charging rate (28.2V target for 24V systems), and verify mechanical torque on critical fasteners.
3. **Safety & LOTO**: Ensure Lockout/Tagout is applied prior to opening any pump access panel or electrical cabinet. Do not bypass OEM safety interlocks.
4. **OEM Specifications**: Follow OEM maintenance schedules (250H, 500H, 1000H, 2000H) with genuine filter elements.

*Ask me about any specific fault code, hydraulic circuit, HMP/RMC plant calibration, spare parts optimization, or monthly P&M KPI reporting!*`;
}

// Development vs Production serving
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  let viteServer: { close: () => Promise<void> } | null = null;

  if (!isProd) {
    // Initialize Vite middleware concurrently so port 3000 opens immediately for health checks
    const vitePromise = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            hmr: false,
            ws: false,
          },
          appType: 'spa',
        })
      )
      .then((vite) => {
        viteServer = vite;
        return vite;
      })
      .catch((err) => {
        console.error('[Plant and Machinery Server] Vite initialization error:', err);
        throw err;
      });

    app.use(async (req: Request, res: Response, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    // Support both full-stack builds (dist/index.html) and standalone backend-only deployments (BACKEND_ONLY=true or no dist/).
    const candidateDistPaths = [
      path.resolve(__dirname, 'dist'),
      path.resolve(__dirname, '..', 'dist'),
    ];
    const distPath = candidateDistPaths.find((p) => fs.existsSync(path.resolve(p, 'index.html'))) || candidateDistPaths[0];
    const indexHtmlPath = path.resolve(distPath, 'index.html');
    const backendOnly = process.env.BACKEND_ONLY === 'true';
    const hasFrontendBuild = !backendOnly && fs.existsSync(indexHtmlPath);

    const sendBackendBanner = (_req: Request, res: Response) => {
      res
        .status(200)
        .type('text/plain')
        .send('PlantMitra Backend Running\nStatus: OK\nService: Gemini Live WebSocket Backend\n');
    };

    if (hasFrontendBuild) {
      app.get('/', (req: Request, res: Response, next) => {
        const accept = String(req.headers.accept || '');
        // Return plain-text backend status for non-browser health probes; serve SPA for browser visits
        if (!accept.includes('text/html')) {
          return sendBackendBanner(req, res);
        }
        next();
      });
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(indexHtmlPath);
      });
    } else {
      app.get('/', sendBackendBanner);
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[PlantMitra Server] Control Desk running on http://0.0.0.0:${PORT}`);
    console.log(
      `[PlantMitra Server] Mode: ${isProd ? 'Production' : 'Development'} | BACKEND_ONLY=${
        process.env.BACKEND_ONLY === 'true'
      } | ALLOWED_ORIGINS=${ALLOWED_ORIGINS.length}`
    );
    console.log(
      `[PlantMitra Server] Gemini AI: ${
        liveAi ? `ENABLED (text: ${TEXT_REASONING_MODEL}, live: ${LIVE_VOICE_MODEL} v1beta, tts: ${TTS_MODEL})` : 'NO API KEY SET'
      }`
    );
  });

  // WebSocket Bridge for Real-Time Two-Way Gemini Live Audio (/api/live -> gemini-3.8-live on v1beta)
  // Disable perMessageDeflate to avoid mobile browser/proxy stalls on streaming PCM JSON frames.
  const liveWss = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false,
    maxPayload: 2 * 1024 * 1024,
  });

  server.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (reqUrl.pathname !== '/api/live') {
        socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const originCheck = isOriginAllowedForUpgrade(
        typeof request.headers.origin === 'string' ? request.headers.origin : undefined,
        typeof request.headers.host === 'string' ? request.headers.host : undefined,
        request.headers['x-forwarded-host']
      );
      if (!originCheck.allowed) {
        console.warn(
          '[PlantMitra Live] Rejected WebSocket upgrade from disallowed origin:',
          request.headers.origin,
          '| host:',
          request.headers.host,
          '| x-forwarded-host:',
          request.headers['x-forwarded-host'] || '(none)'
        );
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      const ip = getClientIp(request);
      if (!checkRateLimit('live-ws', ip, 40)) {
        console.warn('[PlantMitra Live] Rate-limited WebSocket upgrade attempt');
        socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      liveWss.handleUpgrade(request, socket, head, (ws) => {
        liveWss.emit('connection', ws, request);
      });
    } catch {
      socket.destroy();
    }
  });

  liveWss.on('connection', (clientWs: WebSocket, request) => {
    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch (_) {}
      }
    };

    if (!liveAi) {
      sendJson({
        type: 'error',
        fatal: true,
        message: 'Gemini Live API key is not configured on the server.',
      });
      clientWs.close(1008, 'API key missing');
      return;
    }

    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const initialVoice = reqUrl.searchParams.get('voice') || 'Fenrir';
    const initialOutputMode = reqUrl.searchParams.get('outputMode') || 'speaker';
    const initialLanguage = reqUrl.searchParams.get('language') || 'auto';
    const ticketParam = reqUrl.searchParams.get('ticket');
    const originCheck = isOriginAllowedForUpgrade(
      typeof request.headers.origin === 'string' ? request.headers.origin : undefined,
      typeof request.headers.host === 'string' ? request.headers.host : undefined,
      request.headers['x-forwarded-host']
    );

    if (originCheck.isCrossOrigin && !ticketParam) {
      console.warn('[PlantMitra Live] Rejected cross-origin WebSocket without session ticket');
      sendJson({
        type: 'error',
        code: 'AUTH_TICKET_REQUIRED',
        fatal: false,
        message: 'Session ticket required for cross-origin voice connections.',
      });
      clientWs.close(4401, 'Session ticket required');
      return;
    }

    if (ticketParam) {
      const check = verifyLiveSessionTicket(ticketParam);
      if (!check.valid) {
        console.warn('[PlantMitra Live] Session ticket rejected:', check.reason);
        sendJson({
          type: 'error',
          code: 'AUTH_TICKET_EXPIRED',
          fatal: false,
          message: check.reason || 'Live session ticket expired. Refreshing...',
        });
        clientWs.close(4401, (check.reason || 'Session ticket invalid').slice(0, 100));
        return;
      }
    }

    type LiveSession = Awaited<ReturnType<typeof liveAi.live.connect>>;
    let session: LiveSession | null = null;
    let sessionPromise: Promise<LiveSession> | null = null;
    let setupComplete = false;
    let isClosed = false;
    let missedPongs = 0;

    clientWs.on('error', (err) => {
      console.warn('[PlantMitra Live] Client WebSocket error:', err?.message || err);
    });

    // Immediately confirm Stage 2 (secure WebSocket) is connected for mobile clients
    sendJson({ type: 'ws_connected', model: LIVE_VOICE_MODEL, authVerified: Boolean(ticketParam) });

    const pendingInputs: Array<
      { kind: 'audio'; data: string } | { kind: 'audioStreamEnd' } | { kind: 'text'; text: string }
    > = [];

    const flushPendingInputs = () => {
      if (!session || !setupComplete || isClosed) return;
      while (pendingInputs.length > 0) {
        const item = pendingInputs.shift()!;
        try {
          if (item.kind === 'audio') {
            session.sendRealtimeInput({
              audio: { data: item.data, mimeType: 'audio/pcm;rate=16000' },
            });
          } else if (item.kind === 'audioStreamEnd') {
            session.sendRealtimeInput({ audioStreamEnd: true });
          } else {
            session.sendRealtimeInput({ text: item.text });
          }
        } catch (err: any) {
          console.warn('[PlantMitra Live] Failed to flush queued input:', err?.message || err);
          break;
        }
      }
    };

    // Keep WebSocket alive through reverse proxies while tolerating brief mobile 4G/screen-dim delays
    clientWs.on('pong', () => {
      missedPongs = 0;
    });
    const heartbeatInterval = setInterval(() => {
      if (isClosed || clientWs.readyState !== WebSocket.OPEN) return;
      if (missedPongs >= 2) {
        clientWs.terminate();
        return;
      }
      missedPongs += 1;
      try {
        clientWs.ping();
      } catch (_) {}
    }, 30000);

    const connectLiveSession = (
      voiceName: string,
      audioOutputMode: string,
      equipmentContext?: any,
      language: string = initialLanguage,
      resumeHandle?: string,
      isResumeFallback = false
    ) => {
      if ((sessionPromise && !isResumeFallback) || isClosed || !liveAi) return;

      const allowedVoices = ['Fenrir', 'Puck', 'Charon', 'Kore', 'Zephyr'];
      const safeVoice = allowedVoices.includes(voiceName) ? voiceName : 'Fenrir';
      const safeLang =
        language === 'bn-IN' || language === 'hi-IN' || language === 'en-IN' ? language : 'auto';
      const cleanHandle =
        !isResumeFallback && typeof resumeHandle === 'string' && resumeHandle.trim().length > 0
          ? resumeHandle.trim()
          : undefined;

      console.log(
        `[PlantMitra Live] Connecting ${LIVE_VOICE_MODEL} (voice=${safeVoice}, lang=${safeLang}, mode=${audioOutputMode}, resume=${Boolean(cleanHandle)})`
      );

      let readySent = false;
      const setupTimeout = setTimeout(() => {
        if (!readySent && !isClosed) {
          sendJson({
            type: 'error',
            fatal: false,
            message: 'Gemini Live AI handshake timed out. Please retry.',
          });
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.close(1011, 'Gemini Live setup timeout');
          }
        }
      }, 18000);

      const emitReady = () => {
        if (readySent || isClosed) return;
        readySent = true;
        clearTimeout(setupTimeout);
        setupComplete = true;
        sendJson({
          type: 'ready',
          model: LIVE_VOICE_MODEL,
          apiVersion: 'v1beta',
          voiceName: safeVoice,
          audioOutputMode,
          language: safeLang,
          resumed: Boolean(cleanHandle),
        });
        flushPendingInputs();
      };

      sessionPromise = liveAi.live
        .connect({
          model: LIVE_VOICE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: safeVoice },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            // Enable session resumption so mobile reconnects preserve full conversation context
            sessionResumption: cleanHandle ? { handle: cleanHandle } : {},
            systemInstruction: buildPlantMitraLiveInstruction(equipmentContext, audioOutputMode, safeLang),
          },
          callbacks: {
            onopen: () => {
              // Wait for server setupComplete before signaling 'ready' to avoid racing early frames
            },
            onmessage: (message: LiveServerMessage) => {
              if (isClosed || clientWs.readyState !== WebSocket.OPEN) return;

              if (message.setupComplete) {
                emitReady();
                return;
              }

              if (message.sessionResumptionUpdate) {
                const upd = message.sessionResumptionUpdate;
                sendJson({
                  type: 'session_resumption',
                  handle: upd.newHandle || null,
                  resumable: Boolean(upd.resumable),
                });
              }

              if (message.goAway) {
                sendJson({
                  type: 'go_away',
                  timeLeft: message.goAway.timeLeft || null,
                });
                return;
              }

              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendJson({
                  type: 'input_transcript',
                  text: content.inputTranscription.text,
                });
              }

              if (content?.outputTranscription?.text) {
                sendJson({
                  type: 'output_transcript',
                  text: content.outputTranscription.text,
                });
              }

              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendJson({
                    type: 'audio',
                    data: part.inlineData.data,
                  });
                }
              }

              if (content?.interrupted) {
                sendJson({ type: 'interrupted' });
              }

              if (content?.turnComplete) {
                sendJson({ type: 'turn_complete' });
              }
            },
            onerror: (err: any) => {
              clearTimeout(setupTimeout);
              const errMsg = err?.message || 'Gemini Live upstream error';
              console.error('[PlantMitra Live] Upstream Gemini Live error:', errMsg);
              const isFatal = /api key|permission|unauthenticated|not found|invalid_argument/i.test(errMsg);
              sendJson({
                type: 'error',
                fatal: isFatal,
                message: errMsg,
              });
            },
            onclose: (ev: any) => {
              clearTimeout(setupTimeout);
              const code = typeof ev?.code === 'number' ? ev.code : 1006;
              const reason = ev?.reason || 'Live session ended';
              if (!isClosed) {
                sendJson({
                  type: 'closed',
                  code,
                  reason,
                  recoverable: code !== 1000 && code !== 1008 && code !== 1007,
                });
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.close(code === 1000 ? 1000 : 1011, reason.slice(0, 120));
                }
              }
            },
          },
        })
        .then((liveSession) => {
          session = liveSession;
          if (isClosed) {
            try {
              liveSession.close();
            } catch (_) {}
            return liveSession;
          }
          flushPendingInputs();
          return liveSession;
        })
        .catch((err: any) => {
          clearTimeout(setupTimeout);
          const errMsg = err?.message || 'Failed to connect to Gemini Live';
          // If an old session resumption handle expired, automatically open a fresh session once
          if (cleanHandle && !isResumeFallback && !isClosed && /handle|resum|expired|not found|invalid/i.test(errMsg)) {
            console.warn('[PlantMitra Live] Resume handle rejected, starting fresh session:', errMsg);
            sendJson({ type: 'session_resumption_reset', reason: errMsg });
            sessionPromise = null;
            connectLiveSession(voiceName, audioOutputMode, equipmentContext, safeLang, undefined, true);
            return null as unknown as LiveSession;
          }
          console.error('[PlantMitra Live] Failed to open Gemini Live session:', errMsg);
          if (!isClosed) {
            sendJson({
              type: 'error',
              fatal: /api key|permission|unauthenticated/i.test(errMsg),
              message: errMsg,
            });
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close(1011, errMsg.slice(0, 120));
            }
          }
          throw err;
        });
    };

    // Fallback auto-connect only if client opens socket without sending an explicit setup payload.
    // Use 5000ms so slow mobile RTTs never beat the client's setup message (which carries resumeHandle).
    const autoConnectTimer = setTimeout(() => {
      if (!sessionPromise && !isClosed) {
        console.warn('[PlantMitra Live] No setup frame within 5s; opening default session.');
        connectLiveSession(initialVoice, initialOutputMode, undefined, initialLanguage);
      }
    }, 5000);

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());

        if (msg.type === 'ping') {
          missedPongs = 0;
          sendJson({ type: 'pong', ts: Date.now() });
          return;
        }

        if (msg.type === 'setup') {
          clearTimeout(autoConnectTimer);
          connectLiveSession(
            msg.voiceName || initialVoice,
            msg.audioOutputMode || initialOutputMode,
            msg.equipmentContext,
            msg.language || initialLanguage,
            msg.resumeHandle
          );
          return;
        }

        if (msg.type === 'audio' && typeof msg.data === 'string') {
          if (!sessionPromise) {
            connectLiveSession(initialVoice, initialOutputMode, undefined, initialLanguage);
          }
          if (session && setupComplete) {
            session.sendRealtimeInput({
              audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
            });
          } else if (pendingInputs.length < 60) {
            pendingInputs.push({ kind: 'audio', data: msg.data });
          }
          return;
        }

        if (msg.type === 'audio_stream_end') {
          if (session && setupComplete) {
            session.sendRealtimeInput({ audioStreamEnd: true });
          } else {
            pendingInputs.push({ kind: 'audioStreamEnd' });
          }
          return;
        }

        if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          if (!sessionPromise) {
            connectLiveSession(initialVoice, initialOutputMode, undefined, initialLanguage);
          }
          if (session && setupComplete) {
            session.sendRealtimeInput({ text: msg.text.trim() });
          } else {
            pendingInputs.push({ kind: 'text', text: msg.text.trim() });
          }
          return;
        }

        if (msg.type === 'end') {
          isClosed = true;
          clearInterval(heartbeatInterval);
          clearTimeout(autoConnectTimer);
          try {
            session?.close();
          } catch (_) {}
          session = null;
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.close(1000, 'Client ended session');
          }
        }
      } catch (parseErr) {
        console.warn('[PlantMitra Live] Ignored malformed client message:', parseErr);
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      clearInterval(heartbeatInterval);
      clearTimeout(autoConnectTimer);
      if (session) {
        try {
          session.close();
        } catch (_) {}
        session = null;
      } else if (sessionPromise) {
        sessionPromise
          .then((s) => {
            try {
              s.close();
            } catch (_) {}
          })
          .catch(() => {});
      }
    });
  });

  let listenRetries = 0;
  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE' && listenRetries < 15) {
      listenRetries += 1;
      console.warn(`[PlantMitra Server] Port ${PORT} busy, retrying (${listenRetries}/15)...`);
      setTimeout(() => {
        server.listen(PORT, '0.0.0.0');
      }, 300);
    } else {
      console.error('[PlantMitra Server] Server error:', err);
      process.exit(1);
    }
  });

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('[PlantMitra Server] Graceful shutdown initiated...');
    const forceExitTimer = setTimeout(() => process.exit(0), 500);
    forceExitTimer.unref();
    try {
      liveWss.close();
      server.closeAllConnections?.();
      server.close();
      if (viteServer) {
        await viteServer.close();
      }
    } catch (_) {}
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal server start error:', err);
});
