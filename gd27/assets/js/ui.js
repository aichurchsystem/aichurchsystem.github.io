/* 화면 공통 UI — 아이콘, 왼쪽 메뉴, 알림, 모달, QR, CSV, 카메라 스캐너 */
(function (global) {
  'use strict';

  var ICONS = {
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.2 19.5c.6-3.1 3-4.8 5.8-4.8s5.2 1.7 5.8 4.8"/><path d="M16.2 5.4a3 3 0 0 1 0 5.6M17.4 14.9c2.1.5 3.4 2 3.8 4.4"/>',
    gift: '<rect x="3.2" y="9.4" width="17.6" height="11.4" rx="2"/><path d="M3.2 12.8h17.6M12 9.4v11.4"/><path d="M12 9.4S10.6 4 8 4a2.2 2.2 0 0 0 0 5.4zM12 9.4S13.4 4 16 4a2.2 2.2 0 0 1 0 5.4z"/>',
    key: '<circle cx="7.6" cy="7.6" r="3.6"/><path d="M10.2 10.2 20 20M16.4 15.4l-2 2M19 18l-2 2"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    layers: '<path d="M12 3 3 7.6l9 4.6 9-4.6z"/><path d="M3 12.4 12 17l9-4.6M3 16.8 12 21.4l9-4.6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.4-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4a2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.4l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 11a2 2 0 1 1 0 4z"/>',
    search: '<circle cx="11" cy="11" r="6.6"/><path d="m16 16 4.5 4.5"/>',
    qr: '<rect x="3.4" y="3.4" width="6" height="6" rx="1.2"/><rect x="14.6" y="3.4" width="6" height="6" rx="1.2"/><rect x="3.4" y="14.6" width="6" height="6" rx="1.2"/><path d="M14.6 14.6h2.8v2.8h-2.8zM18.6 18.6h2v2h-2zM14.6 20.6h2"/>',
    camera: '<path d="M4 8.6h3l1.6-2.4h6.8L17 8.6h3a1.6 1.6 0 0 1 1.6 1.6v7.2A1.6 1.6 0 0 1 20 19H4a1.6 1.6 0 0 1-1.6-1.6v-7.2A1.6 1.6 0 0 1 4 8.6z"/><circle cx="12" cy="13.6" r="3.2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    bed: '<path d="M3 18.5V7.5M3 12.5h18v6M21 18.5v-4.2a2.3 2.3 0 0 0-2.3-2.3H11V8.5a1.2 1.2 0 0 1 1.2-1.2h2.6"/><circle cx="7" cy="10.4" r="1.7"/>',
    clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/>',
    chev: '<path d="m6.5 9.5 5.5 5.5 5.5-5.5"/>',
    alert: '<path d="M12 3.6 2.8 20h18.4z"/><path d="M12 9.4v4.6M12 17.2v.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    dot: '<circle cx="12" cy="12" r="4"/>',
    cal: '<rect x="3.4" y="5" width="17.2" height="15.4" rx="2.4"/><path d="M3.4 10.2h17.2M8 3.4v3.2M16 3.4v3.2"/>',
    pin: '<path d="M12 21c4.2-4.4 6.4-7.6 6.4-10.4A6.4 6.4 0 0 0 5.6 10.6C5.6 13.4 7.8 16.6 12 21z"/><circle cx="12" cy="10.4" r="2.4"/>',
    link: '<path d="M10 13.8a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 1 0-5.7-5.7L11.4 6.7"/><path d="M14 10.2a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 1 0 5.7 5.7l1.2-1.2"/>',
    dl: '<path d="M12 3.6v11M7.4 10.4 12 15l4.6-4.6"/><path d="M4.4 17.4v1.6a1.6 1.6 0 0 0 1.6 1.6h12a1.6 1.6 0 0 0 1.6-1.6v-1.6"/>',
    ul: '<path d="M12 15V3.8M7.4 8.4 12 3.8l4.6 4.6"/><path d="M4.4 17.4v1.6a1.6 1.6 0 0 0 1.6 1.6h12a1.6 1.6 0 0 0 1.6-1.6v-1.6"/>',
    edit: '<path d="M16.6 3.9a2.1 2.1 0 0 1 3 3L8.4 18.1l-4 1 1-4z"/><path d="m14.6 5.9 3 3"/>',
    trash: '<path d="M4.4 7h15.2M9.4 7V4.6h5.2V7M6.6 7l.9 12.2a1.6 1.6 0 0 0 1.6 1.4h5.8a1.6 1.6 0 0 0 1.6-1.4L17.4 7"/>',
    lock: '<rect x="4.4" y="10.4" width="15.2" height="9.6" rx="2.2"/><path d="M8 10.4V7.6a4 4 0 0 1 8 0v2.8"/>',
    copy: '<rect x="8.6" y="8.6" width="11.4" height="11.4" rx="2"/><path d="M15.4 8.6V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.4a2 2 0 0 0 2 2h2.6"/>',
    file: '<path d="M13.4 3.6H7a2 2 0 0 0-2 2v12.8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.2z"/><path d="M13.4 3.6v5.6H19"/>',
    building: '<rect x="4.4" y="3.6" width="15.2" height="16.8" rx="1.6"/><path d="M8.6 7.6h2.2M13.2 7.6h2.2M8.6 11.2h2.2M13.2 11.2h2.2M8.6 14.8h2.2M13.2 14.8h2.2M10.4 20.4v-2.8h3.2v2.8"/>',
    swap: '<path d="M4 8.4h13.4l-3.4-3.4M20 15.6H6.6l3.4 3.4"/>',
    logout: '<path d="M15 4.4h3.6a1.6 1.6 0 0 1 1.6 1.6v12a1.6 1.6 0 0 1-1.6 1.6H15"/><path d="M10.4 8.4 6 12l4.4 3.6M6 12h8"/>',
    star: '<path d="m12 3.6 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.9-5.2 2.9 1-5.9L3.5 9.8l5.9-.8z"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>'
  };

  function svgSprite() {
    if (document.getElementById('ui-sprite')) return;
    var html = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>';
    Object.keys(ICONS).forEach(function (k) {
      html += '<symbol id="i-' + k + '" viewBox="0 0 24 24">' + ICONS[k] + '</symbol>';
    });
    html += '</defs></svg>';
    var d = document.createElement('div');
    d.innerHTML = html;
    document.body.insertBefore(d.firstChild, document.body.firstChild);
  }

  function ic(name, cls) {
    return '<svg class="ic ' + (cls || '') + '"><use href="#i-' + name + '"/></svg>';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(v) {
    if (!v) return '';
    var s = String(v).replace('T', ' ');
    return s.length >= 16 ? s.slice(11, 16) : s;
  }
  function fmtPhone(v) {
    var d = String(v || '').replace(/[^0-9]/g, '');
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return v || '';
  }
  function hyphens(input) {
    input.addEventListener('input', function () {
      var d = input.value.replace(/[^0-9]/g, '').slice(0, 11);
      var out = d;
      if (d.length > 7) out = d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
      else if (d.length > 3) out = d.slice(0, 3) + '-' + d.slice(3);
      if (input.value !== out) input.value = out;
    });
  }
  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 180);
    };
  }

  /* ---------------------------------------------------------------- toast */
  function toast(msg, kind) {
    var box = document.getElementById('ui-toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ui-toast';
      box.className = 'toast-box';
      document.body.appendChild(box);
    }
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.innerHTML = (kind === 'ok' ? ic('check') : kind === 'warn' ? ic('alert') : '') + '<span>' + esc(msg) + '</span>';
    box.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, 2400);
    setTimeout(function () { el.remove(); }, 2800);
  }

  /* ---------------------------------------------------------------- modal */
  function modal(opts) {
    opts = opts || {};
    var wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML =
      '<div class="modal ' + (opts.wide ? 'wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="m-hd"><h3>' + esc(opts.title || '') + '</h3>' +
      '<button class="m-x" aria-label="닫기">' + ic('x') + '</button></div>' +
      '<div class="m-bd">' + (opts.body || '') + '</div>' +
      (opts.footer === false ? '' : '<div class="m-ft">' + (opts.footer || '') + '</div>') +
      '</div>';
    document.body.appendChild(wrap);
    function close() { wrap.remove(); document.removeEventListener('keydown', onKey); if (opts.onClose) opts.onClose(); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    wrap.querySelector('.m-x').addEventListener('click', close);
    return { el: wrap, body: wrap.querySelector('.m-bd'), footer: wrap.querySelector('.m-ft'), close: close };
  }

  function confirmBox(msg, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var m = modal({
        title: opts.title || '확인',
        body: '<p class="m-p">' + msg + '</p>',
        footer: '<button class="btn" data-no>취소</button><button class="btn ' + (opts.danger ? 'danger' : 'dark') + '" data-yes>' + esc(opts.ok || '확인') + '</button>'
      });
      m.footer.querySelector('[data-no]').onclick = function () { m.close(); resolve(false); };
      m.footer.querySelector('[data-yes]').onclick = function () { m.close(); resolve(true); };
    });
  }

  /* ---------------------------------------------------------------- QR */
  function qrCanvas(text, size) {
    size = size || 220;
    var cv = document.createElement('canvas');
    cv.width = cv.height = size;
    var ctx0 = cv.getContext('2d');
    ctx0.fillStyle = '#ffffff';
    ctx0.fillRect(0, 0, size, size);
    var qr;
    try {
      qr = qrcode(0, 'M');
      qr.addData(text);
      qr.make();
    } catch (e) {
      ctx0.fillStyle = '#e1e8f2';
      ctx0.fillRect(8, 8, size - 16, size - 16);
      ctx0.fillStyle = '#78849d';
      ctx0.font = '700 ' + Math.round(size / 12) + 'px Pretendard, sans-serif';
      ctx0.textAlign = 'center';
      ctx0.fillText('QR 생성 실패', size / 2, size / 2);
      return cv;
    }
    var count = qr.getModuleCount();
    var margin = 4;
    var cell = Math.max(1, Math.floor((size - margin * 2) / count));
    var real = cell * count + margin * 2;
    cv.width = cv.height = real;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, real, real);
    ctx.fillStyle = '#0b0f1e';
    for (var r = 0; r < count; r++) {
      for (var c = 0; c < count; c++) {
        if (qr.isDark(r, c)) ctx.fillRect(margin + c * cell, margin + r * cell, cell, cell);
      }
    }
    return cv;
  }
  function qrImg(text, size, cls) {
    var cv = qrCanvas(text, size || 220);
    cv.className = cls || '';
    cv.style.width = '100%';
    cv.style.height = 'auto';
    return cv;
  }

  /* ---------------------------------------------------------------- files */
  function download(name, data, mime) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }
  function downloadCanvas(name, cv) {
    cv.toBlob(function (b) { download(name, b, 'image/png'); });
  }
  function csv(rows, header) {
    if (!rows || !rows.length) return '\ufeff' + (header || []).join(',') + '\r\n';
    var keys = header || Object.keys(rows[0]);
    function cell(v) {
      var s = v == null ? '' : String(v);
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    var out = [keys.join(',')];
    rows.forEach(function (r) { out.push(keys.map(function (k) { return cell(r[k]); }).join(',')); });
    return '\ufeff' + out.join('\r\n');
  }

  /* 오브젝트 배열 → 엑셀 시트(머리글이 첫 줄) */
  function sheetOf(rows, name) {
    if (!rows || !rows.length) return { name: name || '결과', header: ['내용'], rows: [['내려받을 자료가 없습니다']] };
    var keys = Object.keys(rows[0]);
    return {
      name: name || '결과',
      header: keys,
      rows: rows.map(function (r) {
        return keys.map(function (k) { return r[k] == null ? '' : r[k]; });
      })
    };
  }

  /* 엑셀(.xlsx) 파일로 내려받는다 — 진짜 엑셀 서식(굵은 머리글·틀 고정·열 너비) */
  function xlsx(name, sheets) {
    if (!window.XlsxExport) { toast('엑셀 저장 부품을 찾지 못했습니다. 새로고침해 주세요.', 'warn'); return; }
    return XlsxExport.save({ filename: name, sheets: sheets });
  }

  function stampText(ts) {
    var d = ts ? new Date(ts) : new Date();
    if (isNaN(d.getTime())) return '';
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function readTable(file) {
    return new Promise(function (resolve, reject) {
      var name = (file.name || '').toLowerCase();
      var reader = new FileReader();
      if (/\.(xlsx|xls)$/.test(name)) {
        reader.onload = function () {
          try {
            var wb = XLSX.read(new Uint8Array(reader.result), { type: 'array' });
            var sheet = wb.Sheets[wb.SheetNames[0]];
            resolve(XLSX.utils.sheet_to_json(sheet, { defval: '' }));
          } catch (e) { reject(e); }
        };
        reader.readAsArrayBuffer(file);
      } else {
        reader.onload = function () { resolve(parseCSV(String(reader.result))); };
        reader.readAsText(file, 'utf-8');
      }
    });
  }
  function parseCSV(text) {
    text = text.replace(/^\ufeff/, '');
    var rows = [], row = [], cur = '', q = false, i;
    for (i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (c === '\r') { }
      else cur += c;
    }
    if (cur.length || row.length) { row.push(cur); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (x) { return String(x).trim(); }); });
    if (!rows.length) return [];
    var head = rows.shift().map(function (h) { return String(h).trim(); });
    return rows.map(function (r) {
      var o = {};
      head.forEach(function (h, i) { o[h] = r[i] == null ? '' : String(r[i]).trim(); });
      return o;
    });
  }

  /* ---------------------------------------------------------------- camera scanner */
  function Scanner(opts) {
    this.video = opts.video;
    this.status = opts.status;
    this.onResult = opts.onResult;
    this.onError = opts.onError;
    this.stream = null;
    this.raf = null;
    this.canvas = document.createElement('canvas');
    this.running = false;
    this.lastText = '';
    this.lastAt = 0;
  }
  Scanner.prototype.start = function () {
    var self = this;
    if (this.running) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.fail('이 브라우저에서는 카메라를 쓸 수 없습니다'); return;
    }
    if (typeof jsQR !== 'function') { this.fail('QR 인식 모듈을 불러오지 못했습니다'); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(function (stream) {
        self.stream = stream;
        self.video.srcObject = stream;
        self.video.setAttribute('playsinline', '');
        return self.video.play().catch(function () {});
      })
      .then(function () {
        self.running = true;
        self.setStatus('카메라 연결됨 · QR을 화면 안에 맞춰 주세요', 'ok');
        self.tick();
      })
      .catch(function (err) {
        var msg = (err && err.name === 'NotAllowedError') ? '카메라 권한이 허용되지 않았습니다'
          : (err && err.name === 'NotFoundError') ? '카메라를 찾지 못했습니다'
            : '카메라를 열 수 없습니다';
        self.fail(msg);
      });
  };
  Scanner.prototype.setStatus = function (t, kind) {
    if (!this.status) return;
    this.status.textContent = t;
    this.status.className = 'cam ' + (kind || '');
  };
  Scanner.prototype.fail = function (msg) {
    this.running = false;
    this.setStatus(msg, 'off');
    if (this.onError) this.onError(msg);
  };
  Scanner.prototype.tick = function () {
    var self = this;
    if (!this.running) return;
    var v = this.video;
    if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth) {
      var w = v.videoWidth, h = v.videoHeight;
      var scale = Math.min(1, 640 / Math.max(w, h));
      this.canvas.width = Math.round(w * scale);
      this.canvas.height = Math.round(h * scale);
      var ctx = this.canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(v, 0, 0, this.canvas.width, this.canvas.height);
      var img = ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
      var code = null;
      try { code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' }); } catch (e) {}
      if (code && code.data) {
        var now = Date.now();
        if (code.data !== this.lastText || now - this.lastAt > 2500) {
          this.lastText = code.data;
          this.lastAt = now;
          if (this.onResult) this.onResult(code.data);
        }
      }
    }
    this.raf = requestAnimationFrame(function () { self.tick(); });
  };
  Scanner.prototype.stop = function () {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    if (this.stream) {
      this.stream.getTracks().forEach(function (t) { t.stop(); });
      this.stream = null;
    }
  };

  /* ---------------------------------------------------------------- shell */
  var NAV = [
    { group: '현장 운영', items: [
      { key: 'p3', href: 'p3.html', icon: 'users', label: '접수팀', cnt: 'attended' },
      { key: 'p4', href: 'p4.html', icon: 'gift', label: '배부 코너', cnt: 'gifted' },
      { key: 'p5', href: 'p5.html', icon: 'key', label: '객실 카드키', cnt: 'keyed' },
      { key: 'participants', href: 'participants.html', icon: 'list', label: '참가자 명단', cnt: 'total' }
    ] },
    { group: '관리', items: [
      { key: 'teams', href: 'teams.html', icon: 'layers', label: '조 편성' },
      { key: 'stats', href: 'stats.html', icon: 'chart', label: '통계' },
      { key: 'p6', href: 'p6.html', icon: 'building', label: '행사 관리' },
      { key: 'settings', href: 'settings.html', icon: 'gear', label: '설정' }
    ] }
  ];

  function sidebar(el, activeKey) {
    if (!el) return;
    function render() {
      var ev = Store.cur();
      var c = Store.counts(ev);
      var sess = Store.session();
      var html = '';
      html += '<div class="brand"><img class="emb" src="assets/img/emblem-white.png" alt="대한예수교장로회총회">' +
        '<div class="org"><b>' + esc(ev.org || '대한예수교장로회총회') + '</b><span>' + esc(ev.dept || '교육부') + '</span></div></div>';
      html += '<div class="ev"><b>' + esc(ev.name) + '</b><span>' + esc(ev.period || '') + ' · ' + esc(ev.place || '') + '</span>' +
        '<span class="live2" data-live><i></i><span data-live-text>연결 중…</span></span></div>';
      NAV.forEach(function (g) {
        html += '<p class="nav-t">' + g.group + '</p>';
        g.items.forEach(function (it) {
          var cnt = it.cnt ? c[it.cnt] : '';
          html += '<a class="nav ' + (it.key === activeKey ? 'on' : '') + '" href="' + it.href + '">' + ic(it.icon) +
            it.label + (cnt !== '' ? '<span class="cnt">' + cnt + '</span>' : '') + '</a>';
        });
      });
      html += '<div class="me"><span class="av pale">' + esc((sess && sess.user ? sess.user : 'C').slice(0, 1)) + '</span>' +
        '<div><b>' + esc(sess ? sess.user : '로그인 필요') + '</b><span>관리자 권한</span></div>' +
        '<button class="logout" title="로그아웃" aria-label="로그아웃">' + ic('logout') + '</button></div>';
      el.innerHTML = html;
      if (global.Sync && global.Sync.paint) global.Sync.paint();
      // 화면을 옮기기 전에 아직 서버로 못 올라간 기록을 먼저 보낸다(기록 유실 방지)
      Array.prototype.forEach.call(el.querySelectorAll('a.nav'), function (a) {
        a.addEventListener('click', function (e) {
          if (!global.Sync || !global.Sync.settled) return;
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
          e.preventDefault();
          var href = a.getAttribute('href');
          if (global.navigator && global.navigator.onLine === false) {
            toast('오프라인 상태입니다. 연결되면 화면을 옮길 수 있습니다.', 'warn');
            return;
          }
          global.Sync.settled(1200).then(function () { location.href = href; });
        });
      });
      var lo = el.querySelector('.logout');
      if (lo) lo.onclick = function () {
        confirmBox('로그아웃하시겠습니까?', { ok: '로그아웃' }).then(function (ok) {
          if (!ok) return;
          Store.logout();
          location.href = 'staff.html';
        });
      };
    }
    render();
    Store.subscribe(render);
  }

  function shell(activeKey) {
    svgSprite();
    if (document.body.classList.contains('desktop')) {
      guard();
    }
    sidebar(document.getElementById('side'), activeKey);
  }

  function guard() {
    if (!Store.session()) {
      var here = location.pathname.split('/').pop() + location.search;
      location.replace('staff.html?next=' + encodeURIComponent(here));
      return false;
    }
    return true;
  }

  function greeting() {
    var d = new Date();
    var h = d.getHours();
    var s = h < 12 ? '오전' : '오후';
    var hh = h % 12; if (!hh) hh = 12;
    return s + ' ' + hh + ':' + pad(d.getMinutes());
  }

  global.UI = {
    ic: ic, esc: esc, fmtTime: fmtTime, fmtPhone: fmtPhone, hyphens: hyphens, debounce: debounce,
    toast: toast, modal: modal, confirm: confirmBox, qrCanvas: qrCanvas, qrImg: qrImg,
    download: download, downloadCanvas: downloadCanvas, csv: csv, readTable: readTable,
    xlsx: xlsx, sheetOf: sheetOf, stampText: stampText,
    Scanner: Scanner, shell: shell, sidebar: sidebar, guard: guard, now: greeting, pad: pad
  };
})(window);
