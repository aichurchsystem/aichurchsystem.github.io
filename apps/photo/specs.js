// 사진 규격 정의 — mm / 픽셀(300dpi) / 얼굴 크기·눈높이 기준
// 근거: 외교부 여권안내(passport.go.kr) "여권사진 규격" — 3.5×4.5cm, 머리길이(정수리~턱) 3.2~3.6cm, 413×531px, 300dpi 권장
//       경찰청 운전면허증 사진 규격(도로교통법 시행규칙 제57조) — 여권 규격과 동일(3.5×4.5cm, 머리 3.2~3.6cm)
//       주민등록증·반명함 3×4cm, 미국 비자 2×2in(5×5cm, 머리 1~1 3/8in)
// headRatio: 정수리~턱 길이 / 사진 세로
// eyeLine  : 사진 위에서부터 눈높이까지 / 사진 세로
export const SPECS = [
  {
    id: 'id', name: '증명사진', short: '증명',
    wmm: 35, hmm: 45, pw: 413, ph: 531,
    headRatio: 0.75, eyeLine: 0.485, topMargin: 0.08,
    note: '3.5×4.5cm · 정수리~턱 3.2~3.6cm',
    basis: '여권·증명 공통 기준(머리 71~80%)'
  },
  {
    id: 'passport', name: '여권사진', short: '여권',
    wmm: 35, hmm: 45, pw: 413, ph: 531,
    headRatio: 0.75, eyeLine: 0.485, topMargin: 0.08,
    note: '3.5×4.5cm · 머리 3.2~3.6cm · 흰 배경',
    basis: '외교부 여권사진 규격'
  },
  {
    id: 'driver', name: '운전면허증', short: '운전면허',
    wmm: 35, hmm: 45, pw: 413, ph: 531,
    headRatio: 0.75, eyeLine: 0.485, topMargin: 0.08,
    note: '3.5×4.5cm · 머리 3.2~3.6cm',
    basis: '경찰청 운전면허증 사진 규격(여권과 동일)'
  },
  {
    id: 'resident', name: '주민등록증', short: '주민등록',
    wmm: 30, hmm: 40, pw: 354, ph: 472,
    headRatio: 0.70, eyeLine: 0.46, topMargin: 0.10,
    note: '3×4cm(반명함 크기)',
    basis: '3×4cm 반명함 기준'
  },
  {
    id: 'half', name: '반명함', short: '반명함',
    wmm: 30, hmm: 40, pw: 354, ph: 472,
    headRatio: 0.70, eyeLine: 0.45, topMargin: 0.10,
    note: '3×4cm',
    basis: '3×4cm 반명함 기준'
  },
  {
    id: 'usvisa', name: '미국 비자', short: '미국비자',
    wmm: 50, hmm: 50, pw: 600, ph: 600,
    headRatio: 0.60, eyeLine: 0.42, topMargin: 0.10,
    note: '2×2in(5×5cm) · 머리 2.5~3.5cm',
    basis: 'US State Dept. 2×2in, 머리 1~1 3/8in'
  },
  {
    id: 'custom', name: '직접 입력', short: '직접',
    wmm: 35, hmm: 45, pw: 0, ph: 0,
    headRatio: 0.74, eyeLine: 0.47, topMargin: 0.09,
    note: '사원증·교역자증 등',
    basis: '사용자 지정'
  }
];

export function specById(id) {
  return SPECS.find(s => s.id === id) || SPECS[0];
}

// mm → px (300dpi): px = mm / 25.4 * 300
export function mmToPx(mm) {
  return Math.round(mm / 25.4 * 300);
}

export function applyCustomSize(spec, wmm, hmm) {
  const s = { ...spec, wmm, hmm, pw: mmToPx(wmm), ph: mmToPx(hmm) };
  return s;
}
