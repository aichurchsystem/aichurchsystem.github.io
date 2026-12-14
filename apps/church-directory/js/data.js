/* ═══════════════════════════════════════════════════════════
   교회 인명부 — 처음 자료 (앱을 처음 열 때 한 번 들어간다)

   앱은 이 값을 복사해 브라우저(localStorage)에 저장하고, 그 뒤에는
   관리자 화면에서 고친 값만 쓴다.  자료를 처음 상태로 되돌리려면
   관리자 → 교회 설정 → ‘처음 자료로 되돌리기’.

   · sevenLeaders : 첫 화면 조직도의 7명 — 실제 명단(이름·직분만).
                    전화번호·주소 등 개인정보는 비워 둔다.
   · members      : 나머지는 모두 디자인·시험용 가상 인물(주소에 ‘가상’ 표시).
                    실제 교인 명단은 관리자가 엑셀로 넣는다.

   · orgUnit : 관리자가 고르는 조직 단위(구역 / 셀 / 목장 / 기타).
               이름 하나를 바꾸면 표지·통계 라벨·상세 항목명·엑셀 양식 열 이름이
               한꺼번에 바뀐다.
   · labels  : 항목 이름. ‘세례일’을 다른 말로 바꾸면 상세·관리자·엑셀에 함께 반영된다.
   · roster  : 첫 화면 조직도의 구성 — 보일 직분과 순서, 부교역자, 접기 규칙.
   ═══════════════════════════════════════════════════════════ */

