// Pure mapping: Profile JSON (拼履 /api/profiles) -> fill items.
// No imports; loaded before fill.js via manifest content_scripts order.
// window.__pinluMapping = { profileToItems(profile) }

(function () {
  'use strict';

  function text(v) {
    return v == null ? '' : String(v).trim();
  }

  function firstEducation(profile) {
    const list = Array.isArray(profile.education) ? profile.education : [];
    return list[0] || {};
  }

  function skillsText(profile) {
    const list = Array.isArray(profile.skills) ? profile.skills : [];
    return list
      .map((s) => {
        const t = text(s && s.title);
        const b = text(s && s.body);
        if (t && b) return t + '：' + b;
        return t || b;
      })
      .filter(Boolean)
      .join('\n');
  }

  // Each item: { key, label, value, kind: 'text'|'select'|'date' }
  function profileToItems(profile) {
    const p = profile || {};
    const edu = firstEducation(p);
    const items = [
      { key: 'name', label: '姓名', value: text(p.name), kind: 'text' },
      { key: 'phone', label: '手机号', value: text(p.phone), kind: 'text' },
      { key: 'email', label: '邮箱', value: text(p.email), kind: 'text' },
      { key: 'wechat', label: '微信号', value: text(p.wechat), kind: 'text' },
      { key: 'gender', label: '性别', value: text(p.gender), kind: 'select' },
      { key: 'location', label: '现居地', value: text(p.location), kind: 'text' },
      { key: 'targetCity', label: '期望城市', value: text(p.targetCity), kind: 'text' },
      { key: 'expectedSalary', label: '期望薪资', value: text(p.expectedSalary), kind: 'text' },
      { key: 'school', label: '学校', value: text(edu.school), kind: 'text' },
      { key: 'major', label: '专业', value: text(edu.major), kind: 'text' },
      { key: 'degree', label: '学历', value: text(edu.degree), kind: 'select' },
      { key: 'eduStart', label: '入学时间', value: text(edu.startDate), kind: 'date' },
      { key: 'eduEnd', label: '毕业时间', value: text(edu.endDate), kind: 'date' },
      { key: 'skills', label: '技能特长', value: skillsText(p), kind: 'text' },
      { key: 'statement', label: '自我评价', value: text(p.statement || p.summary), kind: 'text' },
    ];
    return items.filter((it) => it.value);
  }

  window.__pinluMapping = { profileToItems };
})();
