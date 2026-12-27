/* ============================================================
   성경 1년 1독 · 성경 퀴즈 문제은행·채점 엔진
   ------------------------------------------------------------
   · 1,500점 만점 배점 (1독 기준) — 실제 배분은 app.js CHALLENGE_SCORE/SCORE_DEFAULT 상수
       교회 방: 읽기 600 · 묵상 200 · 퀴즈 200
       챌린지 방: 읽기 900 · 묵상 150 · 나눔 50 · 응원 195 · 퀴즈 205
     하루 배점 = 각 배점 / 읽기일 수(365 또는 260)
   · 2독·3독은 그날 점수에 독수만큼 곱한다(만점 2,000·3,000점)
   · 하루 퀴즈는 그날 본문(책·장)에 맞는 문제를 최대 10개 고른다.
     본문 안 문제가 모자라면 같은 책 → 같은 약속(구약·신약) 순서로 채우되,
     각 문제에 '본문' / '복습' 표시를 붙여 무엇을 푸는지 분명히 한다.
   · 문제은행 파일(관리자 업로드)은 이 기본 문제은행에 이어 붙여 함께 쓴다.
   ============================================================ */
(function () {
  'use strict';

  var P = {
    DAYS: 365,
    READ_MAX: 600,
    MED_MAX: 200,
    TALK_MAX: 0,                 // 나눔(이야기 첫 글) — 챌린지 방만 50, 교회 방은 0
    CHEER_MAX: 0,                // 응원(하루 첫 응원) — 챌린지 방만 50, 교회 방은 0
    QUIZ_MAX: 200,
    PER_DAY_READ: 600 / 365,     // 1.6438356…
    PER_DAY_MED: 200 / 365,      // 0.5479452…
    PER_DAY_TALK: 0,
    PER_DAY_CHEER: 0,            // 보낸 응원(하루 첫 1명) — 챌린지 방 0.25
    PER_DAY_CHEER_RECV: 0,       // 받은 응원(하루 첫 1명) — 챌린지 방 0.5
    PER_DAY_QUIZ: 200 / 365,     // 0.5479452…
    PER_QUESTION: 200 / 365 / 10 // 0.0547945… (하루 10문제 기준)
  };

  /* 66권 장 수 — 본문 범위 계산과 같은 책 복습 문제 거리 계산에 쓴다. */
  var CH = {
    '창세기': 50, '출애굽기': 40, '레위기': 27, '민수기': 36, '신명기': 34, '여호수아': 24, '사사기': 21,
    '룻기': 4, '사무엘상': 31, '사무엘하': 24, '열왕기상': 22, '열왕기하': 25, '역대상': 29, '역대하': 36,
    '에스라': 10, '느헤미야': 13, '에스더': 10, '욥기': 42, '시편': 150, '잠언': 31, '전도서': 12, '아가': 8,
    '이사야': 66, '예레미야': 52, '예레미야애가': 5, '에스겔': 48, '다니엘': 12, '호세아': 14, '요엘': 3,
    '아모스': 9, '오바댜': 1, '요나': 4, '미가': 7, '나훔': 3, '하박국': 3, '스바냐': 3, '학개': 2,
    '스가랴': 14, '말라기': 4, '마태복음': 28, '마가복음': 16, '누가복음': 24, '요한복음': 21, '사도행전': 28,
    '로마서': 16, '고린도전서': 16, '고린도후서': 13, '갈라디아서': 6, '에베소서': 6, '빌립보서': 4,
    '골로새서': 4, '데살로니가전서': 5, '데살로니가후서': 3, '디모데전서': 6, '디모데후서': 4, '디도서': 3,
    '빌레몬서': 1, '히브리서': 13, '야고보서': 5, '베드로전서': 5, '베드로후서': 3, '요한일서': 5, '요한이서': 1,
    '요한삼서': 1, '유다서': 1, '요한계시록': 22
  };
  var OT = ['창세기', '출애굽기', '레위기', '민수기', '신명기', '여호수아', '사사기', '룻기', '사무엘상', '사무엘하',
    '열왕기상', '열왕기하', '역대상', '역대하', '에스라', '느헤미야', '에스더', '욥기', '시편', '잠언', '전도서', '아가',
    '이사야', '예레미야', '예레미야애가', '에스겔', '다니엘', '호세아', '요엘', '아모스', '오바댜', '요나', '미가',
    '나훔', '하박국', '스바냐', '학개', '스가랴', '말라기'];
  /* 약어(문제은행 파일에서 흔히 쓰는 표기) → 정식 책 이름 */
  var ALIAS = {
    '창': '창세기', '출': '출애굽기', '레': '레위기', '민': '민수기', '신': '신명기', '수': '여호수아', '삿': '사사기',
    '룻': '룻기', '삼상': '사무엘상', '삼하': '사무엘하', '왕상': '열왕기상', '왕하': '열왕기하', '대상': '역대상',
    '대하': '역대하', '스': '에스라', '느': '느헤미야', '에': '에스더', '욥': '욥기', '시': '시편', '잠': '잠언',
    '전': '전도서', '아': '아가', '사': '이사야', '렘': '예레미야', '애': '예레미야애가', '겔': '에스겔', '단': '다니엘',
    '호': '호세아', '욜': '요엘', '암': '아모스', '옵': '오바댜', '욘': '요나', '미': '미가', '나': '나훔',
    '합': '하박국', '습': '스바냐', '학': '학개', '슥': '스가랴', '말': '말라기', '마': '마태복음', '막': '마가복음',
    '눅': '누가복음', '요': '요한복음', '행': '사도행전', '롬': '로마서', '고전': '고린도전서', '고후': '고린도후서',
    '갈': '갈라디아서', '엡': '에베소서', '빌': '빌립보서', '골': '골로새서', '살전': '데살로니가전서',
    '살후': '데살로니가후서', '딤전': '디모데전서', '딤후': '디모데후서', '딛': '디도서', '몬': '빌레몬서',
    '히': '히브리서', '약': '야고보서', '벧전': '베드로전서', '벧후': '베드로후서', '요일': '요한일서',
    '요이': '요한이서', '요삼': '요한삼서', '유': '유다서', '계': '요한계시록',
    'Genesis': '창세기', 'Exodus': '출애굽기', 'Matthew': '마태복음', 'Mark': '마가복음', 'Luke': '누가복음',
    'John': '요한복음', 'Acts': '사도행전', 'Romans': '로마서', 'Revelation': '요한계시록', 'Psalms': '시편',
    'Psalm': '시편', 'Proverbs': '잠언', 'Isaiah': '이사야', 'Jeremiah': '예레미야', 'Genesis ': '창세기'
  };

  function normBook(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return '';
    if (CH[s]) return s;
    if (ALIAS[s]) return ALIAS[s];
    // '창세기 6:14' 처럼 책 뒤에 장절이 붙은 값
    var m = s.match(/^(.+?)\s*(\d+)\s*[:：]\s*\d+/);
    if (m) return normBook(m[1]);
    // '고린도전서' 처럼 공백이 섞인 값
    var t = s.replace(/\s+/g, '');
    if (CH[t]) return t;
    if (ALIAS[t]) return ALIAS[t];
    for (var k in CH) { if (k.replace(/\s+/g, '') === t) return k; }
    return '';
  }
  function chapOf(ref, book) {
    var s = String(ref == null ? '' : ref);
    var m = s.match(/(\d+)\s*[:：]/);
    if (m) return +m[1];
    var m2 = s.match(/(\d+)\s*장/);
    if (m2) return +m2[1];
    if (book && s.indexOf(book) >= 0) {
      var rest = s.slice(s.indexOf(book) + book.length);
      var m3 = rest.match(/(\d+)/);
      if (m3) return +m3[1];
    }
    return 0;
  }

  var B = { bank: [], byBook: {}, custom: [], ready: false, err: '', ver: '' };

  function keyOf(q) { return q && q.i ? String(q.i) : ''; }
  function normQ(raw, src) {
    if (!raw || typeof raw !== 'object') return null;
    var b = normBook(raw.b || raw.book || raw['성경책'] || raw.bookName);
    var ref = raw.r || raw.ref || '';
    var c = Math.round(+raw.c || +raw.ch || +raw.chapter || 0) || chapOf(ref, b);
    if (!b && ref) b = normBook(ref);
    var q = String(raw.q || raw.question || raw['문제'] || '').trim();
    if (!b || !q) return null;
    var o = (raw.o || raw.options || raw['보기'] || []).map(function (x) { return String(x).trim(); }).filter(function (x) { return x; });
    if (o.length < 2) return null;
    var a = raw.a != null ? raw.a : (raw.answer != null ? raw.answer : raw['정답']);
    if (typeof a === 'string' && o.indexOf(a) >= 0) a = o.indexOf(a);
    a = Math.round(+a);
    if (!(a >= 0 && a < o.length)) a = 0;
    return {
      i: String(raw.i || raw.id || (src + '-' + q.slice(0, 12))),
      b: b, c: c > 0 ? c : 0, r: String(ref || (b + ' ' + (c || '') + '장')).trim(),
      q: q, o: o.slice(0, 6), a: a, e: String(raw.e || raw.explain || raw.explanation || raw['해설'] || '').trim(),
      s: raw.s || src || 'gen'
    };
  }
  function reindex() {
    /* 올린 문제은행 중 기본 문제와 같은 문제(책·장·문제문)는 한 번만 보여 준다 */
    var seen = {};
    B.bank.forEach(function (q) { seen[q.b + '|' + q.c + '|' + q.q.replace(/\s+/g, '')] = 1; });
    var custom = B.custom.filter(function (q) {
      var k = q.b + '|' + q.c + '|' + q.q.replace(/\s+/g, '');
      if (seen[k]) return false;
      seen[k] = 1; return true;
    });
    var all = B.bank.concat(custom);
    var by = {};
    all.forEach(function (q) {
      if (!by[q.b]) by[q.b] = [];
      by[q.b].push(q);
    });
    Object.keys(by).forEach(function (k) {
      by[k].sort(function (x, y) { return (x.c || 99) - (y.c || 99) || x.i.localeCompare(y.i); });
    });
    B.byBook = by;
    B.all = all;
  }
  function load(url) {
    url = url || 'assets/quiz/bank.json';
    if (!window.fetch) { B.err = 'fetch'; return Promise.resolve(B); }
    /* 서비스워커·캐시가 옛 파일을 물고 있어도 문제는 열리도록 한 번 더 새로 받는다. */
    function get(u) {
      return fetch(u, { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      });
    }
    return get(url).catch(function () {
      return get(url + (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now());
    }).then(function (arr) {
      var list = Array.isArray(arr) ? arr : (arr.questions || []);
      B.bank = list.map(function (r) { return normQ(r, r && r.s ? r.s : 'gen'); }).filter(Boolean);
      B.ver = (arr && arr.version) || '';
      B.ready = true; B.err = '';
      reindex();
      return B;
    }).catch(function () {
      B.err = 'load'; B.ready = true; reindex();
      return B;
    });
  }
  function setCustom(list) {
    B.custom = (Array.isArray(list) ? list : []).map(function (r) { return normQ(r, 'user'); }).filter(Boolean);
    reindex();
  }

  /* ---------------- 본문 범위 ---------------- */
  function bookOf(s) { var m = String(s || '').match(/^(.+?)\s+\d+장$/); return m ? normBook(m[1]) : ''; }
  function chapRangeOf(s) { var m = String(s || '').match(/(\d+)장$/); return m ? +m[1] : 0; }
  function ranges(plan) {
    /* BTL 배치처럼 한 날에 여러 책을 나눠 읽는 경우: plan.parts = [{b,c1,c2}, …] 를 그대로 쓴다. */
    if (plan && Array.isArray(plan.parts) && plan.parts.length) {
      return plan.parts.map(function (p) { return { b: p.b, c1: p.c1, c2: p.c2 }; });
    }
    var b1 = bookOf(plan.from) || normBook(plan.book), c1 = chapRangeOf(plan.from) || 1;
    var b2 = bookOf(plan.to) || b1, c2 = chapRangeOf(plan.to) || c1;
    if (!b1) return [];
    if (b1 === b2) return [{ b: b1, c1: Math.min(c1, c2), c2: Math.max(c1, c2) }];
    return [{ b: b1, c1: c1, c2: CH[b1] || c1 }, { b: b2, c1: 1, c2: Math.max(1, c2) }];
  }
  function inRange(q, rs) {
    for (var i = 0; i < rs.length; i++) {
      if (q.b === rs[i].b && q.c >= rs[i].c1 && q.c <= rs[i].c2) return true;
    }
    return false;
  }
  function distTo(q, rs) {
    var best = 999;
    rs.forEach(function (r) {
      if (q.b !== r.b) return;
      var d = q.c < r.c1 ? r.c1 - q.c : (q.c > r.c2 ? q.c - r.c2 : 0);
      if (d < best) best = d;
    });
    return best;
  }
  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h >>> 0;
  }
  function shuffled(list, seed) {
    return list.map(function (q, i) { return { q: q, k: hash(seed + '|' + (q.i || i)) }; })
      .sort(function (a, b) { return a.k - b.k; })
      .map(function (x) { return x.q; });
  }
  /* 그날 풀 문제 — 본문 → 같은 책 → 같은 약속 순 */
  function pick(plan, day, n) {
    n = n || 10;
    if (!B.all || !B.all.length) return [];
    var rs = ranges(plan);
    var inR = [], bookR = [], testR = [];
    var books = rs.map(function (r) { return r.b; });
    var ot = books.length && OT.indexOf(books[0]) >= 0;
    B.all.forEach(function (q) {
      if (rs.length && inRange(q, rs)) inR.push(q);
      else if (books.indexOf(q.b) >= 0) bookR.push(q);
      else if ((OT.indexOf(q.b) >= 0) === ot) testR.push(q);
    });
    var seed = 'd' + day + '|' + (plan.label || '');
    inR = shuffled(inR, seed);
    bookR = shuffled(bookR, seed).sort(function (x, y) { return distTo(x, rs) - distTo(y, rs); });
    testR = shuffled(testR, seed);
    var out = [];
    function add(list, tag) {
      for (var i = 0; i < list.length && out.length < n; i++) {
        var q = list[i];
        if (out.some(function (x) { return x.i === q.i; })) continue;
        out.push({ i: q.i, b: q.b, c: q.c, r: q.r, q: q.q, o: q.o, a: q.a, e: q.e, t: tag });
      }
    }
    add(inR, 'in');
    add(bookR, 'book');
    add(testR, 'test');
    return out;
  }
  /* 문항 수와 상관없이 그날 퀴즈 만점은 200/365 — 맞힌 비율로 나눈다. */
  /* 연습·시험 — 문제은행 전체(B.all)를 문항 그대로 두고 들어올 때마다 새로 섞어 낸다.
     n이 0 이면 전체. 문항·보기·정답·해설은 손대지 않고 순서만 바꾼다. */
  function randomPick(n) {
    var all = (B.all || []).slice();
    for (var i = all.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = all[i]; all[i] = all[j]; all[j] = t;
    }
    if (n > 0 && n < all.length) all = all.slice(0, n);
    return all.map(function (q) {
      return { i: q.i, b: q.b, c: q.c, r: q.r, q: q.q, o: q.o, a: q.a, e: q.e, s: q.s, t: 'bank' };
    });
  }
  function count() { return (B.all || []).length; }
  function quizScore(correct, total) {
    if (!total) return 0;
    return P.PER_DAY_QUIZ * Math.max(0, Math.min(1, correct / total));
  }
  function dayScore(o) {
    // o: { done:bool, med:bool, talk:bool, cheer:bool, cheerR:bool, quizC, quizT, rounds }
    var mult = Math.max(1, Math.round(+o.rounds || 1));
    var read = o.done ? P.PER_DAY_READ : 0;
    var med = o.med ? P.PER_DAY_MED : 0;
    var talk = o.talk ? P.PER_DAY_TALK : 0;
    /* 2026-12-28 목사님 지시 — 응원: 보낸 사람 0.25, 받은 사람 0.5. 하루 한 명에게 보낸 것·한 명에게 받은 것만, 독수와 상관없이 1배 고정 */
    var cheer = (o.cheer ? P.PER_DAY_CHEER : 0) + (o.cheerR ? P.PER_DAY_CHEER_RECV : 0);
    var quiz = quizScore(o.quizC || 0, o.quizT || 0);
    return { mult: mult, read: read * mult, med: med * mult, talk: talk * mult, cheer: cheer, quiz: quiz * mult, total: (read + med + talk + quiz) * mult + cheer };
  }
  function fmt(n, d) {
    d = d == null ? 1 : d;
    var v = Number(n || 0);
    return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d);
  }
  function fmtNum(n, d) {
    var s = fmt(n, d == null ? 1 : d).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return s.join('.');
  }
  function pct(v, max) { return Math.max(0, Math.min(100, (Number(v || 0) / max) * 100)); }

  window.BQ = {
    P: P, CH: CH, OT: OT,
    bank: B, normBook: normBook, normQ: normQ, load: load, setCustom: setCustom,
    ranges: ranges, pick: pick, randomPick: randomPick, count: count, quizScore: quizScore, dayScore: dayScore,
    fmt: fmt, fmtNum: fmtNum, pct: pct, hash: hash, chapOf: chapOf
  };
})();