window.CHURCH_DATA = {
  version: 1,

  church: {
    name: '',
    title: '교회 인명부',
    denomination: '',
    asOf: '2026년 12월 기준',
    address: '',
    adminLabel: '교회 사무실',
    copyright: '© 2026',
    privacy: '본 인명부는 성도 전용 자료입니다. 개인정보의 무단 복제 및 외부 배포를 금합니다.',
    privacyShort: '성도 전용 자료 · 무단 복제와 외부 배포를 금합니다',
    /* 단체사진 — 첫 화면 위쪽을 덮는 사진은 이 한 곳만 본다.
       비우면 남색 그라데이션에 옅은 교회 마크만 나온다. */
    photo: 'assets/church-photo.jpg',
    photoLabel: '교회 단체사진',
    departments: ['장년부', '청년부', '중고등부', '주일학교']
  },

  /* 직분 목록 — 관리자 화면에서 쓰는 것만 체크, 이름·순서 변경, 추가.
     group 은 관리자 목록에서 묶어 보여 주는 이름이다. */
  ranks: [
    { name: '목사', group: '교역자', on: true },
    { name: '강도사', group: '교역자', on: true },
    { name: '전도사', group: '교역자', on: true },
    { name: '장로', group: '평신도', on: true },
    { name: '안수집사', group: '평신도', on: true },
    { name: '권사', group: '평신도', on: true },
    { name: '집사', group: '평신도', on: true },
    { name: '간사', group: '평신도', on: true },
    { name: '성년', group: '평신도', on: true },
    { name: '학생', group: '평신도', on: true },
    { name: '주일학교', group: '평신도', on: false }
  ],

  /* 조직 단위 — 지금은 ‘셀’. 관리자에서 구역/목장/기타로 바꾼다. */
  orgUnit: {
    mode: '셀',
    custom: '',
    units: [
      { id: 'u1', name: '1셀' },
      { id: 'u2', name: '2셀' },
      { id: 'u3', name: '3셀' },
      { id: 'u4', name: '4셀' }
    ]
  },

  /* 예배 — 첫 화면의 ‘예배 안내’ 창에서만 쓴다. 관리자가 항목별로 켜고 끈다. */
  worship: {
    sunday: {
      on: true, place: '본당',
      parts: [
        { part: '1부', time: '09:00', on: true },
        { part: '2부', time: '11:00', on: true }
      ]
    },
    dawn: { on: true, time: '05:30', days: ['월', '화', '수', '목', '금'], place: '' },
    wednesday: { on: true, time: '19:30', place: '본당' },
    friday: { on: true, time: '21:00', place: '본당' },
    sundayPm: { on: true, name: '오후예배', time: '14:00', place: '' },
    depts: [
      { on: true, name: '주일학교', time: '09:00', place: '교육관' },
      { on: true, name: '중고등부', time: '11:00', place: '교육관' },
      { on: false, name: '청년부', time: '14:00', place: '' }
    ]
  },

  /* 교육 안내 — 비운 칸은 표시하지 않고, 한 줄도 없으면 창이 비어 있다고 알린다. */
  education: [
    { on: true, name: '새신자 교육', target: '새로 나오신 분', when: '주일 13:00 · 4주', place: '교육관 2층', teacher: '김성미 목사' },
    { on: true, name: '제자(양육) 교육', target: '등록 6개월 이상', when: '수요 20:30 · 8주', place: '교육관 1층', teacher: '전미영 강도사' },
    { on: true, name: '세례 교육', target: '세례 문답자', when: '토 10:00 · 3주', place: '본당', teacher: '박재용 목사' }
  ],

  /* 이번 주 광고 — 기간이 지나면 자동으로 내려간다. 대표는 한 건만. */
  ads: [
    { on: true, featured: true, title: '12월 성탄 감사예배', summary: '12월 25일 오전 11시 · 본당에서 함께 드립니다', period: '2026-11-30 ~ 2026-12-25', image: '' },
    { on: true, featured: false, title: '신년 특별새벽기도회', summary: '1월 1일~5일 새벽 5시 30분 · 본당', period: '2026-11-30 ~ 2027-01-05', image: '' },
    { on: true, featured: false, title: '주일학교 교사 모집', summary: '유초등부·중고등부 · 교육부로 문의해 주세요', period: '2026-12-01 ~ 2026-12-31', image: '' }
  ],

  /* 항목 이름 — 한 곳에서 바꾼다 */
  labels: {
    unit: '소속 {unit}',
    dept: '부서',
    registeredAt: '교회 등록일',
    baptizedAt: '세례일',
    address: '주소',
    birth: '생년월일',
    mobile: '휴대전화',
    note: '비고'
  },

  /* 첫 화면 조직도 — 관리자 → 교회 설정에서 고친다.
     coverRanks : 왼쪽 칸에 보일 직분과 순서(직분 묶음). 기본 목사·장로·권사.
     staffIds   : 오른쪽 칸(부교역자)에 보일 사람. 최대 4명(2열×2행), 넘으면 ‘외 N명’.
     maxNames   : 한 직분에 첫 화면에 보일 이름 수 — 넘으면 ‘외 N명’으로 접는다.
     foldAt     : 이 수를 넘으면 이름 대신 ‘12명’처럼 인원수로만 보인다. */
  roster: {
    seniorId: 'm01',
    seniorLabel: '담임 목사',
    coverRanks: ['목사', '장로', '권사'],
    staffLabel: '부교역자',
    staffIds: ['m04', 'm05', 'm06', 'm07'],
    showRank: true,
    maxNames: 3,
    foldAt: 15
  },

  members: [
    /* ── 첫 화면 조직도의 7명 — 실제 명단 (이름·직분만, 개인정보 비움) ── */
    { id: 'm01', no: 1, name: '박재용', rank: '목사', group: 'lead', unit: '', dept: '교역자', role: '',
      birth: '', mobile: '', phone: '', address: '', registeredAt: '', baptizedAt: '', photo: 'assets/church-photo.jpg', photoFile: '', note: '' },
    { id: 'm02', no: 2, name: '백형대', rank: '장로', group: 'member', unit: 'u1', dept: '장년부', role: '',
      birth: '', mobile: '', phone: '', address: '', registeredAt: '', baptizedAt: '', photo: 'assets/church-photo.jpg', photoFile: '', note: '' },
    { id: 'm03', no: 3, name: '진영옥', rank: '권사', group: 'member', unit: 'u2', dept: '장년부', role: '',
      birth: '', mobile: '', phone: '', address: '', registeredAt: '', baptizedAt: '', photo: 'assets/church-photo.jpg', photoFile: '', note: '' },
    { id: 'm04', no: 4, name: '김성미', rank: '목사', group: 'staff', unit: '', dept: '교역자', role: '부목사',
      birth: '', mobile: '', phone: '', address: '', registeredAt: '', baptizedAt: '', photo: 'assets/church-photo.jpg', photoFile: '', note: '' },
    { id: 'm05', no: 5, name: '전미영', rank: '강도사', group: 'staff', unit: '', dept: '교역자', role: '',
      birth: '', mobile: '', phone: '', address: '', registeredAt: '', baptizedAt: '', photo: 'assets/church-photo.jpg', photoFile: '', note: '' },
    { id: 'm06', no: 6, name: '전자옥', rank: '전도사', group: 'staff', unit: '', dept: '교역자', role: '',
      birth: '', mobile: '', phone: '', address: '', registeredAt: '', baptizedAt: '', photo: 'assets/church-photo.jpg', photoFile: '', note: '' },
    { id: 'm07', no: 7, name: '신창목', rank: '전도사', group: 'staff', unit: '', dept: '교역자', role: '',
      birth: '', mobile: '', phone: '', address: '', registeredAt: '', baptizedAt: '', photo: 'assets/church-photo.jpg', photoFile: '', note: '' },

    /* ── 아래는 모두 가상 인물 (권사 12명이 되도록 넣어 둠) ── */
    { id: 'm08', no: 8, name: '이정숙', rank: '권사', group: 'member', unit: 'u1', dept: '장년부', role: '1셀 리더',
      birth: '1961-02-08', mobile: '010-0000-0008', phone: '', address: '서울 광진구 구의동 (가상 주소)',
      registeredAt: '2001-03-04', baptizedAt: '1985-04-21', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm09', no: 9, name: '박미경', rank: '권사', group: 'member', unit: 'u2', dept: '장년부', role: '2셀 리더',
      birth: '1963-07-19', mobile: '010-0000-0009', phone: '', address: '서울 광진구 자양동 (가상 주소)',
      registeredAt: '2002-08-04', baptizedAt: '1987-04-19', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm10', no: 10, name: '김혜숙', rank: '권사', group: 'member', unit: 'u3', dept: '장년부', role: '3셀 리더',
      birth: '1965-10-24', mobile: '010-0000-0010', phone: '', address: '서울 광진구 중곡동 (가상 주소)',
      registeredAt: '2003-11-02', baptizedAt: '1989-04-16', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm11', no: 11, name: '정영자', rank: '권사', group: 'member', unit: 'u4', dept: '장년부', role: '4셀 리더',
      birth: '1962-05-31', mobile: '010-0000-0011', phone: '', address: '서울 광진구 화양동 (가상 주소)',
      registeredAt: '2004-04-04', baptizedAt: '1986-04-20', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm12', no: 12, name: '최순희', rank: '권사', group: 'member', unit: 'u1', dept: '장년부', role: '기도부장',
      birth: '1959-01-11', mobile: '010-0000-0012', phone: '', address: '서울 광진구 구의동 (가상 주소)',
      registeredAt: '2006-01-08', baptizedAt: '1984-04-22', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm13', no: 13, name: '한명숙', rank: '권사', group: 'member', unit: 'u2', dept: '장년부', role: '봉사부장',
      birth: '1966-08-07', mobile: '010-0000-0013', phone: '', address: '서울 광진구 자양동 (가상 주소)',
      registeredAt: '2007-07-01', baptizedAt: '1988-04-17', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm14', no: 14, name: '서금자', rank: '권사', group: 'member', unit: 'u3', dept: '장년부', role: '성가대',
      birth: '1957-11-16', mobile: '010-0000-0014', phone: '', address: '서울 광진구 중곡동 (가상 주소)',
      registeredAt: '2008-02-03', baptizedAt: '1982-04-18', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm15', no: 15, name: '문옥련', rank: '권사', group: 'member', unit: 'u4', dept: '장년부', role: '구제부',
      birth: '1960-03-09', mobile: '010-0000-0015', phone: '', address: '서울 광진구 화양동 (가상 주소)',
      registeredAt: '2009-05-03', baptizedAt: '1983-04-17', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm16', no: 16, name: '윤말순', rank: '권사', group: 'member', unit: 'u1', dept: '장년부', role: '권찰',
      birth: '1955-06-22', mobile: '010-0000-0016', phone: '', address: '서울 광진구 구의동 (가상 주소)',
      registeredAt: '2010-09-05', baptizedAt: '1980-04-20', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm17', no: 17, name: '조은희', rank: '권사', group: 'member', unit: 'u2', dept: '장년부', role: '권찰',
      birth: '1968-12-03', mobile: '010-0000-0017', phone: '', address: '서울 광진구 자양동 (가상 주소)',
      registeredAt: '2011-03-06', baptizedAt: '1990-04-15', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm18', no: 18, name: '배정임', rank: '권사', group: 'member', unit: 'u3', dept: '장년부', role: '권찰',
      birth: '1958-09-27', mobile: '010-0000-0018', phone: '', address: '서울 광진구 중곡동 (가상 주소)',
      registeredAt: '2012-11-04', baptizedAt: '1981-04-19', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },

    { id: 'm19', no: 19, name: '오현석', rank: '안수집사', group: 'member', unit: 'u2', dept: '장년부', role: '총무',
      birth: '1968-03-14', mobile: '010-0000-0019', phone: '', address: '서울 광진구 자양동 (가상 주소)',
      registeredAt: '2002-03-03', baptizedAt: '1992-04-19', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm20', no: 20, name: '임지훈', rank: '안수집사', group: 'member', unit: 'u3', dept: '장년부', role: '재정부장',
      birth: '1971-07-02', mobile: '010-0000-0020', phone: '', address: '서울 광진구 중곡동 (가상 주소)',
      registeredAt: '2005-09-04', baptizedAt: '1994-04-17', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm21', no: 21, name: '신동욱', rank: '안수집사', group: 'member', unit: 'u2', dept: '장년부', role: '교육부장',
      birth: '1969-11-21', mobile: '010-0000-0021', phone: '', address: '서울 광진구 자양동 (가상 주소)',
      registeredAt: '2008-06-08', baptizedAt: '1991-04-21', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm22', no: 22, name: '유진우', rank: '안수집사', group: 'member', unit: 'u3', dept: '청년부', role: '찬양부장',
      birth: '1984-05-09', mobile: '010-0000-0022', phone: '', address: '서울 광진구 중곡동 (가상 주소)',
      registeredAt: '2016-07-03', baptizedAt: '2004-04-18', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },

    { id: 'm23', no: 23, name: '조성민', rank: '집사', group: 'member', unit: 'u4', dept: '청년부', role: '청년부 총무',
      birth: '1988-08-26', mobile: '010-0000-0023', phone: '', address: '서울 광진구 화양동 (가상 주소)',
      registeredAt: '2018-05-06', baptizedAt: '2007-04-15', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm24', no: 24, name: '최우성', rank: '집사', group: 'member', unit: 'u1', dept: '장년부', role: '주차안내',
      birth: '1972-04-17', mobile: '010-0000-0024', phone: '', address: '서울 광진구 구의동 (가상 주소)',
      registeredAt: '2004-10-03', baptizedAt: '1996-04-21', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm25', no: 25, name: '배준호', rank: '집사', group: 'member', unit: 'u1', dept: '장년부', role: '안내팀',
      birth: '1975-12-12', mobile: '010-0000-0025', phone: '', address: '서울 광진구 구의동 (가상 주소)',
      registeredAt: '2009-11-01', baptizedAt: '1993-04-18', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm26', no: 26, name: '문서현', rank: '집사', group: 'member', unit: 'u2', dept: '중고등부', role: '중고등부 교사',
      birth: '1985-06-28', mobile: '010-0000-0026', phone: '', address: '서울 광진구 자양동 (가상 주소)',
      registeredAt: '2019-09-01', baptizedAt: '2005-04-17', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm27', no: 27, name: '하태민', rank: '집사', group: 'member', unit: 'u1', dept: '주일학교', role: '주일학교 교사',
      birth: '1989-03-05', mobile: '010-0000-0027', phone: '', address: '서울 광진구 구의동 (가상 주소)',
      registeredAt: '2021-02-07', baptizedAt: '2008-04-20', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm28', no: 28, name: '김지은', rank: '집사', group: 'member', unit: 'u3', dept: '주일학교', role: '주일학교 교사',
      birth: '1990-11-02', mobile: '010-0000-0028', phone: '', address: '서울 광진구 중곡동 (가상 주소)',
      registeredAt: '2015-03-01', baptizedAt: '2006-04-16', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm29', no: 29, name: '정하늘', rank: '집사', group: 'member', unit: 'u1', dept: '주일학교', role: '주일학교 교사',
      birth: '1992-06-06', mobile: '010-0000-0029', phone: '', address: '서울 광진구 구의동 (가상 주소)',
      registeredAt: '2021-06-06', baptizedAt: '2012-04-15', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm30', no: 30, name: '오미란', rank: '집사', group: 'member', unit: 'u3', dept: '장년부', role: '성가대',
      birth: '1978-12-19', mobile: '010-0000-0030', phone: '', address: '서울 광진구 중곡동 (가상 주소)',
      registeredAt: '2012-12-02', baptizedAt: '1999-04-18', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm31', no: 31, name: '김상철', rank: '집사', group: 'member', unit: 'u4', dept: '장년부', role: '방송실',
      birth: '1974-02-15', mobile: '010-0000-0031', phone: '', address: '서울 광진구 화양동 (가상 주소)',
      registeredAt: '2013-04-07', baptizedAt: '1995-04-16', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },

    { id: 'm32', no: 32, name: '김도훈', rank: '성년', group: 'member', unit: 'u1', dept: '청년부', role: '새신자팀',
      birth: '1996-09-03', mobile: '010-0000-0032', phone: '', address: '서울 광진구 구의동 (가상 주소)',
      registeredAt: '2017-04-02', baptizedAt: '2010-04-18', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm33', no: 33, name: '임지원', rank: '성년', group: 'member', unit: 'u4', dept: '청년부', role: '새가족팀',
      birth: '1999-03-22', mobile: '010-0000-0033', phone: '', address: '서울 광진구 화양동 (가상 주소)',
      registeredAt: '2023-03-05', baptizedAt: '2013-04-21', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm34', no: 34, name: '조현우', rank: '성년', group: 'member', unit: 'u3', dept: '청년부', role: '미디어팀',
      birth: '1997-11-08', mobile: '010-0000-0034', phone: '', address: '서울 광진구 중곡동 (가상 주소)',
      registeredAt: '2020-08-02', baptizedAt: '2009-04-19', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },

    { id: 'm35', no: 35, name: '강민재', rank: '학생', group: 'member', unit: 'u4', dept: '청년부', role: '미디어팀',
      birth: '2001-01-30', mobile: '010-0000-0035', phone: '', address: '서울 광진구 화양동 (가상 주소)',
      registeredAt: '2020-08-02', baptizedAt: '2009-04-19', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm36', no: 36, name: '이지연', rank: '학생', group: 'member', unit: 'u4', dept: '청년부', role: '청년부 회계',
      birth: '2002-09-14', mobile: '010-0000-0036', phone: '', address: '서울 광진구 화양동 (가상 주소)',
      registeredAt: '2020-01-05', baptizedAt: '2011-04-17', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm37', no: 37, name: '박세영', rank: '학생', group: 'member', unit: 'u2', dept: '중고등부', role: '',
      birth: '2008-04-02', mobile: '010-0000-0037', phone: '', address: '서울 광진구 자양동 (가상 주소)',
      registeredAt: '2022-05-01', baptizedAt: '2019-04-21', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm38', no: 38, name: '한지민', rank: '학생', group: 'member', unit: 'u1', dept: '중고등부', role: '',
      birth: '2009-07-21', mobile: '010-0000-0038', phone: '', address: '서울 광진구 구의동 (가상 주소)',
      registeredAt: '2023-09-03', baptizedAt: '2020-04-19', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },

    { id: 'm39', no: 39, name: '이수진', rank: '간사', group: 'member', unit: 'u2', dept: '중고등부', role: '중고등부 교사',
      birth: '1993-04-25', mobile: '010-0000-0039', phone: '', address: '서울 광진구 자양동 (가상 주소)',
      registeredAt: '2014-09-07', baptizedAt: '2007-04-15', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' },
    { id: 'm40', no: 40, name: '최나영', rank: '간사', group: 'member', unit: 'u3', dept: '주일학교', role: '주일학교 교사',
      birth: '1995-08-13', mobile: '010-0000-0040', phone: '', address: '서울 광진구 중곡동 (가상 주소)',
      registeredAt: '2016-02-07', baptizedAt: '2008-04-20', photo: 'assets/church-photo.jpg', photoFile: '', note: '가상 인물' }
  ]
};
