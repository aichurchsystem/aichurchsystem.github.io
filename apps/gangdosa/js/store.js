/* 강도사 고시 암기장 — 데이터·저장·복습 간격 엔진
   기본 문항은 data/questions.json(1,742문항), 관리자/사용자가 더한 문항·수정·연도는 localStorage에 얹어 합친다. */
(function (w) {
  'use strict';

  const KEY = {
    settings: 'gangdosa.settings.v1',
    progress: 'gangdosa.progress.v1',
    history: 'gangdosa.history.v1',
    custom: 'gangdosa.custom.v1',
    edits: 'gangdosa.edits.v1',
    deleted: 'gangdosa.deleted.v1',
    deck: 'gangdosa.deck.v1'
  };
  const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;

  const SUBC = {
    bible: { name: '성경', short: '성', color: '#2C4C6B', bg: '#E9EFF5', bar: '#3F6489', cls: 'c-bible', badge: 'b-bible' },
    const: { name: '헌법', short: '헌', color: '#AB4530', bg: '#F7E6DF', bar: '#C1664D', cls: 'c-const', badge: 'b-const' },
    theo: { name: '조직신학', short: '조', color: '#9A7027', bg: '#F6EDDA', bar: '#BE9147', cls: 'c-theo', badge: 'b-theo' },
    hist: { name: '교회사', short: '교', color: '#54704C', bg: '#EBF0E4', bar: '#6D8A63', cls: 'c-hist', badge: 'b-hist' },
    gen: { name: '일반상식', short: '상', color: '#3F6A80', bg: '#E6EEF2', bar: '#567E93', cls: 'c-gen', badge: 'b-gen' }
  };
  const SUB_ORDER = ['bible', 'const', 'theo', 'hist', 'gen'];

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      if (w.GD && w.GD.toast) w.GD.toast('저장 공간이 가득 찼습니다. 내보내기로 백업한 뒤 정리해 주세요.');
      return false;
    }
  }
  function todayKey(d) {
    const t = d || new Date();
    const p = n => String(n).padStart(2, '0');
    return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate());
  }
  function dayStart(ts) {
    const d = new Date(ts || Date.now());
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function fmtDate(ts) {
    const d = new Date(ts);
    return (d.getMonth() + 1) + '. ' + d.getDate();
  }
  function fmtDue(ms) {
    if (ms < HOUR) return Math.max(1, Math.round(ms / MIN)) + '분';
    if (ms < DAY) return Math.round(ms / HOUR) + '시간';
    if (ms < 30 * DAY) return Math.round(ms / DAY) + '일';
    if (ms < 365 * DAY) return Math.round(ms / (30 * DAY)) + '개월';
    return Math.round(ms / (365 * DAY)) + '년';
  }
  const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];

  /* ---------------- state ---------------- */
  const GD = w.GD = {
    SUB: SUBC, SUB_ORDER, MIN, HOUR, DAY, KEY, CIRCLED,
    ready: false,
    base: [], custom: [], edits: {}, deleted: [], qs: [], byId: new Map(),
    settings: Object.assign({
      examYear: new Date().getFullYear() + 1,
      examName: '강도사 고시',
      org: '대한예수교장로회',
      newPerDay: 20
    }, loadJSON(KEY.settings, {})),
    progress: loadJSON(KEY.progress, {}),
    history: loadJSON(KEY.history, {}),
    deck: loadJSON(KEY.deck, null),
    loadJSON, saveJSON, todayKey, dayStart, fmtDate, fmtDue,

    async init() {
      const res = await fetch('data/questions.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('문항 데이터를 불러오지 못했습니다 (' + res.status + ')');
      const data = await res.json();
      this.base = data.questions || [];
      this.meta = data.meta || {};
      this.custom = loadJSON(KEY.custom, []);
      this.edits = loadJSON(KEY.edits, {});
      this.deleted = loadJSON(KEY.deleted, []);
      if (!this.deck) {
        this.deck = { name: this.meta.source || '강도사고시_전체.apkg', count: this.base.length, date: this.meta.updated || '' };
        saveJSON(KEY.deck, this.deck);
      }
      this.rebuild();
      this.ready = true;
      return this;
    },

    rebuild() {
      const del = new Set(this.deleted);
      const out = [];
      for (const q of this.base) {
        if (del.has(q.id)) continue;
        const e = this.edits[q.id];
        out.push(e ? Object.assign({}, q, e) : q);
      }
      for (const q of this.custom) {
        if (del.has(q.id)) continue;
        const e = this.edits[q.id];
        out.push(e ? Object.assign({}, q, e) : q);
      }
      this.qs = out;
      this.byId = new Map(out.map(q => [q.id, q]));
      this.registerSW();
    },

    registerSW() {
      if (this._sw || !('serviceWorker' in navigator)) return;
      const local = location.protocol === 'http:' || location.protocol === 'https:';
      if (!local) return;
      navigator.serviceWorker.register('sw.js').then(() => { this._sw = true; }).catch(() => {});
    },

    /* ---------------- 설정 ---------------- */
    setSettings(patch) {
      Object.assign(this.settings, patch);
      saveJSON(KEY.settings, this.settings);
    },
    examTitle() {
      return (this.settings.examYear ? this.settings.examYear + '년 ' : '') + this.settings.examName;
    },
    total() { return this.qs.length; },

    /* ---------------- 진도 ---------------- */
    rec(id) { return this.progress[id]; },
    isNew(id) { const r = this.progress[id]; return !r || !r.r; },
    dueList(subject, now) {
      const t = now || Date.now();
      const out = [];
      for (const q of this.qs) {
        if (subject && q.s !== subject) continue;
        const r = this.progress[q.id];
        if (r && r.r && r.d <= t) out.push({ q, r });
      }
      out.sort((a, b) => a.r.d - b.r.d);
      return out;
    },
    newList(subject) {
      const out = [];
      for (const q of this.qs) {
        if (subject && q.s !== subject) continue;
        if (this.isNew(q.id)) out.push(q);
      }
      return out;
    },
    newUsedToday() {
      const h = this.history[todayKey()];
      return h && h.nw ? h.nw : 0;
    },
    newQuota() {
      return Math.max(0, (this.settings.newPerDay || 20) - this.newUsedToday());
    },
    todayStats() {
      const h = this.history[todayKey()] || { n: 0, ok: 0, nw: 0 };
      const due = this.dueList().length;
      const newAvail = this.newList().length;
      const newLeft = Math.min(this.newQuota(), newAvail);
      return {
        done: h.n, ok: h.ok, newDone: h.nw || 0,
        dueNow: due, newAvail, newLeft,
        remaining: due + newLeft,
        total: h.n + due + newLeft
      };
    },
    subjectStats(subject) {
      let total = 0, seen = 0, due = 0, ok = 0, n = 0;
      const now = Date.now();
      for (const q of this.qs) {
        if (q.s !== subject) continue;
        total++;
        const r = this.progress[q.id];
        if (r && r.r) {
          seen++;
          if (r.d <= now) due++;
          ok += r.o || 0; n += r.n || 0;
        }
      }
      return { key: subject, total, seen, due, pct: total ? Math.round(seen / total * 100) : 0, acc: n ? Math.round(ok / n * 100) : null };
    },
    allSubjectStats() { return SUB_ORDER.map(k => this.subjectStats(k)); },
    streak() {
      let n = 0;
      const h = this.history;
      let d = new Date(); d.setHours(0, 0, 0, 0);
      if (!(h[todayKey(d)] && h[todayKey(d)].n)) d.setDate(d.getDate() - 1);
      while (true) {
        const k = todayKey(d);
        if (h[k] && h[k].n) { n++; d.setDate(d.getDate() - 1); } else break;
        if (n > 3000) break;
      }
      return n;
    },
    overall() {
      let seen = 0, ok = 0, n = 0;
      for (const id in this.progress) {
        const r = this.progress[id];
        if (r && r.r) { seen++; ok += r.o || 0; n += r.n || 0; }
      }
      return { seen, total: this.total(), pct: this.total() ? Math.round(seen / this.total() * 100) : 0, acc: n ? Math.round(ok / n * 100) : 0, reviews: n };
    },
    history14() {
      const out = [];
      const d = new Date(); d.setHours(0, 0, 0, 0);
      for (let i = 13; i >= 0; i--) {
        const t = new Date(d); t.setDate(d.getDate() - i);
        const k = todayKey(t);
        const h = this.history[k] || { n: 0, ok: 0 };
        out.push({ key: k, n: h.n || 0, ok: h.ok || 0, label: (t.getMonth() + 1) + '/' + t.getDate(), today: i === 0 });
      }
      return out;
    },

    /* ---------------- 오답 ---------------- */
    wrongIds() {
      const out = [];
      for (const id in this.progress) {
        const r = this.progress[id];
        if (r && r.w && this.byId.has(id)) out.push(id);
      }
      return out;
    },
    clearWrong(id) {
      const r = this.progress[id];
      if (r) { r.w = 0; saveJSON(KEY.progress, this.progress); }
    },

    /* ---------------- 채점·복습 간격 ---------------- */
    newInterval(rec, g) {
      const prev = rec && rec.i ? rec.i : 0;
      if (g === 1) return MIN;
      if (g === 2) return 10 * MIN;
      if (g === 3) return prev >= DAY ? Math.min(Math.round(prev * 2.4), 180 * DAY) : DAY;
      return prev >= 4 * DAY ? Math.min(Math.round(prev * 3.0), 365 * DAY) : 4 * DAY;
    },
    grade(id, g, correct) {
      const now = Date.now();
      const prev = this.progress[id] || { r: 0, i: 0, o: 0, n: 0, l: 0, w: 0 };
      const wasNew = !prev.r;
      const ivl = this.newInterval(prev, g);
      const rec = {
        d: now + ivl, i: ivl, r: (prev.r || 0) + 1,
        l: (prev.l || 0) + (g === 1 ? 1 : 0),
        o: (prev.o || 0) + (correct ? 1 : 0),
        n: (prev.n || 0) + 1,
        t: now,
        w: (g === 1 || correct === false) ? 1 : ((g === 3 || g === 4) ? 0 : (prev.w || 0))
      };
      this.progress[id] = rec;
      const h = this.history[todayKey()] || { n: 0, ok: 0, nw: 0 };
      h.n++; if (correct) h.ok++; if (wasNew) h.nw = (h.nw || 0) + 1;
      this.history[todayKey()] = h;
      saveJSON(KEY.progress, this.progress);
      saveJSON(KEY.history, this.history);
      return { ivl, due: rec.d, wasNew };
    },
    markWrong(id) {
      const r = this.progress[id];
      if (r) { r.w = 1; saveJSON(KEY.progress, this.progress); }
      else { this.progress[id] = { d: Date.now(), i: 0, r: 0, l: 0, o: 0, n: 0, t: 0, w: 1 }; saveJSON(KEY.progress, this.progress); }
    },

    /* ---------------- 문항 편집(관리자) ---------------- */
    addQuestions(list) {
      let n = 0;
      for (const q of list) {
        if (!q || !q.q) continue;
        if (!SUBC[q.s]) q.s = 'gen';
        q.id = q.id || this.freshId(q.s);
        q.custom = true;
        this.custom.push(q);
        n++;
      }
      saveJSON(KEY.custom, this.custom);
      this.rebuild();
      return n;
    },
    freshId(subject) {
      const pre = { bible: 'b', const: 'c', theo: 't', hist: 'h', gen: 'g' }[subject] || 'x';
      let i = 9000;
      while (this.byId.has(pre + i) || this.custom.some(q => q.id === pre + i)) i++;
      return pre + i;
    },
    updateQuestion(id, patch) {
      const base = this.base.find(q => q.id === id);
      if (base) {
        this.edits[id] = Object.assign({}, this.edits[id], patch);
        saveJSON(KEY.edits, this.edits);
      } else {
        const i = this.custom.findIndex(q => q.id === id);
        if (i >= 0) { this.custom[i] = Object.assign({}, this.custom[i], patch); saveJSON(KEY.custom, this.custom); }
      }
      this.rebuild();
    },
    deleteQuestion(id) {
      const inCustom = this.custom.some(q => q.id === id);
      if (inCustom) {
        this.custom = this.custom.filter(q => q.id !== id);
        saveJSON(KEY.custom, this.custom);
      } else if (!this.deleted.includes(id)) {
        this.deleted.push(id);
        saveJSON(KEY.deleted, this.deleted);
      }
      this.rebuild();
    },
    setYearBulk(ids, year) {
      for (const id of ids) {
        const q = this.byId.get(id);
        if (!q) continue;
        this.updateQuestion(id, { y: year || null });
      }
    },
    exportPayload() {
      return {
        meta: Object.assign({}, this.meta, {
          title: this.settings.examName, examYear: this.settings.examYear,
          count: this.qs.length, updated: todayKey()
        }),
        subjects: SUB_ORDER.map(k => ({ key: k, name: SUBC[k].name, short: SUBC[k].short, count: this.qs.filter(q => q.s === k).length })),
        questions: this.qs
      };
    },
    resetAll() {
      [KEY.progress, KEY.history, KEY.custom, KEY.edits, KEY.deleted].forEach(k => localStorage.removeItem(k));
      this.progress = {}; this.history = {}; this.custom = []; this.edits = {}; this.deleted = [];
      this.rebuild();
    },
    storageSize() {
      let n = 0;
      for (const k in KEY) { const v = localStorage.getItem(KEY[k]); if (v) n += v.length * 2; }
      if (n < 1024) return n + 'B';
      const kb = n / 1024;
      return (kb < 10 ? kb.toFixed(1) : Math.round(kb)) + 'KB';
    }
  };
})(window);
