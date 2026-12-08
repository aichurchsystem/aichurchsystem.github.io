/* 강도사 고시 암기장 — 파일 불러오기(PDF·apkg·xlsx·csv·json)와 내보내기(엑셀·JSON·PDF 인쇄) */
(function (w) {
  'use strict';
  const GD = w.GD, UI = w.UI;
  const $ = s => document.querySelector(s);
  const esc = UI.esc;

  const SUBN = () => GD.SUB_ORDER.map(k => ({ k, name: GD.SUB[k].name }));
  function subjFromText(t) {
    const s = String(t || '');
    const map = [['성경', 'bible'], ['헌법', 'const'], ['조직신학', 'theo'], ['교회사', 'hist'], ['일반상식', 'gen']];
    for (const [name, k] of map) if (s.includes(name)) return k;
    const pre = { '성경': 'bible', '헌법': 'const', '조직신학': 'theo', '교회사': 'hist', '일반상식': 'gen' };
    for (const n in pre) if (s.startsWith(n)) return pre[n];
    return '';
  }

  /* ---------- 참조 추출 (파이썬 정제기와 같은 규칙의 축약판) ---------- */
  const BOOKS = [['창세기', ['창세기', '창']], ['출애굽기', ['출애굽기', '출']], ['레위기', ['레위기', '레']], ['민수기', ['민수기', '민']],
  ['신명기', ['신명기', '신']], ['여호수아', ['여호수아', '수']], ['사사기', ['사사기', '삿']], ['룻기', ['룻기', '룻']], ['사무엘상', ['사무엘상', '삼상']],
  ['사무엘하', ['사무엘하', '삼하']], ['열왕기상', ['열왕기상', '왕상']], ['열왕기하', ['열왕기하', '왕하']], ['역대상', ['역대상', '대상']], ['역대하', ['역대하', '대하']],
  ['에스라', ['에스라', '스']], ['느헤미야', ['느헤미야', '느']], ['에스더', ['에스더', '에']], ['욥기', ['욥기', '욥']], ['시편', ['시편', '시']], ['잠언', ['잠언', '잠']],
  ['전도서', ['전도서', '전']], ['아가', ['아가', '아']], ['이사야', ['이사야', '사']], ['예레미야애가', ['예레미야애가', '애']], ['예레미야', ['예레미야', '렘']],
  ['에스겔', ['에스겔', '겔']], ['다니엘', ['다니엘', '단']], ['호세아', ['호세아', '호']], ['요엘', ['요엘', '욜']], ['아모스', ['아모스', '암']], ['오바댜', ['오바댜', '옵']],
  ['요나', ['요나', '욘']], ['미가', ['미가', '미']], ['나훔', ['나훔', '나']], ['하박국', ['하박국', '합']], ['스바냐', ['스바냐', '습']], ['학개', ['학개', '학']], ['스가랴', ['스가랴', '슥']],
  ['말라기', ['말라기', '말']], ['마태복음', ['마태복음', '마']], ['마가복음', ['마가복음', '막']], ['누가복음', ['누가복음', '눅']], ['요한복음', ['요한복음', '요']],
  ['사도행전', ['사도행전', '행']], ['로마서', ['로마서', '롬']], ['고린도전서', ['고린도전서', '고전']], ['고린도후서', ['고린도후서', '고후']], ['갈라디아서', ['갈라디아서', '갈']],
  ['에베소서', ['에베소서', '엡']], ['빌립보서', ['빌립보서', '빌']], ['골로새서', ['골로새서', '골']], ['데살로니가전서', ['데살로니가전서', '살전']], ['데살로니가후서', ['데살로니가후서', '살후']],
  ['디모데전서', ['디모데전서', '딤전']], ['디모데후서', ['디모데후서', '딤후']], ['디도서', ['디도서', '딛']], ['빌레몬서', ['빌레몬서', '몬']], ['히브리서', ['히브리서', '히']],
  ['야고보서', ['야고보서', '약']], ['베드로전서', ['베드로전서', '벧전']], ['베드로후서', ['베드로후서', '벧후']], ['요한1서', ['요한1서', '요일']], ['요한2서', ['요한2서', '요이']],
  ['요한3서', ['요한3서', '요삼']], ['유다서', ['유다서', '유']], ['요한계시록', ['요한계시록', '계']]];
  const ABBR = {};
  BOOKS.forEach(([full, alts]) => alts.forEach(a => { ABBR[a] = full; }));
  const KEYS = Object.keys(ABBR).sort((a, b) => b.length - a.length).map(a => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const REF_RE = new RegExp('(?<![가-힣A-Za-z])(' + KEYS.join('|') + ')\\s?(\\d{1,3})\\s?[:：]\\s?(\\d{1,3})(?:\\s?[-~–]\\s?(\\d{1,3}))?');
  function findRef(text) {
    const m = String(text || '').match(REF_RE);
    if (!m) return '';
    return ABBR[m[1]] + ' ' + m[2] + ':' + m[3] + (m[4] ? '-' + m[4] : '');
  }

  /* ================= 파일 읽기 ================= */
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('불러오지 못함: ' + src));
      document.head.appendChild(s);
    });
  }
  async function need(lib) {
    if (lib === 'xlsx') {
      if (!w.XLSX) await loadScript('vendor/xlsx.full.min.js');
      return w.XLSX;
    }
    if (lib === 'jszip') {
      if (!w.JSZip) await loadScript('vendor/jszip.min.js');
      return w.JSZip;
    }
    if (lib === 'sql') {
      if (!w.initSqlJs) await loadScript('vendor/sql-wasm.js');
      return w.initSqlJs({ locateFile: f => 'vendor/' + f });
    }
    if (lib === 'pdf') {
      const mod = await import('../vendor/pdf.min.mjs');
      mod.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.mjs';
      return mod;
    }
  }

  async function readFile(file) {
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.apkg') || name.endsWith('.colpkg')) return readApkg(file);
    if (name.endsWith('.pdf')) return readPdf(file);
    if (name.endsWith('.json')) return readJson(file);
    if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv')) return readSheet(file);
    throw new Error('지원하지 않는 파일입니다. PDF · .apkg · .xlsx · .csv · .json 파일을 올려 주세요.');
  }

  /* ---------- 엑셀 / CSV ---------- */
  async function readSheet(file) {
    const XLSX = await need('xlsx');
    const isCsv = /\.csv$/i.test(file.name || '');
    const wb = isCsv
      ? XLSX.read(await file.text(), { type: 'string', cellDates: false, codepage: 65001 })
      : XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
    const items = [];
    for (const sn of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, blankrows: false, defval: '' });
      if (!rows.length) continue;
      let start = 0, head = null;
      const first = rows[0].map(c => String(c).trim());
      if (first.some(c => /문제|질문|문항|보기|정답|해설/.test(c))) { head = first; start = 1; }
      const idx = k => head ? head.findIndex(h => new RegExp(k).test(h)) : -1;
      const cQ = head ? idx('문제|질문|문항|front') : 0;
      const cA = head ? idx('정답|답|answer|back') : 5;
      const cE = head ? idx('해설|풀이|설명') : 6;
      const cS = head ? idx('과목|분류') : 7;
      const cY = head ? idx('연도|년도|출제') : 8;
      const cR = head ? idx('참조|구절|근거') : -1;
      const optCols = [];
      if (head) head.forEach((h, i) => { if (/보기\s*[1-4]|선택지|option/i.test(h)) optCols.push(i); });
      if (!optCols.length) optCols.push(head ? 1 : 1, head ? 2 : 2, head ? 3 : 3, head ? 4 : 4);
      for (let r = start; r < rows.length; r++) {
        const row = rows[r].map(c => String(c == null ? '' : c).trim());
        const q = row[cQ >= 0 ? cQ : 0];
        if (!q) continue;
        const opts = optCols.map(i => row[i]).filter(v => v !== undefined && v !== '');
        const ansRaw = row[cA] || '';
        const item = {
          q, o: opts, ans: ansRaw, ex: row[cE] || '',
          s: subjFromText(row[cS] || '') || '', y: parseInt(row[cY] || '', 10) || null,
          ref: (cR >= 0 ? row[cR] : '') || findRef(ansRaw) || findRef(q)
        };
        finishItem(item);
        items.push(item);
      }
    }
    return { kind: 'sheet', name: file.name, items };
  }

  /* ---------- JSON ---------- */
  async function readJson(file) {
    const txt = await file.text();
    const data = JSON.parse(txt);
    const arr = Array.isArray(data) ? data : (data.questions || data.items || []);
    const items = arr.map(x => {
      const item = {
        q: x.q || x.question || x.front || x.문제 || '',
        o: x.o || x.options || x.보기 || [],
        ans: x.ans || x.answer || x.back || x.정답 || '',
        ex: x.ex || x.explain || x.해설 || '',
        s: x.s || subjFromText(x.subject || x.과목 || '') || '',
        y: x.y || x.year || x.연도 || null,
        ref: x.ref || x.reference || ''
      };
      if (typeof item.o === 'string') item.o = item.o.split(/\s*\|\s*|\n/).filter(Boolean);
      finishItem(item);
      return item;
    }).filter(x => x.q);
    return { kind: 'json', name: file.name, items };
  }

  /* ---------- apkg (Anki) ---------- */
  async function readApkg(file) {
    const [JSZip, SQL] = await Promise.all([need('jszip'), need('sql')]);
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    let dbName = null;
    if (zip.file('collection.anki21')) dbName = 'collection.anki21';
    else if (zip.file('collection.anki2')) dbName = 'collection.anki2';
    if (!dbName) throw new Error('Anki 백업에서 문제 데이터(collection.anki2)를 찾지 못했습니다.');
    const buf = await zip.file(dbName).async('uint8array');
    const db = new SQL.Database(buf);
    let notes = [];
    try {
      const st = db.prepare('SELECT flds FROM notes ORDER BY id');
      while (st.step()) notes.push(st.get()[0]);
      st.free();
    } catch (e) {
      throw new Error('이 Anki 파일은 최신 압축 형식이라 읽지 못했습니다. Anki에서 내보낼 때 "지원되는 Anki 버전" 대신 예전 형식으로 내보내 주세요.');
    }
    let tagsByNote = {};
    try {
      const st2 = db.prepare('SELECT flds, tags FROM notes ORDER BY id');
      let i = 0;
      while (st2.step()) { tagsByNote[i++] = st2.get()[1]; }
      st2.free();
    } catch (e) { /* 태그 없이 진행 */ }
    const items = [];
    notes.forEach((flds, i) => {
      const [front = '', back = ''] = flds.split('');
      const item = fromAnkiFields(front, back, tagsByNote[i] || '');
      if (item && item.q) items.push(item);
    });
    db.close();
    return { kind: 'apkg', name: file.name, items };
  }

  function fromAnkiFields(front, back, tags) {
    const clean = s => String(s).replace(/<br\s*\/?>/gi, '\n').replace(/<\/?b>/gi, '').replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/\r/g, '').split('\n').map(x => x.replace(/[ \t]+/g, ' ').trim()).filter((x, i, a) => x || (i && a[i - 1])).join('\n').trim();
    const F = clean(front), B = clean(back);
    const lines = F.split('\n');
    const q = []; const o = [];
    lines.forEach(l => {
      const m = l.match(/^([①②③④⑤⑥])\s*(.+)$/);
      if (m) o.push(m[2].trim()); else if (q.length === 0 || !o.length) q.push(l);
    });
    const item = {
      q: q.join('\n').trim(), o,
      ans: B, ex: '', s: '', y: null, ref: ''
    };
    const ansLines = B.split('\n');
    const first = ansLines[0] || '';
    const p = first.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
    if (p) { item.ans = p[1].trim(); item.ref = findRef(p[2]); item.ex = p[2].replace(REF_RE, '').replace(/^[\s.,·-]+|[\s.,·-]+$/g, ''); }
    else { item.ans = first; if (ansLines.length > 1) item.ex = ansLines.slice(1).join(' '); }
    if (!item.ref) item.ref = findRef(first) || findRef(F);
    const tag = String(tags).trim();
    item.s = subjFromText(tag) || '';
    finishItem(item);
    return item;
  }

  /* ---------- PDF ---------- */
  async function readPdf(file) {
    const pdfjs = await need('pdf');
    const buf = await file.arrayBuffer();
    const doc = await pdfjs.getDocument({ data: buf }).promise;
    const lines = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const items = tc.items.filter(i => i.str && i.str.length);
      // 같은 높이(y)의 조각을 한 줄로 묶는다
      const rows = [];
      items.forEach(i => {
        const x = i.transform[4], y = i.transform[5], h = Math.abs(i.transform[3]) || Math.abs(i.height) || 10;
        let row = rows.find(r => Math.abs(r.y - y) < Math.max(2.5, h * 0.45));
        if (!row) { row = { y, h, parts: [] }; rows.push(row); }
        row.parts.push({ x, s: i.str, w: i.width || 0, h });
      });
      rows.sort((a, b) => b.y - a.y);
      rows.forEach(r => {
        r.parts.sort((a, b) => a.x - b.x);
        let text = '';
        let prevEnd = null;
        r.parts.forEach(pt => {
          if (prevEnd != null) {
            const gap = pt.x - prevEnd;
            const size = pt.h || r.h || 10;
            if (gap > size * 0.38 && !/[\s]$/.test(text) && !/^[\s.,·:：]/.test(pt.s)) text += ' ';
          }
          text += pt.s;
          prevEnd = pt.x + (pt.w || (pt.s.length * (pt.h || 10) * 0.6));
        });
        const t = text.replace(/[ \t]+/g, ' ').trim();
        if (t) lines.push(t);
      });
      lines.push('\u0000PAGE');
    }
    const items = parsePdfLines(lines);
    return { kind: 'pdf', name: file.name, items, pages: doc.numPages };
  }

  function parsePdfLines(lines) {
    const usesCircled = lines.some(l => /[①②③④⑤]/.test(l));
    const items = [];
    let cur = null, field = 'q', lastNum = 0, afterAnswerKey = false;
    const answerKey = {};

    const flush = () => { if (cur && cur.q.trim()) items.push(cur); cur = null; };
    const newQ = (num, text) => {
      flush();
      cur = { num, q: text.trim(), o: [], ans: '', ex: '', s: '', y: null, ref: '' };
      field = 'q'; lastNum = num;
    };

    const reQ = /^(\d{1,3})\s*[.)．]\s*(.+)$/;
    const reOptC = /^([①②③④⑤⑥⑦])\s*(.+)$/;
    const reOptN = /^([1-9])\s*[)）．]\s*(.+)$/;
    const reOptK = /^([가나다라마])\s*[)）．]\s*(.+)$/;
    const reAns = /^\[?정\s?답\]?\s*[:：]?\s*(.*)$/;
    const reEx = /^\[?(해\s?설|풀이|설명)\]?\s*[:：]?\s*(.*)$/;

    lines.forEach(raw => {
      if (raw === '\u0000PAGE') { flush(); return; }
      const line = raw.replace(/\s+/g, ' ').trim();
      if (!line) return;

      // 정답표(1. ③ 2. ① …) — 문항이 아닌 줄
      const keyPairs = [...line.matchAll(/(\d{1,3})\s*[.)]?\s*([①②③④⑤])/g)];
      const onlyKey = /^[\d\s.,:：·\-①②③④⑤]+$/.test(line) && keyPairs.length >= 2;
      if (onlyKey) {
        keyPairs.forEach(m => { answerKey[Number(m[1])] = m[2]; });
        if (!cur) afterAnswerKey = true;
        return;
      }
      if (afterAnswerKey && keyPairs.length === 1 && /^\d{1,3}\s*[.)]?\s*[①②③④⑤]$/.test(line)) {
        answerKey[Number(keyPairs[0][1])] = keyPairs[0][2];
        return;
      }

      // 문제 번호로 시작하는 줄
      const mq = line.match(reQ);
      if (mq) {
        const n = Number(mq[1]);
        const isNextQ = !cur || n === lastNum + 1 || n === 1 || (cur.o.length === 0 && n > lastNum);
        if (isNextQ) { newQ(n, mq[2]); return; }
      }

      // 정답 / 해설 표시
      const ma = line.match(reAns);
      if (ma && cur && (ma[1] || field === 'q')) { cur.ans = (ma[1] || '').trim(); field = 'ans'; return; }
      const me = line.match(reEx);
      if (me && cur) { cur.ex = (me[2] || '').trim(); field = 'ex'; return; }
      // '정답' '해설' 머리글만 있는 줄
      if (/^\[?(정\s?답|해\s?설|풀이|설명)\]?$/.test(line)) { if (cur) field = 'ex'; return; }

      // 보기
      let mo = null;
      if (reOptC.test(line)) mo = line.match(reOptC);
      else if (reOptK.test(line)) mo = line.match(reOptK);
      else if (!usesCircled && reOptN.test(line)) {
        const mm = line.match(reOptN);
        // 1) … 이 문제 번호와 이어지면 문제로 본다
        if (!cur || Number(mm[1]) === lastNum + 1) { newQ(Number(mm[1]), mm[2]); return; }
        mo = mm;
      }
      if (mo && cur && cur.o.length < 6) {
        cur.o.push(mo[2].trim());
        field = 'o';
        return;
      }

      // 이어지는 줄
      if (!cur) {
        const sub = subjFromText(line);
        if (!sub && line.length > 6) newQ(0, line);
        return;
      }
      if (field === 'o' && cur.o.length) cur.o[cur.o.length - 1] += ' ' + line;
      else if (field === 'ans') cur.ans += ' ' + line;
      else if (field === 'ex') cur.ex += ' ' + line;
      else cur.q += ' ' + line;
    });
    flush();

    items.forEach(it => {
      if (!it.ans && it.num && answerKey[it.num]) it.ans = answerKey[it.num];
      finishItem(it);
    });
    return items.filter(x => x.q && x.q.replace(/\s/g, '').length > 4);
  }

  /* ---------- 공통 마무리 ---------- */
  function finishItem(item) {
    if (item.s && !GD.SUB[item.s]) item.s = '';
    item.o = (item.o || []).map(x => String(x).trim()).filter(Boolean);
    item.ans = String(item.ans || '').trim();
    item.ex = String(item.ex || '').trim();
    item.ty = item.o.length >= 2 ? 'mc' : 'short';
    item.a = [];
    if (item.ty === 'mc') {
      const marks = (item.ans.match(/[①②③④⑤⑥]/g) || []);
      item.a = marks.map(m => GD.CIRCLED.indexOf(m)).filter(i => i >= 0 && i < item.o.length);
      if (!item.a.length && item.ans) {
        const exact = item.o.findIndex(o => o === item.ans);
        if (exact >= 0) item.a = [exact];
        else {
          const part = item.o.findIndex(o => o.length > 3 && (item.ans.includes(o) || o.includes(item.ans)));
          if (part >= 0) item.a = [part];
        }
      }
      if (item.a.length) {
        const label = item.a.map(i => GD.CIRCLED[i]).join(' ');
        const onlyMarks = /^[\s①②③④⑤⑥,·]+$/.test(item.ans);
        if (onlyMarks) item.ans = label + ' ' + item.a.map(i => item.o[i]).join(' / ');
        else if (!item.ans.startsWith(GD.CIRCLED[item.a[0]])) item.ans = label + ' ' + item.ans;
      }
    }
    if (!item.ref) item.ref = findRef(item.ex) || findRef(item.ans) || findRef(item.q);
  }

  /* ================= 미리보기 · 등록 ================= */
  function handleFile(file) {
    UI.toast('파일을 읽는 중입니다…');
    readFile(file).then(parsed => {
      if (!parsed.items.length) { UI.toast('문항을 찾지 못했습니다. 파일 형식을 확인해 주세요.'); return; }
      showPreview(parsed);
    }).catch(err => {
      console.error(err);
      showError(file, err);
    });
  }

  function showError(file, err) {
    UI.openModal(`<div class="sheet">
      <div class="sh-h"><div><h3>파일을 읽지 못했습니다</h3><p>${esc(file.name)}</p></div>
        <button class="x" data-act="close-modal"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 1l10 10M11 1 1 11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div>
      <div class="sh-b"><div class="note">${esc(err.message || err)}</div>
      <div class="note" style="margin-top:10px">PDF는 글자가 들어 있는 파일이어야 합니다. 스캔한 이미지 PDF는 글자를 읽지 못합니다.</div></div>
      <div class="sh-f"><button class="btn sec" data-act="close-modal">닫기</button></div>
    </div>`);
  }

  function showPreview(parsed) {
    const items = parsed.items;
    const guess = items.find(x => x.s) ? items.find(x => x.s).s : '';
    const rows = items.map((it, i) => `
      <tr data-row="${i}">
        <td><input type="checkbox" class="ck" data-ck="${i}" checked></td>
        <td style="width:34px;color:var(--ink-40)">${i + 1}</td>
        <td class="qq">${esc(it.q.slice(0, 110))}${it.o.length ? `<div style="color:var(--ink-40);font-size:10.5px;margin-top:3px">${it.o.map((o, k) => GD.CIRCLED[k] + ' ' + esc(o)).join(' &nbsp; ')}</div>` : ''}</td>
        <td style="width:110px">${esc((it.ans || '').slice(0, 26))}</td>
        <td style="width:40px"><button class="btn sm sec" data-edit="${i}">고치기</button></td>
      </tr>
      <tr data-editor="${i}" class="hidden"><td colspan="5" style="background:#FBF8F1;padding:12px">
        <div class="field"><label>문제</label><textarea data-f="q" data-i="${i}" style="min-height:60px">${esc(it.q)}</textarea></div>
        ${it.o.length ? `<div class="grid2">${it.o.map((o, k) => `<div class="field"><label>보기 ${k + 1}</label><input data-f="o${k}" data-i="${i}" value="${esc(o)}"></div>`).join('')}</div>` : ''}
        <div class="grid2">
          <div class="field"><label>정답</label><input data-f="ans" data-i="${i}" value="${esc(it.ans)}"></div>
          <div class="field"><label>해설</label><input data-f="ex" data-i="${i}" value="${esc(it.ex)}"></div>
        </div>
      </td></tr>`).join('');

    UI.openModal(`<div class="sheet wide">
      <div class="sh-h">
        <div><h3>문항 미리보기</h3><p>${esc(parsed.name)} · ${items.length}문항을 인식했습니다. 과목과 연도를 정하고 등록하세요.</p></div>
        <button class="x" data-act="close-modal"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 1l10 10M11 1 1 11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
      </div>
      <div class="sh-b">
        <div class="grid2">
          <div class="field"><label>과목</label>
            <select id="pvSubject">
              <option value="">문항마다 다름 / 미지정</option>
              ${SUBN().map(s => `<option value="${s.k}"${guess === s.k ? ' selected' : ''}>${s.name}</option>`).join('')}
            </select>
            <div class="hint">고르면 아래 모든 문항에 적용됩니다.</div>
          </div>
          <div class="field"><label>연도</label>
            <input id="pvYear" type="number" min="1990" max="2100" placeholder="예) 2026" value="${GD.settings.examYear || ''}">
            <div class="hint">개별 문항 연도는 등록 뒤 관리자 → 문항 관리에서 고칠 수 있습니다.</div>
          </div>
        </div>
        <div style="max-height:44vh;overflow:auto;border:1px solid var(--line-soft);border-radius:12px">
          <table class="tbl preview-tbl"><thead><tr><th style="width:34px"><input type="checkbox" class="ck" id="ckAll" checked></th><th>#</th><th>문제 · 보기</th><th>정답</th><th></th></tr></thead>
          <tbody>${rows}</tbody></table>
        </div>
        <div class="note" style="margin-top:10px">정답 칸의 ①②③④ 표시로 채점합니다. 보기가 없는 문항은 단답형으로 등록됩니다.</div>
      </div>
      <div class="sh-f">
        <button class="btn sec" data-act="close-modal">취소</button>
        <button class="btn" id="pvAdd">문항 등록</button>
      </div>
    </div>`, {
      after: (m) => {
        m.addEventListener('change', e => {
          const t = e.target;
          if (t.id === 'ckAll') m.querySelectorAll('[data-ck]').forEach(c => { c.checked = t.checked; });
          if (t.dataset.f) {
            const i = Number(t.dataset.i), f = t.dataset.f;
            if (f.startsWith('o')) items[i].o[Number(f.slice(1))] = t.value;
            else items[i][f] = t.value;
          }
        });
        m.addEventListener('click', e => {
          const ed = e.target.closest('[data-edit]');
          if (ed) {
            const i = ed.dataset.edit;
            const row = m.querySelector(`[data-editor="${i}"]`);
            row.classList.toggle('hidden');
            return;
          }
        });
        m.querySelector('#pvAdd').addEventListener('click', () => {
          const sub = m.querySelector('#pvSubject').value;
          const yr = parseInt(m.querySelector('#pvYear').value, 10) || null;
          const picked = [];
          m.querySelectorAll('[data-ck]').forEach(c => { if (c.checked) picked.push(items[Number(c.dataset.ck)]); });
          if (!picked.length) { UI.toast('등록할 문항을 골라 주세요'); return; }
          const out = picked.map(it => {
            const q = {
              s: sub || it.s || 'gen', t: it.t || '', ty: it.o.length ? 'mc' : 'short',
              q: String(it.q).trim(), o: it.o.slice(), a: it.a || [], ans: String(it.ans || '').trim(),
              ex: String(it.ex || '').trim(), ref: it.ref || findRef(it.q) || '', y: yr
            };
            if (q.ty === 'mc' && !q.a.length && q.ans) {
              const marks = q.ans.match(/[①②③④]/g) || [];
              q.a = marks.map(x => GD.CIRCLED.indexOf(x)).filter(i => i < q.o.length);
            }
            return q;
          });
          const n = GD.addQuestions(out);
          UI.closeModal();
          UI.toast(n + '문항을 더했습니다');
          if (w.GD.renderAll) w.GD.renderAll();
        });
      }
    });
  }

  /* ================= 내보내기 ================= */
  function download(name, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  function aoa(list) {
    const head = ['문제', '보기1', '보기2', '보기3', '보기4', '정답', '해설', '과목', '연도', '참조', '유형'];
    const rows = list.map(q => [
      q.q, (q.o && q.o[0]) || '', (q.o && q.o[1]) || '', (q.o && q.o[2]) || '', (q.o && q.o[3]) || '',
      q.ans || '', q.ex || '', GD.SUB[q.s] ? GD.SUB[q.s].name : '', q.y || '', q.ref || '',
      q.ty === 'mc' ? '4지선다' : '단답형'
    ]);
    return [head].concat(rows);
  }

  const Export = {
    async xlsx(list, fname) {
      const XLSX = await need('xlsx');
      const data = aoa(list || GD.qs);
      const ws = XLSX.utils.aoa_to_sheet(data);
      ws['!cols'] = [{ wch: 60 }, { wch: 24 }, { wch: 24 }, { wch: 24 }, { wch: 24 }, { wch: 26 }, { wch: 34 }, { wch: 10 }, { wch: 8 }, { wch: 16 }, { wch: 10 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, '문제집');
      const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      download(fname || ('강도사암기장-' + GD.todayKey() + '.xlsx'), new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      UI.toast((list || GD.qs).length + '문항을 엑셀로 내려받았습니다');
    },
    wrongXlsx() {
      const list = GD.wrongIds().map(id => GD.byId.get(id)).filter(Boolean);
      if (!list.length) { UI.toast('오답 노트가 비어 있습니다'); return; }
      this.xlsx(list, '강도사암기장-오답노트-' + GD.todayKey() + '.xlsx');
    },
    json(payload) {
      const data = payload || GD.exportPayload();
      download('questions-' + GD.todayKey() + '.json', JSON.stringify(data, null, 1), 'application/json');
      UI.toast('questions.json 을 내려받았습니다');
    },
    async template() {
      const XLSX = await need('xlsx');
      const sample = ['창세기 1:28에서 하나님이 사람에게 복을 주시며 하신 명령이 아닌 것은?', '생육하고 번성하라', '땅을 정복하라', '모든 생물을 먹으라', '바다의 물고기와 하늘의 새를 다스리라', '③ 모든 생물을 먹으라', '육식 허락은 노아 이후', '성경', '2027', '창세기 1:28', '4지선다'];
      const ws = XLSX.utils.aoa_to_sheet(aoa([]).concat([sample]));
      ws['!cols'] = [{ wch: 60 }, { wch: 24 }, { wch: 24 }, { wch: 24 }, { wch: 24 }, { wch: 26 }, { wch: 34 }, { wch: 10 }, { wch: 8 }, { wch: 16 }, { wch: 10 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, '문제집');
      download('강도사암기장-문제집-양식.xlsx', new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    }
  };

  /* ---------- PDF 인쇄 ---------- */
  function buildPrintHTML(opt) {
    const list = opt.list;
    const bySub = {};
    list.forEach(q => { (bySub[q.s] = bySub[q.s] || []).push(q); });
    const title = GD.settings.examName || '강도사 고시';
    const yearTxt = opt.year ? opt.year + '년' : (GD.settings.examYear ? GD.settings.examYear + '년' : '');
    let n = 0;
    const qblock = q => {
      n++;
      const no = opt.numbered === false ? '' : `<span class="no">${n}.</span> `;
      const opts = q.ty === 'mc' && q.o && q.o.length
        ? `<div class="ops${opt.compact ? ' compact' : ''}">${q.o.map((o, i) => `<div class="op"><i>${GD.CIRCLED[i]}</i><span>${esc(o)}</span></div>`).join('')}</div>`
        : '';
      const ansInline = opt.mode === 'memorize'
        ? `<div class="ans"><b>정답</b> ${esc(q.ans || '')}${q.ex ? `<div class="ex">${esc(q.ex)}</div>` : ''}${q.ref ? `<div class="rf">${esc(q.ref)}</div>` : ''}</div>` : '';
      return `<div class="q">${no}${esc(q.q).replace(/\n/g, '<br>')}${opts}${ansInline}</div>`;
    };
    const body = Object.keys(bySub).map(k => `
      <h2>${GD.SUB[k].name} <small>${bySub[k].length}문항</small></h2>
      ${bySub[k].map(qblock).join('')}`).join('');

    let answerPage = '';
    if (opt.mode === 'answer') {
      let i = 0;
      answerPage = Object.keys(bySub).map(k => `
        <h2>${GD.SUB[k].name} 정답</h2>
        <div class="akey">${bySub[k].map(q => { i++; return `<div class="ak"><b>${i}.</b> ${esc(q.ans || '')}</div>`; }).join('')}</div>`).join('');
    }

    const fontBase = new URL('../../assets/fonts/', location.href).href;
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)} ${yearTxt} ${opt.mode === 'answer' ? '문제지' : '암기장'}</title>
    <style>
      @page{size:A4;margin:16mm 14mm 14mm}
      @font-face{font-family:"Pre";src:url("${fontBase}Pretendard.woff2") format("woff2");font-weight:45 930;font-display:swap}
      @font-face{font-family:"SerifKR";src:url("${fontBase}NotoSerifKR.woff2") format("woff2");font-weight:200 900;font-display:swap}
      *{box-sizing:border-box}
      body{font-family:"Pre","Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#14243D;margin:0;font-size:10.5pt;line-height:1.55;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      header{border-bottom:2px solid #14243D;padding-bottom:8px;margin-bottom:16px;display:flex;align-items:flex-end;justify-content:space-between}
      header .t{font-size:17pt;font-weight:700;letter-spacing:-.02em}
      header .s{font-size:9pt;color:#5C6A80;margin-top:3px}
      header .m{font-size:8.5pt;color:#8D97A8;text-align:right;line-height:1.6}
      h2{font-size:11.5pt;margin:16px 0 8px;padding-bottom:4px;border-bottom:1px solid #E8E1D4;letter-spacing:-.01em}
      h2 small{font-size:8.5pt;color:#8D97A8;font-weight:400;margin-left:4px}
      .q{margin:0 0 9px;break-inside:avoid;page-break-inside:avoid}
      .no{font-weight:700;color:#BE4A30}
      .ops{margin:4px 0 0 12px}
      .ops.compact{column-count:2;column-gap:14px}
      .op{display:flex;gap:6px;margin:1px 0;break-inside:avoid}
      .op i{font-style:normal;color:#8D97A8;flex:0 0 auto}
      .ans{margin:4px 0 0 12px;padding:5px 8px;background:#FBF6EA;border-left:2px solid #D9B978;font-size:9.5pt;color:#3A2F1B;break-inside:avoid}
      .ans b{color:#8A6428;font-size:8.5pt;letter-spacing:.06em;margin-right:4px}
      .ex{color:#6B6250;font-size:9pt;margin-top:2px}
      .rf{color:#8A6428;font-size:8.5pt;margin-top:2px}
      .akey{column-count:2;column-gap:18px;font-size:10pt}
      .ak{margin:0 0 3px;break-inside:avoid}
      .ak b{color:#14243D}
      footer{margin-top:18px;border-top:1px solid #E8E1D4;padding-top:6px;font-size:8pt;color:#A9B0BC;display:flex;justify-content:space-between}
      @media screen{body{padding:24px;max-width:820px;margin:0 auto;background:#fff}body::before{content:"";position:fixed;inset:0;background:#FAF7F2;z-index:-1}}
    </style></head><body>
      <header>
        <div><div class="t">${esc(title)} ${esc(yearTxt)} ${opt.mode === 'answer' ? '문제지' : '암기장'}</div>
          <div class="s">${opt.label || (opt.subs.length ? opt.subs.map(k => GD.SUB[k].name).join(' · ') : '전체 과목')}</div></div>
        <div class="m">${list.length}문항<br>${new Date().toLocaleDateString('ko-KR')}</div>
      </header>
      ${body}
      ${answerPage ? `<div style="break-before:page;page-break-before:always"></div>${answerPage}` : ''}
      <footer><span>강도사 고시 암기장</span><span>${esc(GD.settings.org || '')}</span></footer>
    </body></html>`;
  }

  function printHTML(html) {
    const win = w.open('', '_blank');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => { try { win.print(); } catch (e) {} }, 400);
      return true;
    }
    // 팝업이 막힌 경우 iframe
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(fr);
    fr.srcdoc = html;
    fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} };
    return true;
  }

  w.GD.Import = { handleFile, readFile, readPdf, showPreview, findRef, finishItem };
  w.GD.Export = Export;
  w.GD.download = download;
  w.GD.printHTML = printHTML;
  w.GD.buildPrintHTML = buildPrintHTML;
  w.GD.pdf = { parsePdfLines, fromAnkiFields };
})(window);
