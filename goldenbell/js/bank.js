/* ============================================================
   성경 골든벨 — 문제 은행 로더
   data/questions.json (성경·헌법·조직신학·교회사·일반상식)
   + 관리자 화면에서 등록한 문항(goldenbell/_bank)
   ============================================================ */
window.GB = window.GB || {};

(function (G) {
  'use strict';

  const S = { subjects: [], questions: [], custom: [], loaded: false, error: '' };

  async function load(force) {
    if (S.loaded && !force) return S;
    try {
      const res = await fetch('data/questions.json?v=20261206a', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      S.subjects = data.subjects || [];
      S.questions = (data.questions || []).map(q => Object.assign({ lv: '중', tgt: 'c' }, q));
      S.meta = { version: data.version, source: data.source, note: data.note };
    } catch (e) {
      S.error = e.message || String(e);
      S.subjects = [];
      S.questions = [];
    }
    try { S.custom = await G.Sync.loadCustom(); } catch (e) { S.custom = []; }
    // 이 브라우저에 남겨 둔 문항도 함께 (오프라인·클라우드 실패 대비)
    try {
      const local = JSON.parse(localStorage.getItem('gb.custom.v1') || '[]');
      const ids = new Set(S.custom.map(x => x.id));
      local.forEach(x => { if (!ids.has(x.id)) S.custom.push(x); });
    } catch (e) { }
    S.loaded = true;
    return S;
  }

  const all = () => S.questions.concat(S.custom.map(q => Object.assign({ custom: true, tgt: 'c', lv: '중' }, q)));

  const subjectLabel = k => (S.subjects.find(s => s.k === k) || {}).label || k;
  const subjectShort = k => (S.subjects.find(s => s.k === k) || {}).short || k;

  /* 과목별 단원 목록 — 단원 이름과 문항 수 */
  function units(subject) {
    const map = new Map();
    all().filter(q => q.s === subject).forEach(q => {
      map.set(q.u, (map.get(q.u) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, n]) => ({ name, n }));
  }

  function match(q, opt) {
    if (opt.subjects && opt.subjects.length && opt.subjects.indexOf(q.s) < 0) return false;
    if (opt.units && opt.units.length && opt.units.indexOf(q.u) < 0) return false;
    if (opt.level && opt.level !== '전체' && q.lv !== opt.level) return false;
    if (opt.target && opt.target !== 'c') {
      const t = q.tgt || 'c';
      if (t !== 'c' && t !== opt.target) return false;
    }
    if (opt.ids && opt.ids.length) return opt.ids.indexOf(q.id) >= 0;
    return true;
  }

  function filter(opt) { return all().filter(q => match(q, opt || {})); }

  /* 라운드에 올릴 문항 뽑기 (보기 순서 섞기 포함) */
  function draw(opt) {
    const o = opt || {};
    let pool;
    if (o.ids && o.ids.length) {
      const byId = new Map(all().map(q => [q.id, q]));
      pool = o.ids.map(id => byId.get(id)).filter(Boolean);
    } else {
      pool = filter(o);
      pool = G.shuffle(pool);
    }
    const count = o.count || pool.length;
    return pool.slice(0, count).map(G.shuffleOptions);
  }

  /* 설정 화면 요약용 */
  function countBy(subjects) {
    const out = {};
    S.subjects.forEach(s => { out[s.k] = all().filter(q => q.s === s.k).length; });
    if (subjects && subjects.length) out._picked = all().filter(q => subjects.indexOf(q.s) >= 0).length;
    return out;
  }

  function saveLocal(items) {
    try { localStorage.setItem('gb.custom.v1', JSON.stringify(items)); } catch (e) { }
  }
  G.Bank = { load, all, filter, draw, units, countBy, subjectLabel, subjectShort, saveLocal, state: S };
})(window.GB);
