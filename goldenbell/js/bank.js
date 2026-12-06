/* ============================================================
   성경 골든벨 — 문제 은행 로더
   · data/questions.json : 주제(topic) · 성경책(book) · 단원(unit) 태그로 분류
   · goldenbell/_bank    : 관리자가 등록한 문항(클라우드 공용)
   · localStorage        : 같은 문항의 브라우저 사본(오프라인 대비)
   ============================================================ */
window.GB = window.GB || {};

(function (G) {
  'use strict';

  const S = { topics: [], questions: [], custom: [], loaded: false, error: '', meta: {}, lvOverride: {} };
  const LVKEY = 'gb.lvOverride.v1';
  const BIBLE = ['sg_ot', 'sg_nt'];

  async function load(force) {
    if (S.loaded && !force) return S;
    try {
      const res = await fetch('data/questions.json?v=20261206d', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      S.topics = data.subjects || data.topics || [];
      S.questions = (data.questions || []).map(normalize);
      S.meta = { version: data.version, source: data.source, note: data.note };
    } catch (e) {
      S.error = e.message || String(e);
      S.topics = [];
      S.questions = [];
    }
    loadLvOverride();
    try { S.custom = (await G.Sync.loadCustom()).map(normalize); } catch (e) { S.custom = []; }
    try {
      const local = JSON.parse(localStorage.getItem('gb.custom.v1') || '[]').map(normalize);
      const ids = new Set(S.custom.map(x => x.id));
      local.forEach(x => { if (!ids.has(x.id)) S.custom.push(x); });
    } catch (e) { }
    S.loaded = true;
    return S;
  }

  /* 예전 형식(s/u)도 받아 준다 */
  function normalize(q) {
    const topic = q.topic || q.s;
    const alt = Array.isArray(q.alt) ? q.alt.filter(i => Number.isInteger(i) && i >= 0 && i < 4) : [];
    const bible = BIBLE.indexOf(topic) >= 0;
    return Object.assign({
      lv: '중', tgt: 'c', e: '', r: '', src: ''
    }, q, {
      topic: topic,
      book: bible ? (q.book || q.u || null) : null,
      unit: bible ? null : (q.unit || q.u || null),
      alt: alt
    });
  }

  /* 기본 문항의 난이도를 관리자가 바꾼 값(기기 저장) — 내장 JSON은 건드리지 않는다 */
  function loadLvOverride() {
    try { S.lvOverride = JSON.parse(localStorage.getItem(LVKEY) || '{}') || {}; } catch (e) { S.lvOverride = {}; }
  }
  function saveLvOverride(next) {
    S.lvOverride = next || {};
    try { localStorage.setItem(LVKEY, JSON.stringify(S.lvOverride)); } catch (e) { }
  }
  const lvOf = q => (q.custom ? (q.lv || '중') : (S.lvOverride[q.id] || q.lv || '중'));

  const all = () => S.questions
    .map(q => (S.lvOverride[q.id] && S.lvOverride[q.id] !== q.lv) ? Object.assign({}, q, { lv: S.lvOverride[q.id] }) : q)
    .concat(S.custom.map(q => Object.assign({ custom: true, tgt: 'c' }, q)));

  const topicLabel = k => (S.topics.find(s => s.k === k) || {}).label || k;
  const topicShort = k => (S.topics.find(s => s.k === k) || {}).short || k;
  const isBible = k => BIBLE.indexOf(k) >= 0;

  /* 주제 안의 범위 단위 — 성경은 책, 그 밖은 단원 */
  function units(topic) {
    const map = new Map();
    all().filter(q => q.topic === topic).forEach(q => {
      const name = isBible(topic) ? q.book : q.unit;
      if (!name) return;
      map.set(name, (map.get(name) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, n]) => ({ name, n }));
  }

  function match(q, o) {
    if (o.topics && o.topics.length && o.topics.indexOf(q.topic) < 0) return false;
    if (o.books && o.books.length && isBible(q.topic) && o.books.indexOf(q.book) < 0) return false;
    if (o.units && o.units.length && !isBible(q.topic) && o.units.indexOf(q.unit) < 0) return false;
    if (o.level && o.level !== '전체' && q.lv !== o.level) return false;
    if (o.target && o.target !== 'c') {
      const t = q.tgt || 'c';
      if (t !== 'c' && t !== o.target) return false;
    }
    if (o.ids && o.ids.length) return o.ids.indexOf(q.id) >= 0;
    if (o.off) return false;
    return true;
  }

  const filter = o => all().filter(q => match(q, o || {}));

  function draw(o) {
    o = o || {};
    let pool;
    if (o.ids && o.ids.length) {
      const byId = new Map(all().map(q => [q.id, q]));
      pool = o.ids.map(id => byId.get(id)).filter(Boolean);
    } else {
      pool = G.shuffle(filter(o));
    }
    const count = o.count || pool.length;
    return pool.slice(0, count).map(G.shuffleOptions);
  }

  function countBy(topic) {
    const out = {};
    S.topics.forEach(t => { out[t.k] = all().filter(q => q.topic === t.k).length; });
    return out;
  }

  function saveLocal(items) {
    try { localStorage.setItem('gb.custom.v1', JSON.stringify(items)); } catch (e) { }
  }

  G.Bank = {
    load, all, filter, draw, units, countBy, saveLocal, saveLvOverride, lvOf,
    topicLabel, topicShort, isBible, normalize,
    BIBLE, state: S
  };
})(window.GB);
