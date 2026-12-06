/* ============================================================
   성경 골든벨 — 공통 유틸
   ============================================================ */
window.GB = window.GB || {};

(function (G) {
  'use strict';
  G.$ = (s, r) => (r || document).querySelector(s);
  G.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  G.TKEY = ['c', 'y', 't', 'k'];
  G.TLABEL = { c: '전교인', y: '청년', t: '청소년', k: '어린이' };
  G.LVLABEL = { 상: '어려움', 중: '보통', 하: '쉬움' };

  G.pad = n => String(n).padStart(2, '0');
  G.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* 초성 힌트 */
  G.initial = text => {
    const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
    return String(text || '').replace(/[^가-힣]/g, '').split('').map(ch => {
      const code = ch.charCodeAt(0) - 44032;
      if (code < 0) return ch;
      return CHO[Math.floor(code / 588)];
    }).join(' ');
  };

  /* 정답 인덱스 — 문항에 alt(함께 인정할 보기)가 있으면 모두 정답 */
  G.corrects = q => {
    const list = [q && q.a];
    (q && Array.isArray(q.alt) ? q.alt : []).forEach(i => { if (list.indexOf(i) < 0) list.push(i); });
    return list.filter(i => i >= 0 && i < 4);
  };
  G.isCorrect = (q, k) => G.corrects(q).indexOf(k) >= 0 && k >= 0;
  G.answerLabel = q => G.corrects(q).map(i => `${'①②③④'[i] || (i + 1)} ${(q.o || [])[i] || ''}`).join(' · ');

  /* 방 코드 6자리 */
  G.newCode = () => String(Math.floor(100000 + Math.random() * 900000));

  /* 최근 방 (진행자 PC) */
  G.recent = {
    key: 'gb.recent.v1',
    list() { try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch (e) { return []; } },
    add(item) {
      const l = this.list().filter(r => r.code !== item.code);
      l.unshift(item);
      try { localStorage.setItem(this.key, JSON.stringify(l.slice(0, 8))); } catch (e) { }
    },
    remove(code) {
      try { localStorage.setItem(this.key, JSON.stringify(this.list().filter(r => r.code !== code))); } catch (e) { }
    }
  };

  /* 참가자 신원 (기기별) */
  G.me = {
    get(code) { try { return localStorage.getItem('gb.pid.' + code) || ''; } catch (e) { return ''; } },
    set(code, pid) { try { localStorage.setItem('gb.pid.' + code, pid); } catch (e) { } },
    clear(code) { try { localStorage.removeItem('gb.pid.' + code); } catch (e) { } }
  };

  /* QR — qrcode.js(로컬, Kazuhiko Arase)로 SVG를 그린다 */
  G.qr = (el, text, size) => {
    if (!el) return;
    el.innerHTML = '';
    el.classList.remove('qr-fallback');
    try {
      const q = qrcode(6, 'M');
      q.addData(text);
      q.make();
      el.innerHTML = q.createSvgTag(4, 2);
      const svg = el.querySelector('svg');
      if (svg) {
        svg.removeAttribute('width');
        svg.removeAttribute('height');
        svg.style.width = '100%';
        svg.style.height = '100%';
        svg.style.display = 'block';
      }
    } catch (e) {
      el.classList.add('qr-fallback');
    }
  };

  /* 토스트 */
  G.toast = (msg, kind) => {
    let t = document.getElementById('gbToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'gbToast';
      document.body.appendChild(t);
    }
    t.className = 'gb-toast on' + (kind ? ' ' + kind : '');
    t.textContent = msg;
    clearTimeout(t._h);
    t._h = setTimeout(() => { t.className = 'gb-toast'; }, 2600);
  };

  /* 엑셀(.xlsx) 저장 — 표를 진짜 엑셀 파일로 만든다(vendor/xlsx-export.js).
     시트마다 제목·머리글 서식·틀 고정·열 너비가 붙는다. */
  G.xlsx = (name, sheets) => {
    if (!window.XlsxExport) { G.toast('엑셀 저장 부품을 찾지 못했습니다. 새로고침해 주세요.', 'error'); return null; }
    return XlsxExport.save({ filename: name, sheets });
  };

  /* 엑셀에 넣을 날짜·시각 — 'YYYY-MM-DD HH:mm' (엑셀이 날짜로 알아본다) */
  G.stamp = ts => {
    const d = ts ? new Date(ts) : new Date();
    if (isNaN(d.getTime())) return '';
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  /* 참가자 주소 — 배포 주소/로컬 어디서 열든 같은 위치의 play.html */
  G.playURL = code => {
    const u = new URL('play.html', location.href);
    if (code) u.searchParams.set('c', code);
    return u.toString();
  };
  G.roomURL = code => {
    const u = new URL('host.html', location.href);
    if (code) u.searchParams.set('c', code);
    return u.toString();
  };

  /* 상태 표시 (연결됨/끊김) */
  G.setLive = (state, text) => {
    G.$$('[data-live]').forEach(el => {
      el.setAttribute('data-state', state);
      const t = el.querySelector('[data-live-text]');
      if (t) t.textContent = text;
    });
  };

  /* 질문 보기 섞기 — 정답 위치를 함께 옮긴다 */
  G.shuffleOptions = q => {
    const idx = q.o.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const alt = (Array.isArray(q.alt) ? q.alt : []).map(x => idx.indexOf(x)).filter(x => x >= 0 && x !== idx.indexOf(q.a));
    return {
      id: q.id, topic: q.topic, book: q.book || null, unit: q.unit || null,
      lv: q.lv || '중', q: q.q, o: idx.map(i => q.o[i]), a: idx.indexOf(q.a), alt,
      e: q.e || '', r: q.r || '', src: q.src || ''
    };
  };
  G.shuffle = arr => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
})(window.GB);
