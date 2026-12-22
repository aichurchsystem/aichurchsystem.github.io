/* 강도사 고시 암기장 — 관리자(로그인·시험 연도·문항 관리·PDF 가져오기/내보내기·배포) */
(function (w) {
  'use strict';
  const GD = w.GD, UI = w.UI;
  const esc = UI.esc;
  const $ = s => document.querySelector(s);
  const A = { tab: 'exam', page: 0, filter: '', sub: 'all', year: 'all', sel: new Set() };

  /* 로그인 — 목사님이 정해 두신 관리자 계정. 비밀번호는 해시로만 비교한다(평문 미보관) */
  const ID = 'Church';
  const MASTER_KEY = 'Church0515';   /* 마스터키 — 아이디 무관, 대소문자 무시(2026-12-22) */
  const HASHES = [
    '9af15b336e6a9619928537df30b2e6a2376569fcf9d7e773eccede65606529a0',   /* 0000 — 초기 비밀번호(2026-12-22) */
    '75992a5ac67ff644d3063976c2effd10bdd93fcc109798e3d5c1acf2e530d01a',
    '11e57441a9a243f82420a4f78f1755de676de60246758ff89234dfa2253fc63c'
  ];
  async function sha256(text) {
    if (!(w.crypto && w.crypto.subtle)) throw new Error('이 브라우저에서는 보안 연결(https)에서만 관리자 로그인이 됩니다.');
    const buf = await w.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function isOn() { try { return sessionStorage.getItem('gangdosa.admin') === '1'; } catch (e) { return false; } }
  function setOn(v) { try { if (v) sessionStorage.setItem('gangdosa.admin', '1'); else sessionStorage.removeItem('gangdosa.admin'); } catch (e) {} }

  function loginModal(err) {
    UI.openModal(`<div class="sheet" style="max-width:400px">
      <div class="sh-h">
        <div><h3>관리자</h3><p>시험 연도와 문항을 관리합니다</p></div>
        <button class="x" data-act="close-modal"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 1l10 10M11 1 1 11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
      </div>
      <div class="sh-b">
        <div class="field"><label>아이디</label><input id="admId" autocomplete="username" value=""></div>
        <div class="field"><label>비밀번호</label><input id="admPw" type="password" autocomplete="current-password"></div>
        <div class="err" id="admErr">${err ? esc(err) : ''}</div>
      </div>
      <div class="sh-f"><button class="btn sec" data-act="close-modal">취소</button><button class="btn" id="admGo">들어가기</button></div>
    </div>`, {
      after: m => {
        const go = async () => {
          const id = m.querySelector('#admId').value.trim();
          const pw = m.querySelector('#admPw').value;
          let h = '';
          try { h = await sha256(pw); }
          catch (err) { m.querySelector('#admErr').textContent = err.message; return; }
          const master = String(pw || '').trim().toLowerCase() === MASTER_KEY.toLowerCase();
          if (master || (id === ID && HASHES.includes(h))) {
            setOn(true);
            UI.closeModal();
            UI.toast('관리자 모드로 들어왔습니다');
            if (location.hash !== '#/admin') location.hash = '#/admin'; else UI.render({ name: 'admin' });
          } else {
            m.querySelector('#admErr').textContent = '아이디 또는 비밀번호가 맞지 않습니다';
          }
        };
        m.querySelector('#admGo').addEventListener('click', go);
        m.querySelector('#admPw').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
        setTimeout(() => m.querySelector('#admId').focus(), 80);
      }
    });
  }

  function askLogin() { if (!isOn()) loginModal(); }
  function login() { loginModal(); }
  function logout() { setOn(false); UI.toast('관리자 모드에서 나왔습니다'); if (location.hash === '#/admin') location.hash = '#/home'; else UI.renderAll(); }

  /* ---------------- 화면 ---------------- */
  function render() {
    if (!isOn()) {
      return `<div class="page"><div class="ph"><div><h2>관리자</h2><div class="psub">시험 연도·문항·문제집 파일을 관리합니다</div></div></div>
        <div class="panel empty"><b>관리자로 들어가야 합니다</b>아이디와 비밀번호를 입력해 주세요.<br><br>
        <button class="btn" data-act="admin-login">관리자 로그인</button></div></div>`;
    }
    const tabs = [['exam', '시험 설정'], ['questions', '문항 관리'], ['pdf', 'PDF 가져오기'], ['out', 'PDF 내보내기'], ['data', '내보내기 · 배포']];
    return `<div class="page">
      <div class="ph">
        <div><h2>관리자</h2><div class="psub">${esc(GD.examTitle())} · ${GD.total().toLocaleString()}문제 · 저장 공간 ${GD.storageSize()}</div></div>
        <div class="act"><button class="btn sm sec" data-act="admin-logout">나가기</button></div>
      </div>
      <div class="adm-tabs">${tabs.map(([k, n]) => `<button class="${A.tab === k ? 'on' : ''}" data-adm-tab="${k}">${n}</button>`).join('')}</div>
      ${A.tab === 'exam' ? tabExam() : A.tab === 'questions' ? tabQuestions() : A.tab === 'pdf' ? tabPdf() : A.tab === 'out' ? tabOut() : tabData()}
    </div>`;
  }

  function tabExam() {
    const s = GD.settings;
    return `<div class="panel">
      <div class="adm-sec">
        <h4>시험 이름과 연도</h4>
        <p class="d">홈 화면과 상단 배지에 표시되는 연도입니다. 새해 기출을 더할 때 여기서 바꾸면 앱 전체에 바로 반영됩니다.</p>
        <div class="grid2">
          <div class="field"><label>시험 연도</label><input id="cfgYear" type="number" min="1990" max="2100" value="${s.examYear}"></div>
          <div class="field"><label>시험 이름</label><input id="cfgName" value="${esc(s.examName)}"></div>
          <div class="field"><label>기관 표기</label><input id="cfgOrg" value="${esc(s.org)}"></div>
          <div class="field"><label>하루 새 문제 수</label><input id="cfgNew" type="number" min="0" max="200" value="${s.newPerDay}">
            <div class="hint">새 문제를 하루에 몇 장까지 꺼낼지 정합니다.</div>
          </div>
        </div>
        <button class="btn" id="cfgSave">저장</button>
        <span style="font-size:11px;color:var(--ink-40);margin-left:8px">지금 화면 표시: <b>${esc(GD.examTitle())}</b></span>
      </div>
      <div class="adm-sec">
        <h4>문항 연도 일괄 지정</h4>
        <p class="d">기존 1,742문항에는 연도가 비어 있습니다. 과목별로 한 번에 연도를 넣을 수 있습니다. (개별 수정은 문항 관리에서)</p>
        <div class="pillrow" style="align-items:center">
          <select id="bulkSub" style="height:34px;border:1px solid var(--line);border-radius:9px;padding:0 8px">
            <option value="all">전체 과목</option>${GD.SUB_ORDER.map(k => `<option value="${k}">${GD.SUB[k].name}</option>`).join('')}
          </select>
          <input id="bulkYear" type="number" min="1990" max="2100" value="${s.examYear}" style="width:100px;height:34px;border:1px solid var(--line);border-radius:9px;padding:0 8px">
          <button class="btn sm sec" id="bulkGo">연도 지정</button>
          <button class="btn sm sec" id="bulkClear">연도 비우기</button>
        </div>
      </div>
    </div>`;
  }

  function yearOptions() {
    const ys = new Set();
    GD.qs.forEach(q => { if (q.y) ys.add(q.y); });
    return Array.from(ys).sort((a, b) => b - a);
  }

  function filtered() {
    const kw = A.filter.trim().toLowerCase();
    return GD.qs.filter(q => {
      if (A.sub !== 'all' && q.s !== A.sub) return false;
      if (A.year === 'none' && q.y) return false;
      if (A.year !== 'all' && A.year !== 'none' && String(q.y || '') !== String(A.year)) return false;
      if (!kw) return true;
      return (q.q + ' ' + (q.ans || '')).toLowerCase().includes(kw);
    });
  }

  function tabQuestions() {
    const list = filtered();
    const per = 40;
    const pages = Math.max(1, Math.ceil(list.length / per));
    if (A.page >= pages) A.page = 0;
    const slice = list.slice(A.page * per, A.page * per + per);
    return `<div class="panel">
      <div class="adm-sec" style="margin-bottom:10px">
        <h4>문항 관리 <span style="font-weight:400;color:var(--ink-40);font-size:11px">${list.length.toLocaleString()}문항</span></h4>
        <p class="d">연도를 고치거나 문제를 수정·삭제하고, 새 문항을 직접 넣을 수 있습니다.</p>
        <div class="filters">
          <input type="search" id="admQ" placeholder="문제·정답 검색" value="${esc(A.filter)}">
          <select id="admSub"><option value="all">전체 과목</option>${GD.SUB_ORDER.map(k => `<option value="${k}"${A.sub === k ? ' selected' : ''}>${GD.SUB[k].name}</option>`).join('')}</select>
          <select id="admYear">
            <option value="all"${A.year === 'all' ? ' selected' : ''}>전체 연도</option>
            <option value="none"${A.year === 'none' ? ' selected' : ''}>연도 없음</option>
            ${yearOptions().map(y => `<option value="${y}"${String(A.year) === String(y) ? ' selected' : ''}>${y}년</option>`).join('')}
          </select>
          <button class="btn sm" id="admAdd">새 문항</button>
        </div>
        <div class="pillrow" style="align-items:center;margin-bottom:8px">
          <input id="selYear" type="number" min="1990" max="2100" placeholder="연도" style="width:92px;height:32px;border:1px solid var(--line);border-radius:8px;padding:0 8px">
          <button class="btn sm sec" id="selApply">검색 결과 전체에 연도 지정</button>
          <span style="font-size:10.5px;color:var(--ink-40)">${list.length}문항</span>
        </div>
      </div>
      <div style="overflow:auto">
        <table class="tbl">
          <thead><tr><th style="width:28px"></th><th>문제</th><th style="width:74px">과목</th><th style="width:84px">연도</th><th style="width:96px"></th></tr></thead>
          <tbody>
            ${slice.map(q => `<tr>
              <td><input type="checkbox" class="ck" data-sel="${q.id}"${A.sel.has(q.id) ? ' checked' : ''}></td>
              <td class="qt" title="${esc(q.q)}">${esc(q.q)} <span style="color:var(--ink-25);font-size:10px">${esc(q.id)}</span></td>
              <td><span class="badge ${GD.SUB[q.s].badge}">${GD.SUB[q.s].name}</span></td>
              <td><input type="number" data-year="${q.id}" value="${q.y || ''}" placeholder="—"></td>
              <td style="white-space:nowrap;width:124px"><span style="display:flex;gap:4px;align-items:center;height:32px"><button class="btn sm sec" data-edit-q="${q.id}">수정</button>
                <button class="btn sm sec" data-del-q="${q.id}" style="color:#A2412C">삭제</button></span></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="pillrow" style="margin-top:10px;align-items:center;justify-content:space-between">
        <span style="font-size:11px;color:var(--ink-40)">${A.page + 1} / ${pages} 쪽</span>
        <span class="pillrow">
          <button class="btn sm sec" id="pgPrev" ${A.page === 0 ? 'disabled' : ''}>이전</button>
          <button class="btn sm sec" id="pgNext" ${A.page >= pages - 1 ? 'disabled' : ''}>다음</button>
        </span>
      </div>
    </div>`;
  }

  function tabPdf() {
    return `<div class="panel">
      <div class="adm-sec">
        <h4>PDF로 새 문항 옮기기</h4>
        <p class="d">기출문제 PDF를 올리면 브라우저에서 글자를 읽어 문제·보기(①②③④)·정답·해설로 자동으로 나눕니다. 미리보기에서 과목과 연도를 정한 뒤 등록하세요. 스캔 이미지 PDF는 글자를 읽지 못합니다.</p>
        <div class="drop" id="drop">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" style="color:#A0803F">${UI.ICON.upSm}</svg>
          <b>PDF 파일 올리기</b>
          <span>기출문제 · 예상문제 · 문제은행 PDF<br>글자가 들어 있는 PDF여야 합니다</span>
          <button class="btn sm" data-act="pick-file-pdf" style="margin-top:4px">PDF 고르기</button>
          <input type="file" id="pdfInput" accept=".pdf,application/pdf" class="hidden">
        </div>
        <div class="note" style="margin-top:12px">정답이 본문에 없고 맨 뒤 정답표(1. ③  2. ① …)로만 있는 PDF도 정답표를 읽어 채웁니다. 인식이 어긋난 문항은 미리보기에서 '고치기'로 바로 잡을 수 있습니다.</div>
      </div>
      <div class="adm-sec">
        <h4>다른 형식도 그대로</h4>
        <p class="d">Anki(.apkg)·엑셀(.xlsx/.csv)·JSON 문제집도 같은 미리보기로 더할 수 있습니다.</p>
        <button class="btn sm sec" data-act="pick-file">파일 고르기</button>
      </div>
    </div>`;
  }

  function tabOut() {
    return `<div class="panel">
      <div class="adm-sec">
        <h4>PDF로 내보내기 (인쇄 저장)</h4>
        <p class="d">과목·연도를 골라 시험지나 암기장을 만들고, 브라우저 인쇄 창에서 'PDF로 저장'을 고르면 됩니다.</p>
        <div class="grid2">
          <div class="field"><label>과목</label>
            <div class="pillrow" id="outSubs">
              ${GD.SUB_ORDER.map(k => `<label style="display:flex;align-items:center;gap:6px;font-size:12px;background:#fff;border:1px solid var(--line);border-radius:8px;padding:6px 9px"><input type="checkbox" class="ck" data-out-sub="${k}" checked>${GD.SUB[k].name}</label>`).join('')}
            </div>
          </div>
          <div class="field"><label>연도</label>
            <select id="outYear">
              <option value="all">전체 연도</option>
              ${yearOptions().map(y => `<option value="${y}">${y}년</option>`).join('')}
              <option value="none">연도 없음</option>
            </select>
          </div>
          <div class="field"><label>형태</label>
            <select id="outMode">
              <option value="answer">문제지 (정답은 뒤 페이지)</option>
              <option value="memorize">암기장 (문제 아래 정답·해설)</option>
              <option value="only">문제만</option>
            </select>
          </div>
          <div class="field"><label>분량</label>
            <select id="outLimit">
              <option value="0">전체</option>
              <option value="30">30문항</option>
              <option value="50" selected>50문항</option>
              <option value="100">100문항</option>
              <option value="200">200문항</option>
            </select>
            <div class="hint"><label style="display:flex;gap:6px;align-items:center;font-size:11px;color:var(--ink-55);letter-spacing:0;font-weight:600"><input type="checkbox" class="ck" id="outRandom"> 무작위로 뽑기</label></div>
          </div>
        </div>
        <div class="field"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" class="ck" id="outCompact" checked> 보기를 2단으로 접어 종이를 아끼기</label></div>
        <button class="btn" id="outGo">PDF로 내보내기</button>
      </div>
      <div class="adm-sec">
        <h4>문제집 파일로 내보내기</h4>
        <p class="d">다른 사람에게 앱을 나눠 줄 때는 questions.json 을 함께 배포하면 됩니다.</p>
        <div class="pillrow">
          <button class="btn sm sec" data-act="export-json">questions.json</button>
          <button class="btn sm sec" data-act="export-xlsx">전체 엑셀</button>
          <button class="btn sm sec" data-act="export-wrong-xlsx">오답 노트 엑셀</button>
        </div>
      </div>
    </div>`;
  }

  function tabData() {
    return `<div class="panel">
      <div class="adm-sec">
        <h4>저장 상태</h4>
        <p class="d">연도·추가 문항·수정한 문항은 이 브라우저(localStorage)에 저장됩니다. 다른 기기로 옮기려면 아래에서 내려받아 복원하세요.</p>
        <div class="statgrid" style="grid-template-columns:repeat(3,1fr)">
          <div class="stat"><div class="lb">전체 문항</div><div class="v">${GD.total().toLocaleString()}</div></div>
          <div class="stat"><div class="lb">직접 더한 문항</div><div class="v">${GD.custom.length}</div></div>
          <div class="stat"><div class="lb">수정한 문항</div><div class="v">${Object.keys(GD.edits).length}</div></div>
        </div>
      </div>
      <div class="adm-sec">
        <h4>복원 · 초기화</h4>
        <p class="d">학습 기록을 되살리거나, 추가한 문항을 지우고 처음 상태로 돌릴 수 있습니다.</p>
        <div class="pillrow">
          <button class="btn sm sec" data-act="backup">학습 기록 백업</button>
          <button class="btn sm sec" data-act="restore">학습 기록 복원</button>
          <button class="btn sm sec" data-act="reset-custom" style="color:#A2412C">추가·수정 문항 지우기</button>
          <button class="btn sm sec" data-act="reset-all" style="color:#A2412C">전체 초기화</button>
        </div>
      </div>
    </div>`;
  }

  /* ---------------- 문항 편집 시트 ---------------- */
  function editSheet(q) {
    const isNew = !q;
    const it = q || { id: '', s: 'bible', t: '', ty: 'mc', q: '', o: ['', '', '', ''], a: [], ans: '', ex: '', ref: '', y: GD.settings.examYear };
    UI.openModal(`<div class="sheet wide">
      <div class="sh-h"><div><h3>${isNew ? '새 문항' : '문항 수정'}</h3><p>${isNew ? '직접 한 문항을 더합니다' : esc(it.id) + ' · ' + esc(GD.SUB[it.s].name)}</p></div>
        <button class="x" data-act="close-modal"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 1l10 10M11 1 1 11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div>
      <div class="sh-b">
        <div class="grid2">
          <div class="field"><label>과목</label><select id="eS">${GD.SUB_ORDER.map(k => `<option value="${k}"${it.s === k ? ' selected' : ''}>${GD.SUB[k].name}</option>`).join('')}</select></div>
          <div class="field"><label>연도</label><input id="eY" type="number" min="1990" max="2100" value="${it.y || ''}" placeholder="예) 2026"></div>
        </div>
        <div class="field"><label>문제</label><textarea id="eQ" style="min-height:74px">${esc(it.q)}</textarea></div>
        <div class="grid2">
          ${[0, 1, 2, 3].map(i => `<div class="field"><label>보기 ${i + 1} <span style="color:#B4BBC7">(비우면 단답형)</span></label><input id="eO${i}" value="${esc((it.o && it.o[i]) || '')}"></div>`).join('')}
        </div>
        <div class="grid2">
          <div class="field"><label>정답</label><input id="eA" value="${esc(it.ans || '')}" placeholder="예) ③ 모든 생물을 먹으라"></div>
          <div class="field"><label>참조</label><input id="eR" value="${esc(it.ref || '')}" placeholder="예) 창세기 1:28"></div>
        </div>
        <div class="field"><label>해설</label><textarea id="eE" style="min-height:60px">${esc(it.ex || '')}</textarea></div>
        <div class="note">정답에 ③ 처럼 동그라미 숫자를 넣으면 4지선다 채점이 됩니다.</div>
      </div>
      <div class="sh-f"><button class="btn sec" data-act="close-modal">취소</button><button class="btn" id="eSave">저장</button></div>
    </div>`, {
      after: m => {
        m.querySelector('#eSave').addEventListener('click', () => {
          const o = [0, 1, 2, 3].map(i => m.querySelector('#eO' + i).value.trim()).filter(Boolean);
          const ans = m.querySelector('#eA').value.trim();
          const patch = {
            s: m.querySelector('#eS').value,
            y: parseInt(m.querySelector('#eY').value, 10) || null,
            q: m.querySelector('#eQ').value.trim(),
            o, ans, ex: m.querySelector('#eE').value.trim(),
            ref: m.querySelector('#eR').value.trim() || GD.Import.findRef(ans),
            ty: o.length >= 2 ? 'mc' : 'short', a: []
          };
          if (!patch.q) { UI.toast('문제를 입력해 주세요'); return; }
          if (!GD.SUB[patch.s]) patch.s = 'gen';
          patch.a = (ans.match(/[①②③④]/g) || []).map(x => GD.CIRCLED.indexOf(x)).filter(i => i < patch.o.length);
          if (isNew) GD.addQuestions([patch]);
          else GD.updateQuestion(it.id, patch);
          UI.closeModal();
          UI.toast(isNew ? '문항을 더했습니다' : '문항을 고쳤습니다');
          UI.renderAll();
        });
      }
    });
  }

  /* ---------------- 액션 ---------------- */
  function bind() {
    document.addEventListener('click', e => {
      const t = e.target.closest('[data-adm-tab],[data-edit-q],[data-del-q]');
      if (!t) return;
      if (t.dataset.admTab) { A.tab = t.dataset.admTab; UI.renderAll(); return; }
      if (t.dataset.editQ) { editSheet(GD.byId.get(t.dataset.editQ)); return; }
      if (t.dataset.delQ) {
        const id = t.dataset.delQ;
        if (confirm('이 문항을 삭제할까요? (카드 ' + id + ')')) {
          GD.deleteQuestion(id);
          A.sel.delete(id);
          UI.toast('삭제했습니다');
          UI.renderAll();
        }
        return;
      }
    }, true);

    document.addEventListener('input', e => {
      const t = e.target;
      if (t.id === 'admQ') {
        A.filter = t.value; A.page = 0;
        clearTimeout(A._t);
        A._t = setTimeout(() => {
          UI.renderAll();
          const i = document.querySelector('#admQ');
          if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (err) {} }
        }, 320);
      }
    });

    document.addEventListener('change', e => {
      const t = e.target;
      if (t.id === 'admQ') { A.filter = t.value; A.page = 0; }
      if (t.id === 'admSub') { A.sub = t.value; A.page = 0; UI.renderAll(); }
      if (t.id === 'admYear') { A.year = t.value; A.page = 0; UI.renderAll(); }
      if (t.dataset && t.dataset.year) {
        const v = parseInt(t.value, 10) || null;
        GD.updateQuestion(t.dataset.year, { y: v });
        UI.toast('연도를 저장했습니다');
      }
      if (t.dataset && t.dataset.sel) {
        if (t.checked) A.sel.add(t.dataset.sel); else A.sel.delete(t.dataset.sel);
      }
      if (t.id === 'pdfInput') {
        const f = t.files && t.files[0];
        t.value = '';
        if (f) GD.Import.handleFile(f);
      }
    });

    document.addEventListener('click', e => {
      const t = e.target;
      if (!t.id) return;
      switch (t.id) {
        case 'cfgSave': {
          GD.setSettings({
            examYear: parseInt($('#cfgYear').value, 10) || null,
            examName: $('#cfgName').value.trim() || '강도사 고시',
            org: $('#cfgOrg').value.trim(),
            newPerDay: Math.max(0, parseInt($('#cfgNew').value, 10) || 0)
          });
          document.title = GD.examTitle() + ' · 강도사 고시 암기장';
          UI.toast('저장했습니다 · ' + GD.examTitle());
          UI.renderAll();
          break;
        }
        case 'bulkGo': case 'bulkClear': {
          const sub = $('#bulkSub').value;
          const y = t.id === 'bulkClear' ? null : (parseInt($('#bulkYear').value, 10) || null);
          if (t.id === 'bulkGo' && !y) { UI.toast('연도를 입력해 주세요'); break; }
          const ids = GD.qs.filter(q => sub === 'all' || q.s === sub).map(q => q.id);
          if (!confirm(ids.length.toLocaleString() + '문항의 연도를 ' + (y ? y + '년' : '비움') + '으로 바꿀까요?')) break;
          GD.setYearBulk(ids, y);
          UI.toast('연도를 바꿨습니다');
          UI.renderAll();
          break;
        }
        case 'admAdd': editSheet(null); break;
        case 'selApply': {
          const y = parseInt($('#selYear').value, 10) || null;
          const list = filtered();
          if (!list.length) { UI.toast('해당 문항이 없습니다'); break; }
          if (!y) { UI.toast('연도를 입력해 주세요'); break; }
          if (!confirm(list.length + '문항의 연도를 ' + y + '년으로 바꿀까요?')) break;
          GD.setYearBulk(list.map(q => q.id), y);
          UI.toast('연도를 바꿨습니다');
          UI.renderAll();
          break;
        }
        case 'pgPrev': A.page = Math.max(0, A.page - 1); UI.renderAll(); break;
        case 'pgNext': A.page = A.page + 1; UI.renderAll(); break;
        case 'outGo': {
          const subs = Array.from(document.querySelectorAll('[data-out-sub]:checked')).map(x => x.dataset.outSub);
          if (!subs.length) { UI.toast('과목을 하나 이상 골라 주세요'); break; }
          const year = $('#outYear').value;
          let list = GD.qs.filter(q => subs.includes(q.s));
          if (year !== 'all') list = list.filter(q => (year === 'none' ? !q.y : String(q.y) === String(year)));
          if (!list.length) { UI.toast('해당 조건의 문항이 없습니다'); break; }
          if ($('#outRandom').checked) list = list.slice().sort(() => Math.random() - 0.5);
          const lim = parseInt($('#outLimit').value, 10) || 0;
          if (lim) list = list.slice(0, lim);
          const mode = $('#outMode').value;
          const html = GD.buildPrintHTML({
            list, subs, year: year === 'all' || year === 'none' ? '' : year,
            mode, compact: $('#outCompact').checked,
            label: subs.map(k => GD.SUB[k].name).join(' · ') + (year !== 'all' ? ' · ' + (year === 'none' ? '연도 없음' : year + '년') : '')
          });
          GD.printHTML(html);
          break;
        }
      }
    });
  }

  function action(act, el) {
    if (act === 'admin-login') login();
    if (act === 'admin-logout') logout();
    if (act === 'pick-file-pdf') { const i = $('#pdfInput'); if (i) i.click(); }
    if (act === 'reset-custom') {
      if (!confirm('직접 더하거나 수정한 문항을 모두 지우고 원래 1,742문항으로 돌릴까요? (학습 기록은 그대로)')) return;
      GD.custom = []; GD.edits = {};
      GD.saveJSON(GD.KEY.custom, []); GD.saveJSON(GD.KEY.edits, {});
      GD.rebuild(); UI.toast('원래 문항으로 돌렸습니다'); UI.renderAll();
    }
    if (act === 'reset-all') {
      if (!confirm('학습 기록·추가 문항을 모두 지우고 처음 상태로 돌릴까요? 되돌릴 수 없습니다.')) return;
      if (!confirm('한 번 더 확인합니다. 정말 전체 초기화할까요?')) return;
      GD.resetAll(); UI.toast('초기화했습니다'); location.hash = '#/home'; UI.renderAll();
    }
  }

  w.GD.admin = { isOn, login, askLogin, logout, render, action, bind, A };
  bind();
})(window);
