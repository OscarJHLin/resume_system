// Popup: pick API base + profile, choose fields, send fill items to content script.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let currentProfile = null;

  function status(t) { $('status').textContent = t || ''; }

  function sendToWorker(message) {
    return new Promise((resolve) => chrome.runtime.sendMessage(message, resolve));
  }

  // mapping.js runs in page context, not here; duplicate the tiny transform via worker data.
  // Instead: popup builds items from profile with the same rules (kept in sync with mapping.js).
  function profileToItems(p) {
    const text = (v) => (v == null ? '' : String(v).trim());
    const edu = (Array.isArray(p.education) ? p.education : [])[0] || {};
    const skills = (Array.isArray(p.skills) ? p.skills : [])
      .map((s) => {
        const t = text(s && s.title), b = text(s && s.body);
        return t && b ? t + '：' + b : t || b;
      })
      .filter(Boolean).join('\n');
    return [
      { key: 'name', label: '姓名', value: text(p.name) },
      { key: 'phone', label: '手机号', value: text(p.phone) },
      { key: 'email', label: '邮箱', value: text(p.email) },
      { key: 'wechat', label: '微信号', value: text(p.wechat) },
      { key: 'gender', label: '性别', value: text(p.gender) },
      { key: 'location', label: '现居地', value: text(p.location) },
      { key: 'targetCity', label: '期望城市', value: text(p.targetCity) },
      { key: 'expectedSalary', label: '期望薪资', value: text(p.expectedSalary) },
      { key: 'school', label: '学校', value: text(edu.school) },
      { key: 'major', label: '专业', value: text(edu.major) },
      { key: 'degree', label: '学历', value: text(edu.degree) },
      { key: 'eduStart', label: '入学时间', value: text(edu.startDate) },
      { key: 'eduEnd', label: '毕业时间', value: text(edu.endDate) },
      { key: 'skills', label: '技能特长', value: skills },
      { key: 'statement', label: '自我评价', value: text(p.statement || p.summary) },
    ].filter((i) => i.value);
  }

  function renderFields(items) {
    const box = $('fields');
    box.innerHTML = '';
    for (const it of items) {
      const lab = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = true; cb.value = it.key;
      lab.appendChild(cb);
      lab.append(' ' + it.label + '：' + (it.value.length > 18 ? it.value.slice(0, 18) + '…' : it.value));
      box.appendChild(lab);
    }
  }

  function selectedItems() {
    const checked = new Set(
      Array.from(document.querySelectorAll('#fields input:checked')).map((el) => el.value),
    );
    return profileToItems(currentProfile).filter((i) => checked.has(i.key));
  }

  async function loadProfiles() {
    status('连接本机 API…');
    const base = $('apiBase').value.trim();
    const res = await sendToWorker({ type: 'PINLU_API', action: 'listProfiles', base });
    if (!res || !res.ok) { status('失败：' + ((res && res.error) || '未知')); return; }
    await chrome.storage.local.set({ apiBase: res.base });
    $('apiBase').value = res.base;
    const sel = $('profile');
    sel.innerHTML = '';
    for (const p of res.profiles) {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = (p.name || '未命名') + ' · ' + (p.phone || '') + ' ' + (p.email || '');
      sel.appendChild(o);
    }
    if (!res.profiles.length) { status('暂无档案，请先在拼履里创建基本信息卡。'); return; }
    await loadProfile(res.profiles[0].id, res.base);
  }

  async function loadProfile(id, base) {
    const res = await sendToWorker({ type: 'PINLU_API', action: 'getProfile', base, id });
    if (!res || !res.ok) { status('档案读取失败：' + ((res && res.error) || '未知')); return; }
    currentProfile = res.profile;
    renderFields(profileToItems(currentProfile));
    status('已载入：' + (currentProfile.name || id));
  }

  async function sendFill(mode) {
    if (!currentProfile) { status('请先加载档案。'); return; }
    const items = selectedItems();
    if (!items.length) { status('没有可填字段。'); return; }
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || tab.id == null) { status('找不到当前标签页。'); return; }
    status((mode === 'commit' ? '填充中…' : '预览中…'));
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'PINLU_FILL', items, mode })
      .catch((e) => ({ ok: false, error: String((e && e.message) || e) }));
    if (!res || !res.ok) {
      status('内容脚本无响应（该站点可能不在适配清单且未注入）：' + ((res && res.error) || ''));
      return;
    }
    const r = res.report;
    status(
      (mode === 'commit' ? '已填充 ' : '可填充 ') + r.filled.length + ' 项，' +
      '跳过 ' + r.skipped.length + ' 项' +
      (r.skipped.length ? '（' + r.skipped.map((s) => s.label).join('、') + '）' : ''),
    );
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const store = await chrome.storage.local.get(['apiBase']);
    if (store.apiBase) $('apiBase').value = store.apiBase;
    $('reload').addEventListener('click', loadProfiles);
    $('profile').addEventListener('change', async (e) => {
      const store2 = await chrome.storage.local.get(['apiBase']);
      loadProfile(e.target.value, store2.apiBase || '');
    });
    $('preview').addEventListener('click', () => sendFill('preview'));
    $('fill').addEventListener('click', () => sendFill('commit'));
    loadProfiles();
  });
})();
