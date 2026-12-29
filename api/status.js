const OWNER_PHRASE = 'Workwise Labs';

const defaults = {
  maintenance: false,
  version: '1',
  updatedAt: null,
  changelog: 'Initial public release of ZORVYNT on Vercel.',
  releaseName: 'v1.0',
  warnMessage: '',
  warnUntil: null,
  broadcast: '',
  broadcastId: '0',
  globalFlags: { voice: true, chips: true, rating: true, web: true, pro: true },
  globalWelcome: '',
  globalSys: '',
  globalModel: '',
  globalChips: ''
};

function cors() {
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };
}

async function readState(kv) {
  if (!kv) return { ...defaults };
  try {
    const raw = await kv.get('status', { type: 'json' });
    if (raw && typeof raw === 'object') return { ...defaults, ...raw };
  } catch {}
  return { ...defaults };
}

async function writeState(kv, next) {
  if (!kv) return;
  try { await kv.put('status', JSON.stringify(next)); } catch (e) { console.error('kv write failed', e); }
}

export const config = { runtime: 'edge' };

const memStatus = globalThis.__zorStatus || (globalThis.__zorStatus = { value: null });

export default async function handler(request) {
  const headers = cors();
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

  const kv = {
    async get(key, opts) {
      if (key === 'status' && memStatus.value) return memStatus.value;
      return null;
    },
    async put(key, val) {
      if (key === 'status') memStatus.value = typeof val === 'string' ? JSON.parse(val) : val;
    }
  };

  if (request.method === 'GET') {
    const state = await readState(kv);
    return Response.json({
      maintenance: !!state.maintenance,
      version: String(state.version || '1'),
      releaseName: state.releaseName || 'v1.0',
      changelog: state.changelog || '',
      warnMessage: state.warnMessage || '',
      warnUntil: state.warnUntil || null,
      broadcast: state.broadcast || '',
      broadcastId: state.broadcastId || '0',
      globalFlags: state.globalFlags || defaults.globalFlags,
      updatedAt: state.updatedAt
    }, { headers });
  }

  if (request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch {
      return Response.json({ error: 'bad json' }, { status: 400, headers });
    }
    if (body.owner !== OWNER_PHRASE) {
      return Response.json({ error: 'unauthorized' }, { status: 401, headers });
    }
    const state = await readState(kv);
    const next = { ...state };
    if (typeof body.maintenance === 'boolean') next.maintenance = body.maintenance;
    if (body.version != null) next.version = String(body.version);
    if (body.releaseName != null) next.releaseName = String(body.releaseName).slice(0, 40);
    if (body.changelog != null) next.changelog = String(body.changelog).slice(0, 2000);
    if (body.warnMessage != null) next.warnMessage = String(body.warnMessage).slice(0, 300);
    if (body.warnUntil != null) next.warnUntil = body.warnUntil;
    if (body.broadcast != null) {
      next.broadcast = String(body.broadcast).slice(0, 500);
      next.broadcastId = String(Date.now());
    }
    if (body.globalFlags && typeof body.globalFlags === 'object') {
      next.globalFlags = { ...next.globalFlags, ...body.globalFlags };
    }
    if (body.bumpVersion) {
      next.version = String(Number(next.version || 1) + 1);
    }
    next.updatedAt = new Date().toISOString();
    await writeState(kv, next);
    return Response.json({ ok: true, state: next }, { headers });
  }

  return Response.json({ error: 'method not allowed' }, { status: 405, headers });
}
