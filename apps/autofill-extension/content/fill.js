// Content script: generic CN/EN form-field detection + fill with preview.
// Receives { type: 'PINLU_FILL', items, mode: 'preview'|'commit' } via extension messaging.
// Preview mode only highlights candidate fields; commit mode writes values.

(function () {
  'use strict';

  const FIELD_DEFS = [
    { key: 'name', re: /姓名|名字|name|username|truename|realname/i, autocomplete: ['name'] },
    { key: 'phone', re: /手机|电话|tel|phone|mobile/i, autocomplete: ['tel', 'tel-national'] },
    { key: 'email', re: /邮箱|邮件|email|mail/i, autocomplete: ['email'] },
    { key: 'wechat', re: /微信|wechat/i, autocomplete: [] },
    { key: 'gender', re: /性别|gender|sex/i, autocomplete: ['sex'] },
    { key: 'location', re: /现居|居住|所在地|location|city/i, autocomplete: ['address-level2'] },
    { key: 'targetCity', re: /期望城市|意向城市|期望.*城市/i, autocomplete: [] },
    { key: 'expectedSalary', re: /期望薪资|期望.*薪|薪资|salary/i, autocomplete: [] },
    { key: 'school', re: /学校|院校|毕业院校|school|university|college/i, autocomplete: ['organization'] },
    { key: 'major', re: /专业|major/i, autocomplete: [] },
    { key: 'degree', re: /学历|学位|degree|education/i, autocomplete: [] },
    { key: 'eduStart', re: /入学| start.*edu|edu.*start/i, autocomplete: [] },
    { key: 'eduEnd', re: /毕业|end.*edu|edu.*end|graduat/i, autocomplete: [] },
    { key: 'skills', re: /技能|特长|skill/i, autocomplete: [] },
    { key: 'statement', re: /自我评价|个人陈述|简介|statement|summary|intro/i, autocomplete: [] },
  ];

  // Minimal per-site extra selectors (best-effort; PRs welcome).
  const SITE_ADAPTERS = [
    { host: /zhipin\.com$/, extra: ['.resume-input', '.form-input'] },
    { host: /zhaopin\.com$/, extra: ['.zhaopin-input', '.resume-form__input'] },
    { host: /lagou\.com$/, extra: ['.lagou-input'] },
    { host: /liepin\.com$/, extra: ['.liepin-input'] },
    { host: /51job\.com$/, extra: ['.fivestar-input'] },
  ];

  function siteExtraSelectors() {
    const h = location.hostname;
    const hit = SITE_ADAPTERS.find((a) => a.host.test(h));
    return hit ? hit.extra : [];
  }

  function haystack(el) {
    const bits = [
      el.name, el.id, el.placeholder, el.getAttribute('autocomplete') || '',
      el.getAttribute('aria-label') || '', el.className || '',
    ];
    const label = findLabel(el);
    if (label) bits.push(label);
    return bits.filter(Boolean).join(' ');
  }

  function labelText(el) {
    return ((el && (el.textContent || el.innerText)) || '').trim();
  }

  function findLabel(el) {
    if (el.id && window.CSS && window.CSS.escape) {
      try {
        const lab = document.querySelector('label[for="' + window.CSS.escape(el.id) + '"]');
        if (lab) return labelText(lab);
      } catch { /* fall through */ }
    }
    let p = el.parentElement;
    for (let i = 0; i < 3 && p; i++) {
      const lab = p.querySelector('label');
      if (lab) return labelText(lab);
      // previous sibling text (common in CN forms: <span>姓名</span><input>)
      const prev = el.previousElementSibling;
      if (prev && /^(span|div|label|em)$/i.test(prev.tagName)) return labelText(prev);
      p = p.parentElement;
    }
    return '';
  }

  function candidates() {
    const base = Array.from(
      document.querySelectorAll('input:not([type=hidden]):not([type=file]):not([disabled]), textarea:not([disabled]), select:not([disabled])'),
    ).filter((el) => el.offsetParent !== null || el.tagName === 'SELECT');
    const extra = siteExtraSelectors().flatMap((sel) => {
      try { return Array.from(document.querySelectorAll(sel)); } catch { return []; }
    });
    const seen = new Set();
    return base.concat(extra).filter((el) => {
      if (seen.has(el)) return false;
      seen.add(el);
      return true;
    });
  }

  function matchField(el) {
    const auto = (el.getAttribute('autocomplete') || '').toLowerCase();
    const hay = haystack(el);
    for (const def of FIELD_DEFS) {
      if (auto && def.autocomplete.includes(auto)) return def.key;
      if (def.re.test(hay)) return def.key;
    }
    return null;
  }

  function setValue(el, value, kind) {
    const tag = el.tagName;
    if (tag === 'SELECT') {
      const opts = Array.from(el.options);
      const hit =
        opts.find((o) => (o.text || '').trim() === value) ||
        opts.find((o) => value && (o.text || '').includes(value)) ||
        opts.find((o) => (o.value || '') === value);
      if (hit) {
        el.value = hit.value;
      } else {
        return false;
      }
    } else if (el.type === 'checkbox' || el.type === 'radio') {
      return false; // gender radios need site adapters; skip in MVP
    } else {
      // React/Vue controlled inputs need native setter + events
      const proto = tag === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, value);
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
    return true;
  }

  function highlight(el, ok) {
    const prev = el.style.boxShadow;
    el.style.boxShadow = ok ? '0 0 0 2px #16a34a' : '0 0 0 2px #f59e0b';
    el.dataset.pinluFilled = ok ? '1' : '0';
    setTimeout(() => { el.style.boxShadow = prev; }, 2500);
  }

  function run(items, mode) {
    const byKey = new Map(items.map((i) => [i.key, i]));
    const report = { filled: [], skipped: [], mode };
    const used = new Set();
    for (const el of candidates()) {
      const key = matchField(el);
      if (!key || used.has(key)) continue;
      const item = byKey.get(key);
      if (!item) continue;
      used.add(key);
      if (mode === 'preview') {
        highlight(el, true);
        report.filled.push({ key, label: item.label, preview: true });
      } else {
        const ok = setValue(el, item.value, item.kind);
        highlight(el, ok);
        (ok ? report.filled : report.skipped).push({ key, label: item.label });
      }
    }
    // items with no matching field on page
    for (const item of items) {
      if (!used.has(item.key)) report.skipped.push({ key: item.key, label: item.label, reason: 'no-field' });
    }
    return report;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || msg.type !== 'PINLU_FILL') return;
    try {
      const items = Array.isArray(msg.items) ? msg.items : [];
      const report = run(items, msg.mode === 'commit' ? 'commit' : 'preview');
      sendResponse({ ok: true, report });
    } catch (e) {
      sendResponse({ ok: false, error: String(e && e.message || e) });
    }
    return true;
  });
})();
