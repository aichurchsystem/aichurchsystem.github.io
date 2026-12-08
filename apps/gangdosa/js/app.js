/* 강도사 고시 암기장 — 부팅·라우팅·입력 처리 */
(function (w) {
  'use strict';
  const GD = w.GD, UI = w.UI;
  const $ = s => document.querySelector(s);

  function route() {
    const h = (location.hash || '').replace(/^#\/?/, '');
    const parts = h.split('/').filter(Boolean);
    const name = parts[0] || 'home';
    return { name, arg: parts[1] || '' };
  }

  function go(hash) {
    if (location.hash === hash) { UI.render(route()); return; }
    location.hash = hash;
  }

  function renderAll() {
    if (!GD.ready) return;
    UI.render(route());
  }

  /* ---------------- 학습 흐름 ---------------- */
  function startSubject(key) {
    UI.startSession('subject', key);
    if (location.hash !== '#/study') location.hash = '#/study';
    else UI.render(route());
  }
  function startWrong() {
    const n = GD.wrongIds().length;
    if (!n) { UI.toast('오답 노트가 비어 있습니다.'); return; }
    UI.startSession('wrong');
    if (location.hash !== '#/study') location.hash = '#/study';
    else UI.render(route());
  }
  function startContinue() {
    UI.startSession('continue');
    if (location.hash !== '#/study') location.hash = '#/study';
    else UI.render(route());
  }
  function openSingle(id) {
    UI.closeModal();
    UI.startSession('single', null, id);
    if (location.hash !== '#/study') location.hash = '#/study';
    else UI.render(route());
  }

  function gradeCard(g) {
    const q = UI.curQ();
    if (!q) return;
    if (!UI.revealed) { UI.toast('먼저 정답을 확인해 주세요'); return; }
    const mc = q.ty === 'mc' && q.o && q.o.length;
    const correct = mc ? (Array.isArray(q.a) && q.a.length ? UI.S.correct === true : null) : g >= 3;
    const res = GD.grade(q.id, g, correct === null ? (g >= 3) : correct);
    if (UI.S.session) UI.S.session.log.push({ id: q.id, g, correct: correct === null ? (g >= 3) : correct });
    UI.toast(res.ivl < 60e3 ? '1분 뒤 다시 나옵니다' : GD.fmtDue(res.ivl) + ' 뒤 다시 나옵니다');
    UI.advance();
    UI.render(route());
    const fromSingle = UI.S.session.mode === 'single';
    if (fromSingle && UI.S.session.i >= UI.S.session.ids.length) {
      // 한 문제만 본 경우는 자연스럽게 돌아간다
      setTimeout(() => { UI.S.session = null; go('#/home'); }, 260);
    }
  }

  function pickOption(i) {
    const q = UI.curQ();
    if (!q || UI.revealed) return;
    UI.pick(i);
    const correct = Array.isArray(q.a) && q.a.includes(i);
    UI.answer(correct);
    UI.revealed = true;
    if (!correct) GD.markWrong(q.id);
    UI.S.scrollTo = w.scrollY;
    UI.render(route());
  }

  function reveal() {
    if (!UI.curQ()) return;
    UI.revealed = true;
    UI.S.scrollTo = w.scrollY;
    UI.render(route());
  }

  /* ---------------- 백업 ---------------- */
  function backup() {
    const payload = {
      app: 'gangdosa', at: new Date().toISOString(),
      settings: GD.settings, progress: GD.progress, history: GD.history,
      custom: GD.custom, edits: GD.edits, deleted: GD.deleted
    };
    GD.download('강도사암기장-학습기록-' + GD.todayKey() + '.json', JSON.stringify(payload), 'application/json');
    UI.toast('학습 기록을 내려받았습니다');
  }
  function restore() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json';
    inp.onchange = () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(r.result);
          if (d.app !== 'gangdosa') throw new Error('형식이 다릅니다');
          if (d.progress) GD.progress = d.progress;
          if (d.history) GD.history = d.history;
          if (d.custom) GD.custom = d.custom;
          if (d.edits) GD.edits = d.edits;
          if (d.deleted) GD.deleted = d.deleted;
          if (d.settings) GD.setSettings(d.settings);
          GD.saveJSON(GD.KEY.progress, GD.progress);
          GD.saveJSON(GD.KEY.history, GD.history);
          GD.saveJSON(GD.KEY.custom, GD.custom);
          GD.saveJSON(GD.KEY.edits, GD.edits);
          GD.saveJSON(GD.KEY.deleted, GD.deleted);
          GD.rebuild();
          UI.toast('학습 기록을 되살렸습니다');
          renderAll();
        } catch (e) { UI.toast('복원하지 못했습니다: ' + e.message); }
      };
      r.readAsText(f);
    };
    inp.click();
  }

  /* ---------------- 이벤트 ---------------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-go],[data-act],[data-subject],[data-pick],[data-grade],[data-clear],[data-single]');
    if (!t) return;

    if (t.dataset.go) { e.preventDefault(); go(t.dataset.go); return; }
    if (t.dataset.subject) { e.preventDefault(); startSubject(t.dataset.subject); return; }
    if (t.dataset.single) { e.preventDefault(); openSingle(t.dataset.single); return; }
    if (t.dataset.pick != null && t.dataset.pick !== '') { e.preventDefault(); pickOption(Number(t.dataset.pick)); return; }
    if (t.dataset.grade) { e.preventDefault(); gradeCard(Number(t.dataset.grade)); return; }
    if (t.dataset.clear) {
      e.preventDefault(); e.stopPropagation();
      GD.clearWrong(t.dataset.clear);
      UI.toast('오답 노트에서 뺐습니다');
      renderAll();
      return;
    }

    const act = t.dataset.act;
    if (!act) return;
    e.preventDefault();
    switch (act) {
      case 'brand-admin':
        if (GD.admin && GD.admin.isOn()) go('#/admin');
        else if (GD.admin) GD.admin.login();
        break;
      case 'admin-open': go('#/admin'); break;
      case 'search': UI.searchSheet(); break;
      case 'reveal': reveal(); break;
      case 'back': if (history.length > 1) history.back(); else go('#/home'); break;
      case 'close-modal': UI.closeModal(); break;
      case 'continue': case 'new-all': startContinue(); break;
      case 'wrong-study': startWrong(); break;
      case 'pick-file': { const i = $('#fileInput'); if (i) i.click(); break; }
      case 'export-xlsx': GD.Export.xlsx(); break;
      case 'export-wrong-xlsx': GD.Export.wrongXlsx(); break;
      case 'export-json': GD.Export.json(); break;
      case 'template': GD.Export.template(); break;
      case 'backup': backup(); break;
      case 'restore': restore(); break;
      default:
        if (GD.admin && GD.admin.action) GD.admin.action(act, t);
    }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-wrong-filter]')) {
      UI.S.wrongFilter = t.value;
      renderAll();
    }
    if (t.id === 'fileInput') {
      const f = t.files && t.files[0];
      t.value = '';
      if (f && GD.Import) GD.Import.handleFile(f);
    }
  });

  // 드래그 앤 드롭
  ['dragover', 'dragenter'].forEach(ev => document.addEventListener(ev, e => {
    const d = e.target.closest && e.target.closest('#drop');
    if (d) { e.preventDefault(); d.classList.add('hot'); }
  }));
  ['dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => {
    const d = e.target.closest && e.target.closest('#drop');
    if (d) { e.preventDefault(); d.classList.remove('hot'); }
  }));
  document.addEventListener('drop', e => {
    if (!e.target.closest('#drop')) return;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && GD.Import) GD.Import.handleFile(f);
  });

  // 키보드: 1~4 평가/보기, Space 정답 확인, Esc 뒤로
  document.addEventListener('keydown', e => {
    if (!$('#modal').hidden) {
      if (e.key === 'Escape') UI.closeModal();
      return;
    }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    const r = route();
    if (r.name !== 'study' && r.name !== 'home') return;
    const q = UI.curQ();
    if (!q) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!UI.revealed) reveal();
      return;
    }
    if (/^[1-4]$/.test(e.key)) {
      const n = Number(e.key);
      if (UI.revealed) { e.preventDefault(); gradeCard(n); }
      else if (q.ty === 'mc' && q.o && q.o.length >= n) { e.preventDefault(); pickOption(n - 1); }
    }
    if (e.key === 'Escape') go('#/home');
  });

  /* ---------------- 라우팅 ---------------- */
  function onRoute() {
    if (!GD.ready) return;
    const r = route();
    if (r.name === 'study' || r.name === 'home') {
      const sameSubject = r.arg && UI.S.session && UI.S.session.mode === 'subject' && UI.S.session.subject === r.arg;
      if (r.arg && !sameSubject) UI.startSession('subject', r.arg);
      else if (!UI.S.session || UI.S.session.i >= UI.S.session.ids.length) UI.startSession('continue');
    }
    if (r.name === 'admin' && GD.admin && !GD.admin.isOn()) GD.admin.askLogin();
    renderAll();
    w.scrollTo(0, 0);
  }

  w.addEventListener('hashchange', onRoute);
  w.addEventListener('resize', () => { renderAll(); });

  /* ---------------- 시작 ---------------- */
  GD.init().then(() => {
    if (!location.hash) location.hash = '#/home';
    onRoute();
    const n = GD.total();
    if (GD.meta && GD.meta.count && GD.meta.count !== n) {
      console.warn('문항 수 불일치', GD.meta.count, n);
    }
    document.title = GD.examTitle() + ' · 강도사 고시 암기장';
  }).catch(err => {
    $('#view').innerHTML = `<div class="page"><div class="panel empty"><b>앱을 열지 못했습니다</b>${UI.esc(err.message)}<br><br><button class="btn" onclick="location.reload()">다시 열기</button></div></div>`;
  });

  GD.go = go;
  GD.renderAll = renderAll;
  GD.startSubject = startSubject;
})(window);
