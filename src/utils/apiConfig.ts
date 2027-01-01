/**
 * Centralized API & WebSocket endpoint resolver for PlantMitra.
 * Supports:
 *  - Single-host full-stack mode (AI Studio / Cloud Run / local dev): relative `/api/*` and same-origin `ws(s)://<host>/api/live`
 *  - Split-host mode (Netlify static frontend + Render/Railway Node backend):
 *      VITE_API_BASE_URL=https://your-backend.onrender.com
 *      (optional) VITE_LIVE_WS_URL=wss://your-backend.onrender.com/api/live
 *
 * Never embeds or reads any Gemini API keys in the browser.
 */

export interface ResolvedLiveEndpoints {
  apiBase: string;
  wsBase: string;
  wsTargetLabel: string;
  isCrossOrigin: boolean;
  configError: string | null;
}

function isLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '[::1]';
}

function getEnv(key: string): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  return (env[key] || '').trim();
}

function deriveApiBaseFromWsUrl(rawWs: string): string {
  if (!rawWs) return '';
  try {
    const parsedWs = new URL(rawWs);
    const httpProto = parsedWs.protocol === 'wss:' || parsedWs.protocol === 'https:' ? 'https:' : 'http:';
    return `${httpProto}//${parsedWs.host}`;
  } catch {
    return '';
  }
}

export function getApiBaseUrl(): string {
  const configured = getEnv('VITE_API_BASE_URL').replace(/\/+$/, '');
  const rawWs = getEnv('VITE_LIVE_WS_URL').replace(/\/+$/, '');
  const candidate = configured || deriveApiBaseFromWsUrl(rawWs);
  if (!candidate) return '';

  if (typeof window !== 'undefined') {
    try {
      const parsed = new URL(candidate);
      // Prevent accidental localhost backend URLs from shipping in a production HTTPS site
      if (!isLocalHostname(window.location.hostname) && isLocalHostname(parsed.hostname)) {
        console.error('[PlantMitra] Ignoring localhost backend URL in production build.');
        return '';
      }
      // Enforce HTTPS when the frontend is served over HTTPS
      if (window.location.protocol === 'https:' && parsed.protocol === 'http:' && !isLocalHostname(parsed.hostname)) {
        parsed.protocol = 'https:';
      }
      return parsed.toString().replace(/\/+$/, '');
    } catch {
      console.error('[PlantMitra] Invalid VITE_API_BASE_URL / VITE_LIVE_WS_URL configured.');
      return '';
    }
  }

  return candidate;
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function resolveLiveEndpoints(): ResolvedLiveEndpoints {
  const rawApi = getEnv('VITE_API_BASE_URL').replace(/\/+$/, '');
  const rawWs = getEnv('VITE_LIVE_WS_URL').replace(/\/+$/, '');

  if (typeof window === 'undefined') {
    const ws = rawWs || '/api/live';
    return {
      apiBase: rawApi || deriveApiBaseFromWsUrl(rawWs),
      wsBase: ws,
      wsTargetLabel: ws,
      isCrossOrigin: Boolean(rawApi || rawWs),
      configError: null,
    };
  }

  const pageIsLocal = isLocalHostname(window.location.hostname);
  const pageIsHttps = window.location.protocol === 'https:';
  const defaultWsProto = pageIsHttps ? 'wss:' : 'ws:';

  let configError: string | null = null;
  let apiBase = '';
  let wsBase = '';

  if (rawApi) {
    try {
      const parsedApi = new URL(rawApi);
      if (!pageIsLocal && isLocalHostname(parsedApi.hostname)) {
        configError =
          'Invalid production configuration: VITE_API_BASE_URL points to localhost. Set it to your deployed HTTPS backend URL (Cloud Run / Render / Railway) in Netlify and redeploy.';
      } else {
        if (pageIsHttps && parsedApi.protocol === 'http:' && !isLocalHostname(parsedApi.hostname)) {
          parsedApi.protocol = 'https:';
        }
        apiBase = parsedApi.toString().replace(/\/+$/, '');
      }
    } catch {
      configError = 'Invalid VITE_API_BASE_URL format. Use https://your-backend.run.app (no trailing slash).';
    }
  }

  if (rawWs) {
    try {
      const parsedWs = new URL(rawWs);
      if (!pageIsLocal && isLocalHostname(parsedWs.hostname)) {
        configError =
          'Invalid production configuration: VITE_LIVE_WS_URL points to localhost. Set it to wss://your-backend.run.app/api/live in Netlify and redeploy.';
      } else {
        if (pageIsHttps && parsedWs.protocol === 'ws:' && !isLocalHostname(parsedWs.hostname)) {
          parsedWs.protocol = 'wss:';
        }
        wsBase = parsedWs.toString().replace(/\/+$/, '');
        // If only VITE_LIVE_WS_URL was set, derive the matching HTTPS apiBase so /api/live/auth hits the backend
        if (!apiBase && !configError) {
          const derivedProto = parsedWs.protocol === 'wss:' ? 'https:' : 'http:';
          apiBase = `${derivedProto}//${parsedWs.host}`;
        }
      }
    } catch {
      configError = 'Invalid VITE_LIVE_WS_URL format. Use wss://your-backend.run.app/api/live.';
    }
  } else if (apiBase) {
    const parsedApi = new URL(apiBase);
    const wsProto = parsedApi.protocol === 'https:' ? 'wss:' : 'ws:';
    wsBase = `${wsProto}//${parsedApi.host}/api/live`;
  } else {
    wsBase = `${defaultWsProto}//${window.location.host}/api/live`;
  }

  let isCrossOrigin = false;
  try {
    const wsParsed = new URL(wsBase);
    isCrossOrigin = wsParsed.host !== window.location.host;
  } catch {
    isCrossOrigin = false;
  }

  return {
    apiBase,
    wsBase,
    wsTargetLabel: wsBase,
    isCrossOrigin,
    configError,
  };
}
