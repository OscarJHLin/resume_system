// MV3 service worker: talks to the local 拼履 API (host_permissions bypass page CORS).
// Messages: { type: 'PINLU_API', action: 'listProfiles'|'getProfile', base, id }

const DEFAULT_BASES = ['http://127.0.0.1:8787', 'http://127.0.0.1:8788'];

async function apiFetch(base, path) {
  const res = await fetch(base.replace(/\/$/, '') + path);
  if (!res.ok) throw new Error('API ' + res.status + ' ' + path);
  return res.json();
}

async function detectBase(saved) {
  if (saved) {
    try {
      await apiFetch(saved, '/health');
      return saved;
    } catch { /* fall through */ }
  }
  for (const b of DEFAULT_BASES) {
    try {
      await apiFetch(b, '/health');
      return b;
    } catch { /* try next */ }
  }
  throw new Error('拼履 API 不可达（请先 npm run app 或启动桌面对照服务）');
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'PINLU_API') return;
  (async () => {
    const store = await chrome.storage.local.get(['apiBase']);
    const base = await detectBase(msg.base || store.apiBase || '');
    await chrome.storage.local.set({ apiBase: base });
    if (msg.action === 'listProfiles') {
      const profiles = await apiFetch(base, '/api/profiles');
      return { ok: true, base, profiles };
    }
    if (msg.action === 'getProfile') {
      const profile = await apiFetch(base, '/api/profiles/' + encodeURIComponent(msg.id));
      return { ok: true, base, profile };
    }
    throw new Error('unknown action');
  })().then(sendResponse, (e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
  return true;
});
