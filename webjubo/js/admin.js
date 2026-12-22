/* 웹주보 관리자 — 주보 한 주치를 우리말 항목으로 고칩니다.
   저장: ① 이 기기(미리보기용) ② JSON 파일 내려받기 ③ 저장 설정이 있으면 깃허브 저장소에 바로 올리기 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // 아이디 Church / 비밀번호 Church0515 (0515만 쳐도 열립니다) — 2026-12-22 초기값 0000, 마스터키는 늘 통한다
  var PW_HASH = 'ace9611dac8ab41b5f7485392135ca9fbc97bea80c560fd497e25927e4b65a22';     // jubo:Church0515
  var PW_HASH_INIT = 'b136da76041f89585790f70fa9ba0519003f63b70df4a75610930ef36251c892'; // jubo:0000 (초기값)
  var PW_HASH_ALT = '370da7bccf080f6a34a53b8615bf931615258569052f13db69eaaaae28e86af6'; // jubo:0515
  var model = null;
  var weeks = [];
  var imgTarget = null;

  /* ── 작은 도우미 ── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function toast(t, ms) {
    var el = $('#toast'); el.textContent = t; el.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.remove('show'); }, ms || 2600);
  }
  function get(p) { return p.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, model); }
  function set(p, v) {
    var ks = p.split('.'), o = model;
    for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = v;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  /* SHA-256 — crypto.subtle이 없는 환경(오래된 웹뷰·http)에서도 같은 값을 내도록 순수 JS 대체 경로를 둔다 */
  function sha256js(ascii) {
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    var K = [], H = [], i, j;
    var primes = [], n = 2;
    while (primes.length < 64) {
      var isP = true;
      for (var d = 2; d * d <= n; d++) if (n % d === 0) { isP = false; break; }
      if (isP) primes.push(n);
      n++;
    }
    for (i = 0; i < 64; i++) K[i] = (Math.pow(primes[i], 1 / 3) % 1 * 4294967296) | 0;
    var h0 = [1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225];
    var bytes = [];
    for (i = 0; i < ascii.length; i++) {
      var c = ascii.charCodeAt(i);
      if (c < 128) bytes.push(c);
      else if (c < 2048) { bytes.push(192 | (c >> 6), 128 | (c & 63)); }
      else { bytes.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63)); }
    }
    var bitLen = bytes.length * 8;
    bytes.push(128);
    while (bytes.length % 64 !== 56) bytes.push(0);
    var hi = Math.floor(bitLen / 4294967296), lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
    bytes.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
    for (i = 0; i < bytes.length; i += 64) {
      var w = new Array(64);
      for (j = 0; j < 16; j++) {
        w[j] = (bytes[i + j * 4] << 24) | (bytes[i + j * 4 + 1] << 16) | (bytes[i + j * 4 + 2] << 8) | bytes[i + j * 4 + 3];
      }
      for (j = 16; j < 64; j++) {
        var s0 = rr(w[j - 15], 7) ^ rr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        var s1 = rr(w[j - 2], 17) ^ rr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      }
      H = h0.slice();
      for (j = 0; j < 64; j++) {
        var S1 = rr(H[4], 6) ^ rr(H[4], 11) ^ rr(H[4], 25);
        var ch = (H[4] & H[5]) ^ (~H[4] & H[6]);
        var t1 = (H[7] + S1 + ch + K[j] + w[j]) | 0;
        var S0 = rr(H[0], 2) ^ rr(H[0], 13) ^ rr(H[0], 22);
        var maj = (H[0] & H[1]) ^ (H[0] & H[2]) ^ (H[1] & H[2]);
        var t2 = (S0 + maj) | 0;
        for (var k = 7; k > 0; k--) H[k] = H[k - 1];
        H[4] = (H[4] + t1) | 0; H[0] = (t1 + t2) | 0;
      }
      for (j = 0; j < 8; j++) h0[j] = (h0[j] + H[j]) | 0;
    }
    return h0.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }
  function sha256(s) {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) {
        return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('00' + x.toString(16)).slice(-2); }).join('');
      }).catch(function () { return sha256js(s); });
    }
    return Promise.resolve(sha256js(s));
  }
  function weekLabel(w) { return w ? w.replace(/-/g, '. ') : ''; }
  function readJSON(p) { return fetch(p, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }

  /* ── 폼 설계 ──
     t: text | area | date | img | lines | rows | order */
  var SCHEMA = [
    {
      n: '01', title: '이번 주 기본 정보', rows: [
        [{ p: 'week', t: 'date', label: '주일 날짜', ex: '2026-11-29' },
         { p: 'issue', t: 'text', label: '주차', ex: '제48주' },
         { p: 'issueShort', t: 'text', label: '짧은 주차', ex: '제 48주' }],
        [{ p: 'dateLabel', t: 'text', label: '화면에 보이는 날짜', ex: '2026. 11. 29' },
         { p: 'dateLong', t: 'text', label: '긴 날짜', ex: '2026년 11월 29일 주일' },
         { p: 'volume', t: 'text', label: '권·호', ex: '제17권 47호' }],
        [{ p: 'season', t: 'text', label: '절기', ex: '대림절 1' },
         { p: 'founded', t: 'text', label: '설립일', ex: '2010. 05. 15' }],
        [{ p: 'cover.name', t: 'text', label: '교회 이름', ex: '글로벌비전교회' },
         { p: 'cover.en', t: 'text', label: '영문 이름', ex: 'Global Vision Presbyterian Church' }],
        [{ p: 'cover.denomination', t: 'text', label: '교단', ex: '대한예수교 장로회' },
         { p: 'cover.banner', t: 'text', label: '표어(띠)', ex: '말씀으로 무장하고 무릎으로 승부하라' }],
        [{ p: 'motto.text', t: 'text', label: '표어', ex: '한 영혼을 향해 전력하는 교회' },
         { p: 'motto.verse', t: 'text', label: '표어 성구', ex: '인자가 온 것은 잃어버린 자를 찾아 구원하려 함이니라' },
         { p: 'motto.ref', t: 'text', label: '성구 표기', ex: '눅 19:10' }]
      ]
    },
    {
      n: '02', title: '주일 예배 · 예배순서', rows: [
        [{ p: 'worship.title', t: 'text', label: '예배 이름', ex: '주일예배' },
         { p: 'worship.time', t: 'text', label: '예배 시간', ex: '주일 오전 10:45' },
         { p: 'worship.place', t: 'text', label: '예배 장소', ex: '본당' }],
        [{ p: 'worship.sermon', t: 'text', label: '설교 제목', ex: '어둠 속에서 큰 빛을 바라보자' },
         { p: 'worship.scripture', t: 'text', label: '본문', ex: '이사야 9:2-7' },
         { p: 'worship.preacher', t: 'text', label: '설교자', ex: '박재용 목사' }],
        [{ p: 'order.note', t: 'text', label: '예배순서 아래 안내', ex: '※ 표시는 일어서서 예배에 참여하여 주십시오.' }],
        [{ p: 'order.groups', t: 'order', label: '예배순서 (묶음 · 항목 · 담당)' }],
        [{ p: 'order.times', t: 'rows', label: '예배 시간 (오른쪽 카드)', cols: [{ k: 'k', label: '예배', ex: '주일예배' }, { k: 'v', label: '시간', ex: '주일 오전 10:45' }] }],
        [{ p: 'order.weekday', t: 'rows', label: '평일 예배 · 집회', cols: [{ k: 'k', label: '이름', ex: '수요예배' }, { k: 'v', label: '시간', ex: '오후 7시' }, { k: 'd', label: '설명', ex: '성경강해 예배입니다.' }] }]
      ]
    },
    {
      n: '03', title: '알립니다 · 교우소식', rows: [
        [{ p: 'welcome.band', t: 'text', label: '환영 제목', ex: '주님의 이름으로 환영합니다' }],
        [{ p: 'welcome.lines', t: 'lines', label: '환영 문구 (한 줄에 하나씩)', ex: '글로벌비전교회를 처음 방문하신 분을 주님의 이름으로 환영합니다.' }],
        [{ p: 'notices', t: 'notices', label: '알립니다 묶음' }],
        [{ p: 'offering.band', t: 'text', label: '헌금 제목', ex: '향기로운 예물' },
         { p: 'offering.date', t: 'text', label: '헌금 주일', ex: '11. 23' }],
        [{ p: 'offering.groups', t: 'rows', label: '헌금 명단', cols: [{ k: 'k', label: '구분', ex: '주일헌금' }, { k: 'v', label: '이름 (쉼표로 구분)', ex: '박재용, 백형대' }], split: 'v' }]
      ]
    },
    {
      n: '04', title: '교회안내 · 섬김', rows: [
        [{ p: 'guide.intro', t: 'area', label: '교회 소개', ex: '글로벌비전교회는 대한예수교 장로회 백석총회에 소속되어 있으며…' }],
        [{ p: 'guide.pastor.name', t: 'text', label: '담임목사 이름', ex: '박재용' },
         { p: 'guide.pastor.title', t: 'text', label: '직함', ex: '담임목사' }],
        [{ p: 'guide.pastor.photo', t: 'img', label: '담임목사 사진 (실제 사진 파일)' }],
        [{ p: 'guide.pastor.edu', t: 'lines', label: '학력 (한 줄에 하나씩 · Th.M. / Th.D.만)' }],
        [{ p: 'guide.pastor.belong', t: 'lines', label: '소속 (한 줄에 하나씩)' }],
        [{ p: 'guide.schedule', t: 'rows', label: '담임목사 스케줄', cols: [{ k: 'k', label: '날짜', ex: '매주 화' }, { k: 'v', label: '일정', ex: 'GV사역자 훈련모임' }] }],
        [{ p: 'guide.prayer', t: 'rows', label: '대표기도 · 헌금위원', cols: [{ k: 'k', label: '날짜', ex: '01일' }, { k: 'v', label: '대표기도', ex: '백형대 장로' }, { k: 'w', label: '헌금위원', ex: '권윤진 자매' }] }],
        [{ p: 'guide.meal', t: 'rows', label: '중식담당 · 섬김이', cols: [{ k: 'k', label: '날짜', ex: '01일' }, { k: 'v', label: '중식', ex: '전미영 강도사' }, { k: 'w', label: '섬김이', ex: '전미영, 전신옥' }] }],
        [{ p: 'guide.servants', t: 'rows', label: '섬기는 사람들 (인명부)', cols: [{ k: 'k', label: '직분', ex: '부목사' }, { k: 'v', label: '이름 (· 로 구분)', ex: '김성미 목사' }] }],
        [{ p: 'guide.duty', t: 'rows', label: '강단 · 안내', cols: [{ k: 'k', label: '구분', ex: '강단' }, { k: 'v', label: '이름', ex: '진영옥 권사' }] }],
        [{ p: 'youth.title', t: 'text', label: '청소년 사역 제목', ex: '다음 세대를 세우는 사역' },
         { p: 'youth.caption', t: 'text', label: '사진 설명' }],
        [{ p: 'youth.img', t: 'img', label: '청소년 사역 사진' }],
        [{ p: 'guide.youtube', t: 'rows', label: '유튜브 채널', cols: [{ k: 'k', label: '채널 이름', ex: '박재용 목사 설교' }, { k: 'd', label: '한 줄 설명', ex: '주일 설교·말씀 영상' }, { k: 'url', label: '주소', ex: 'https://www.youtube.com/@…' }] }]
      ]
    },
    {
      n: '05', title: 'UUPG를 위한 기도', rows: [
        [{ p: 'uupg.band', t: 'text', label: '제목', ex: 'UUPG를 위한 기도' },
         { p: 'uupg.bandNote', t: 'text', label: '설명', ex: "UUPG는 '미전도 미개척 혹은 미접촉 종족'을 뜻합니다." }],
        [{ p: 'uupg.lead', t: 'text', label: '머리말', ex: '복음화율이 2% 이하인 미전도 종족은 6,800개…' }],
        [{ p: 'uupg.title', t: 'text', label: '종족 제목', ex: 'UUPG 제558번째 : 러시아의 투빈 종족' },
         { p: 'uupg.en', t: 'text', label: '영문 이름', ex: '(Tuvinian of Russia)' }],
        [{ p: 'uupg.body', t: 'lines', label: '종족 소개 (문단마다 한 덩어리)' }],
        [{ p: 'uupg.img', t: 'img', label: '종족 사진 (다음 주는 이 파일만 바꾸면 됩니다)' }],
        [{ p: 'uupg.imgAlt', t: 'text', label: '사진 설명' },
         { p: 'uupg.imgCredit', t: 'text', label: '사진 출처·라이선스' }],
        [{ p: 'uupg.source', t: 'text', label: '출처', ex: '출처: 네이버…' }],
        [{ p: 'uupg.declare', t: 'rows', label: '선포 · 기도 제목', cols: [{ k: 'h', label: '제목', ex: '다같이 이 말씀을 …에게 선포하시겠습니까.' }, { k: 'b', label: '본문', ex: '여호와의 말씀에…' }] }]
      ]
    },
    {
      n: '06', title: '성경공부 (교리문답)', rows: [
        [{ p: 'catechism.title', t: 'text', label: '교재 이름', ex: '하이델베르그 교리문답' },
         { p: 'catechism.week', t: 'text', label: '주차', ex: '제 48주' }],
        [{ p: 'catechism.q', t: 'area', label: '문 (질문)', ex: '제 123문 : 두번째 간구의 의미는 무엇입니까?' }],
        [{ p: 'catechism.a', t: 'area', label: '답' }],
        [{ p: 'catechism.refs', t: 'lines', label: '성구 (한 줄에 하나씩)' }]
      ]
    },
    {
      n: '07', title: '교회비전', rows: [
        [{ p: 'vision.band', t: 'text', label: '제목', ex: '교회비전' },
         { p: 'vision.credit', t: 'text', label: '사진 출처' }],
        [{ p: 'vision.items', t: 'vision', label: '세 가지 비전' }]
      ]
    },
    {
      n: '08', title: '오시는 길 · 교회 연락처', rows: [
        [{ p: 'guide.place.address', t: 'text', label: '주소', ex: '서울 광진구 구의강변로3가길 33 (2층)' },
         { p: 'guide.place.tel', t: 'text', label: '전화', ex: '02-429-1318' }],
        [{ p: 'guide.place.fax', t: 'text', label: '팩스', ex: '02-429-1319' },
         { p: 'guide.place.home', t: 'text', label: '홈페이지', ex: 'www.gvch.kr' }],
        [{ p: 'guide.place.near', t: 'area', label: '가까운 곳 안내', ex: '구의역 3번 출구 · 강변역 4번 출구 …' }],
        [{ p: 'footer.pastor', t: 'text', label: '담임목사', ex: '박재용' },
         { p: 'footer.elder', t: 'text', label: '장로', ex: '백형대' }],
        [{ p: 'footer.address', t: 'text', label: '바닥 주소', ex: '서울 광진구 구의강변로3가길 33, 2층' }]
      ]
    }
  ];

  /* ── 필드 만들기 ── */
  /* 사진 칸마다 앱에 맞는 권장 크기 — 올리면 긴 쪽 1,400px JPEG로 줄여 저장한다(fileChosen) */
  function imgSpec(p) {
    if (/pastor/.test(p)) return '권장 세로 800×1,000px · 최소 600×800px · 올리면 1,400px로 줄여 저장';
    return '권장 가로 1,400×900px · 최소 긴 쪽 1,000px · 올리면 1,400px로 줄여 저장';
  }

  function field(f) {
    var v = get(f.p);
    var id = 'f_' + f.p.replace(/\./g, '_');
    if (f.t === 'area') {
      return '<div><label for="' + id + '">' + esc(f.label) + '</label>' +
        '<textarea id="' + id + '" data-p="' + f.p + '" placeholder="' + esc(f.ex || '') + '">' + esc(v || '') + '</textarea></div>';
    }
    if (f.t === 'date') {
      return '<div><label for="' + id + '">' + esc(f.label) + '</label>' +
        '<input type="date" id="' + id + '" data-p="' + f.p + '" value="' + esc(v || '') + '"></div>';
    }
    if (f.t === 'lines') {
      var txt = Array.isArray(v) ? v.join('\n') : '';
      return '<div><label for="' + id + '">' + esc(f.label) + '</label>' +
        '<textarea id="' + id + '" data-p="' + f.p + '" data-lines="1" rows="5" placeholder="' + esc(f.ex || '') + '">' + esc(txt) + '</textarea></div>';
    }
    if (f.t === 'img') {
      return '<div><label>' + esc(f.label) + '</label>' +
        '<div class="img-f"><img id="prev_' + f.p.replace(/\./g, '_') + '" src="' + esc(v || '') + '" alt="">' +
        '<button type="button" class="btn sm" data-img="' + f.p + '">사진 고르기</button></div>' +
        '<span class="img-spec">' + imgSpec(f.p) + '</span></div>';
    }
    if (f.t === 'rows') {
      return '<div><label>' + esc(f.label) + '</label><div class="list" data-rows="' + f.p + '">' + rowsHTML(f, v || []) + '</div>' +
        '<button type="button" class="btn sm list-add" data-add="' + f.p + '">+ 한 줄 더</button></div>';
    }
    return '<div><label for="' + id + '">' + esc(f.label) + '</label>' +
      '<input type="text" id="' + id + '" data-p="' + f.p + '" value="' + esc(v || '') + '" placeholder="' + esc(f.ex || '') + '"></div>';
  }

  function rowsHTML(f, arr) {
    if (f.t === 'notices') return noticesHTML(arr);
    if (f.t === 'order') return orderHTML(arr);
    if (f.t === 'vision') return visionHTML(arr);
    return arr.map(function (row, i) {
      return '<div class="list-item" data-i="' + i + '"><div class="col">' +
        (f.cols || []).map(function (c) {
          var cv = row ? row[c.k] : '';
          if (Array.isArray(cv)) cv = cv.join(', ');
          return '<input type="text" data-p="' + f.p + '.' + i + '.' + c.k + '" value="' +
            esc(cv == null ? '' : cv) + '" placeholder="' + esc(c.ex || c.label) + '" aria-label="' + esc(c.label) + '">';
        }).join('') +
        '</div><button type="button" class="del" data-del="' + f.p + ':' + i + '">삭제</button></div>';
    }).join('');
  }

  function noticesHTML(arr) {
    return arr.map(function (b, i) {
      return '<div class="list-item" data-i="' + i + '"><div class="col">' +
        '<input type="text" data-p="notices.' + i + '.title" value="' + esc(b.title || '') + '" placeholder="묶음 제목 (예: 교회 공동 기도제목)">' +
        '<textarea data-p="notices.' + i + '.items" data-lines="1" rows="4" placeholder="한 줄에 하나씩 (앞뒤 ** ** 는 굵게)">' +
          esc((b.items || []).join('\n')) + '</textarea>' +
        '</div><button type="button" class="del" data-del="notices:' + i + '">삭제</button></div>';
    }).join('');
  }

  function orderHTML(arr) {
    return arr.map(function (g, gi) {
      return '<div class="list-item" data-i="' + gi + '"><div class="col">' +
        '<input type="text" data-p="order.groups.' + gi + '.title" value="' + esc(g.title || '') + '" placeholder="묶음 이름 (예: 예배로의 부름)">' +
        (g.items || []).map(function (it, ii) {
          return '<div style="display:grid;grid-template-columns:1fr 8.5rem auto auto;gap:6px;align-items:center">' +
            '<input type="text" data-p="order.groups.' + gi + '.items.' + ii + '.title" value="' + esc(it.title || '') + '" placeholder="항목 (예: 찬송 9장 [4절])">' +
            '<input type="text" data-p="order.groups.' + gi + '.items.' + ii + '.by" value="' + esc(it.by || '') + '" placeholder="담당">' +
            '<label style="display:flex;gap:4px;align-items:center;margin:0;font-size:11px;white-space:nowrap"><input type="checkbox" data-chk="order.groups.' + gi + '.items.' + ii + '.hi" ' + (it.hi ? 'checked' : '') + ' style="width:auto">설교</label>' +
            '<button type="button" class="del" data-delitem="' + gi + ':' + ii + '">✕</button>' +
            '</div>';
        }).join('') +
        '<button type="button" class="btn sm" data-additem="' + gi + '" style="justify-self:start;margin-top:2px">+ 항목 더</button>' +
        '</div><button type="button" class="del" data-del="order.groups:' + gi + '">묶음 삭제</button></div>';
    }).join('');
  }

  function visionHTML(arr) {
    return arr.map(function (v, i) {
      return '<div class="list-item" data-i="' + i + '"><div class="col">' +
        '<input type="text" data-p="vision.items.' + i + '.s" value="' + esc(v.s || '') + '" placeholder="제목 (예: 감동이 있는 예배를 드리는 교회)">' +
        '<input type="text" data-p="vision.items.' + i + '.en" value="' + esc(v.en || '') + '" placeholder="영문 (예: Worship)">' +
        '<textarea data-p="vision.items.' + i + '.p" rows="3" placeholder="설명">' + esc(v.p || '') + '</textarea>' +
        '<div class="img-f"><img id="prev_vision_items_' + i + '_img" src="' + esc(v.img || '') + '" alt="">' +
        '<button type="button" class="btn sm" data-img="vision.items.' + i + '.img">사진 고르기</button></div>' +
        '</div><button type="button" class="del" data-del="vision.items:' + i + '">삭제</button></div>';
    }).join('');
  }

  function renderForm() {
    $('#form').innerHTML = SCHEMA.map(function (sec) {
      return '<section><h2><span class="n">' + sec.n + '</span>' + esc(sec.title) + '</h2><div class="fields">' +
        sec.rows.map(function (row) {
          var cls = row.length === 3 ? 'row3' : row.length === 2 ? 'row2' : '';
          var inner = row.map(field).join('');
          return cls ? '<div class="' + cls + '">' + inner + '</div>' : inner;
        }).join('') + '</div></section>';
    }).join('');
    $('#topWeek').textContent = weekLabel(model.week) + ' · ' + (model.issue || '');
  }

  /* ── 입력 반영 ── */
  function onInput(e) {
    var el = e.target;
    var p = el.getAttribute('data-p');
    if (!p) return;
    var v = el.value;
    if (el.dataset.lines) {
      v = v.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      if (p === 'order.groups.0.items' ) { /* not used */ }
    }
    if (p === 'offering.groups') { /* handled by rows editor */ }
    if (p.indexOf('offering.groups.') === 0 && /\.v$/.test(p)) v = v.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (/\.(items)$/.test(p) && el.dataset.lines) {
      // 알립니다 항목
      set(p, v);
    } else {
      set(p, v);
    }
    if (p === 'week') {
      model.dateLabel = v.replace(/-/g, '. ');
      model.dateLong = v.replace(/-/g, '년 ').replace('년 ', '년 ').replace(/^(\d{4})년 (\d{2})\. (\d{2})$/, '$1년 $2월 $3일 주일');
      renderForm();
    }
    $('#topWeek').textContent = weekLabel(model.week) + ' · ' + (model.issue || '');
  }

  function onClick(e) {
    var t = e.target.closest('[data-del],[data-add],[data-additem],[data-delitem],[data-img]');
    if (!t) return;
    if (t.dataset.img != null) { imgTarget = t.dataset.img; $('#filePick').click(); return; }

    if (t.dataset.add) {
      var pAdd = t.dataset.add;
      var arr = get(pAdd) || [];
      arr.push({}); set(pAdd, arr); renderForm(); return;
    }
    if (t.dataset.additem) {
      var gi = +t.dataset.additem;
      model.order.groups[gi].items.push({ title: '', by: '' }); renderForm(); return;
    }
    if (t.dataset.delitem) {
      var parts = t.dataset.delitem.split(':');
      model.order.groups[+parts[0]].items.splice(+parts[1], 1); renderForm(); return;
    }
    if (t.dataset.del) {
      var q = t.dataset.del.split(':');
      var p = q[0], i = +q[1];
      var list = get(p);
      if (list && confirm('이 줄을 지울까요?')) { list.splice(i, 1); set(p, list); renderForm(); }
    }
  }

  /* 사진 고르기 → 줄여서 넣기 */
  function fileChosen(ev) {
    var f = ev.target.files && ev.target.files[0];
    if (!f || !imgTarget) return;
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 1400, w = img.width, h = img.height;
        if (Math.max(w, h) > max) {
          var r = max / Math.max(w, h); w = Math.round(w * r); h = Math.round(h * r);
        }
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        var url = cv.toDataURL('image/jpeg', 0.82);
        set(imgTarget, url);
        var prev = $('#prev_' + imgTarget.replace(/\./g, '_'));
        if (prev) prev.src = url;
        toast('사진을 넣었습니다 (' + Math.round(url.length / 1024) + 'KB)'
          + (Math.max(img.width, img.height) < 1000 ? ' · 원본이 작아 흐릴 수 있습니다(권장 1,400px)' : ''));
        imgTarget = null;
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(f);
    ev.target.value = '';
  }

  /* ── 저장 ── */
  function settings() {
    try { return JSON.parse(localStorage.getItem('jubo:gh') || '{}'); } catch (e) { return {}; }
  }
  function b64utf8(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  async function ghPut(s, path, text, message) {
    var api = 'https://api.github.com/repos/' + s.repo + '/contents/' + path;
    var headers = { 'Authorization': 'token ' + s.token, 'Accept': 'application/vnd.github+json' };
    var sha = null;
    var head = await fetch(api + '?ref=' + encodeURIComponent(s.branch || 'main'), { headers: headers, cache: 'no-store' });
    if (head.ok) { var j = await head.json(); sha = j.sha; }
    var body = { message: message, content: b64utf8(text), branch: s.branch || 'main' };
    if (sha) body.sha = sha;
    var res = await fetch(api, { method: 'PUT', headers: headers, body: JSON.stringify(body) });
    if (!res.ok) throw new Error('깃허브 저장 실패 (' + res.status + ')');
    return true;
  }

  async function save() {
    var msg = $('#saveMsg'); msg.textContent = '저장 중…';
    var week = model.week;
    if (!week) { toast('주일 날짜를 먼저 넣어 주세요'); msg.textContent = ''; return; }
    var data = clone(model);

    // 이 기기 미리보기용
    try { localStorage.setItem('jubo:draft', JSON.stringify({ week: week, data: data })); } catch (e) {}

    var s = settings();
    if (s.repo && s.token) {
      try {
        var dir = (s.path || 'webjubo').replace(/\/+$/, '');
        await ghPut(s, dir + '/data/' + week + '.json', JSON.stringify(data, null, 1), '웹주보: ' + week + ' 주보');
        var idx = await readJSON('data/index.json') || { weeks: [], latest: null };
        if (idx.weeks.indexOf(week) < 0) idx.weeks.push(week);
        idx.weeks.sort();
        idx.latest = week;
        await ghPut(s, dir + '/data/index.json', JSON.stringify(idx, null, 1), '웹주보: 주보 목록 갱신(' + week + ')');
        msg.textContent = '웹주보에 올렸습니다 · ' + new Date().toLocaleTimeString('ko-KR');
        toast('웹주보와 설치된 앱에 올렸습니다');
      } catch (err) {
        msg.textContent = '';
        toast(err.message + ' — JSON 내려받기로 저장해 주세요', 4200);
      }
      return;
    }
    msg.textContent = '이 기기에 저장했습니다 · ' + new Date().toLocaleTimeString('ko-KR');
    toast('이 기기가 미리보기에 반영했습니다. JSON 내려받기로 파일도 받아 두세요.');
  }

  function downloadJSON() {
    var blob = new Blob([JSON.stringify(model, null, 1)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (model.week || 'jubo') + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    toast('JSON 파일을 내려받았습니다');
  }

  /* ── 이전 주보 ── */
  async function openRestore() {
    var idx = await readJSON('data/index.json') || { weeks: [] };
    var list = (idx.weeks || []).slice().sort().reverse();
    $('#resList').innerHTML = list.length
      ? list.map(function (w) { return '<button type="button" class="res-item" data-w="' + w + '"><b>' + weekLabel(w) + '</b><span class="go">불러오기 →</span></button>'; }).join('')
      : '<p class="hint">등록된 주보가 없습니다.</p>';
    $('#resModal').hidden = false;
  }
  async function restore(w) {
    var d = await readJSON('data/' + w + '.json');
    if (!d) { toast('그 주보 파일을 찾지 못했습니다'); return; }
    var keep = model.week;
    model = d;
    model.week = keep;
    renderForm();
    $('#resModal').hidden = true;
    toast(weekLabel(w) + ' 주보를 불러왔습니다. 고친 뒤 저장해 주세요.');
  }

  /* ── 로그인 ── */
  async function gate(e) {
    e.preventDefault();
    var msg = $('#gateMsg');
    var btn = $('#gateGo');
    var id = ($('#gId').value || '').trim().toLowerCase();
    var pw = ($('#gPw').value || '').trim()          // 앞뒤 공백
      .replace(/[\uFF10-\uFF19]/g, function (c) {   // 전각 숫자 → 반각
        return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
      });
    msg.textContent = '';
    if (btn) { btn.disabled = true; btn.textContent = '확인 중…'; }
    try {
      // 마스터키 — 아이디와 무관하게, 비밀번호가 Church0515(대소문자·공백 무시)이면 늘 통한다(2026-12-22).
      var master = String(pw).trim().toLowerCase() === 'church0515';
      if (!master && id !== 'church') {
        msg.textContent = '아이디가 맞지 않습니다. (Church)';
        return;
      }
      var h = await sha256('jubo:' + pw);
      var alt = await sha256('jubo:' + pw.replace(/^church/i, ''));
      if (master || h === PW_HASH || h === PW_HASH_INIT || h === PW_HASH_ALT || alt === PW_HASH_ALT) {
        sessionStorage.setItem('jubo:admin', '1');
        start();
      } else {
        msg.textContent = '비밀번호가 맞지 않습니다.';
        $('#gPw').value = ''; $('#gPw').focus();
      }
    } catch (err) {
      msg.textContent = '이 브라우저에서는 확인 기능을 쓸 수 없습니다. Chrome·Safari로 https 주소에서 열어 주세요.';
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '들어가기'; }
    }
  }

  async function start() {
    $('#gate').style.display = 'none';
    $('#wrap').hidden = false;
    var idx = await readJSON('data/index.json') || { weeks: [], latest: null };
    weeks = idx.weeks || [];
    var week = idx.latest || weeks.slice(-1)[0];
    var draft = null;
    try { var o = JSON.parse(localStorage.getItem('jubo:draft') || 'null'); if (o && o.data) draft = o.data; } catch (e) {}
    model = draft || (week ? await readJSON('data/' + week + '.json') : null);
    if (!model) { toast('주보 파일을 찾지 못했습니다'); return; }
    renderForm();
  }

  /* ── 시작 ── */
  $('#gateForm').addEventListener('submit', gate);
  $('#form').addEventListener('input', onInput);
  $('#form').addEventListener('change', function (e) {
    if (e.target.getAttribute('data-chk')) { set(e.target.getAttribute('data-chk'), e.target.checked); return; }
    onInput(e);
  });
  $('#form').addEventListener('click', onClick);
  $('#filePick').addEventListener('change', fileChosen);
  $('#btnSave').addEventListener('click', save);
  $('#btnSave2').addEventListener('click', save);
  $('#btnJson').addEventListener('click', downloadJSON);
  $('#btnPreview').addEventListener('click', function () {
    try { localStorage.setItem('jubo:draft', JSON.stringify({ week: model.week, data: model })); } catch (e) {}
    window.open('./?w=' + model.week, '_blank');
  });
  $('#btnRestore').addEventListener('click', openRestore);
  $('#resList').addEventListener('click', function (e) {
    var b = e.target.closest('.res-item'); if (b) restore(b.dataset.w);
  });
  $('#resClose').addEventListener('click', function () { $('#resModal').hidden = true; });

  $('#btnSet').addEventListener('click', function () {
    var s = settings();
    $('#sRepo').value = s.repo || 'aichurchsystem/aichurchsystem.github.io';
    $('#sBranch').value = s.branch || 'main';
    $('#sToken').value = s.token || '';
    $('#sPath').value = s.path || 'webjubo';
    $('#setModal').hidden = false;
  });
  $('#setClose').addEventListener('click', function () { $('#setModal').hidden = true; });
  $('#setSave').addEventListener('click', function () {
    localStorage.setItem('jubo:gh', JSON.stringify({
      repo: $('#sRepo').value.trim(), branch: $('#sBranch').value.trim() || 'main',
      token: $('#sToken').value.trim(), path: $('#sPath').value.trim() || 'jubo'
    }));
    $('#setModal').hidden = true;
    toast('저장 설정을 저장했습니다');
  });
  $('#btnLogout').addEventListener('click', function () {
    sessionStorage.removeItem('jubo:admin'); location.reload();
  });

  if (sessionStorage.getItem('jubo:admin') === '1') start();
})();
