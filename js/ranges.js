// 내 건강수첩 — 항목 정의, 판정 구간, 출처
// 수치를 고칠 때는 이 파일만 고친다.
// 구간(bands)은 작은 값부터 적고, lt는 "이 값 미만"이라는 뜻이다.

// 심한 정도 순서(여러 값 가운데 가장 나쁜 것을 고를 때 쓴다)
export const SEVERITY = ['none', 'ok', 'watch', 'low', 'caution', 'high', 'danger'];

// 색만으로 구분하지 않도록 단계마다 기호와 낱말을 함께 쓴다
export const LEVELS = {
  low:     { icon: '↓', word: '낮음' },
  ok:      { icon: '✓', word: '정상' },
  watch:   { icon: '•', word: '주의' },
  caution: { icon: '!', word: '경계' },
  high:    { icon: '↑', word: '높음' },
  danger:  { icon: '‼', word: '위험' },
  none:    { icon: '–', word: '판정 없음' },
};

export const DISCLAIMER = '일반 성인 기준 참고값이며 진단이 아닙니다. 수치가 반복해서 범위를 벗어나면 진료를 받으세요.';

export const ALERTS = {
  bpCrisis: '혈압이 매우 높습니다(180/120 이상). 5분 쉬고 다시 재 보세요. 가슴 통증, 숨참, 심한 두통, 시야 이상, 팔다리 힘 빠짐이 함께 있으면 바로 119에 연락하거나 응급실로 가세요.',
  hypo: '저혈당 범위입니다. 의식이 있으면 당분 15g(주스 175mL, 사탕 3~4개, 설탕·꿀 한 큰술)을 먹고 15분 쉰 뒤 다시 재세요. 스스로 먹기 어렵거나 의식이 흐리면 119에 연락하세요.',
  spo2: '산소포화도가 90% 미만입니다. 손을 따뜻하게 하고 다시 재도 낮으면 진료를 받으세요. 숨이 많이 차면 119에 연락하세요.',
};

// ── 출처 ─────────────────────────────────────────────────────────────
export const SOURCES = {
  ksh:   { text: '대한고혈압학회 2022 고혈압 진료지침 (질병관리청 국가건강정보포털 게재)', url: 'https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=6765' },
  lowbp: { text: '저혈압: 서울아산병원 질환백과 (진료지침에 정해진 기준은 없고 통상 쓰는 값)', url: 'https://www.amc.seoul.kr/asan/healthinfo/disease/diseaseDetail.do?contentId=32144' },
  kda:   { text: '대한당뇨병학회 당뇨병 진료지침 · 질병관리청 당뇨병 진단기준', url: '' },
  hypo:  { text: '저혈당 대처: 서울아산병원 당뇨병센터', url: 'https://www.amc.seoul.kr/asan/depts/dm/K/content.do?menuId=5103' },
  kosso: { text: '대한비만학회 비만 진료지침 (체질량지수 · 허리둘레)', url: '' },
  ksola: { text: '한국지질·동맥경화학회 이상지질혈증 진료지침 5판(2022) 분류표 (국민건강보험공단 건강iN 게재)', url: 'https://www.nhis.or.kr/magazin/176/html/sub4.html' },
  vital: { text: '성인 정상 활력징후 일반 기준 (안정 시 맥박 60–100회/분)', url: 'https://healthy.kaiserpermanente.org/health-wellness/health-encyclopedia/he.Normal-Vital-Signs-for-Adults.acp1895' },
  spo2:  { text: '산소포화도: 95% 이상 정상, 90% 미만이면 병원 확인 (병원 건강정보)', url: '' },
  temp:  { text: '체온: MSD 매뉴얼 「성인에서의 열」 등 — 기관·측정 부위마다 달라 참고값', url: 'https://www.msdmanuals.com/ko/home/감염/감염성-질환의-생물학/성인에서의-열' },
  nsf:   { text: '미국수면재단(National Sleep Foundation) 권장 수면 시간', url: 'https://www.thensf.org/sleep-duration' },
  pa:    { text: '보건복지부 「한국인을 위한 신체활동 지침」', url: '' },
  water: { text: '2020 한국인 영양소 섭취기준 (성별·나이별 충분섭취량이 다름)', url: '' },
  mounjaro:   { text: '마운자로(터제파타이드) 미국 허가사항: 반감기 약 5일 · 최고 농도 도달 8~72시간 · 주사 부위', url: 'https://uspl.lilly.com/mounjaro/mounjaro.html' },
  mounjaroKr: { text: '한국릴리 마운자로 안내: 용량 올리는 방법 · 투여를 잊은 경우', url: 'https://www.lilly.com/kr/our-medicines/mounjaro-faq' },
  wegovy:     { text: '위고비(세마글루티드) 미국 허가사항: 반감기 약 1주 · 최고 농도 도달 1~3일 · 용량 단계 · 놓친 투여 · 주사 부위', url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ee06186f-2aa3-4990-a760-757579d8f77b' },
};

// ── 혈압 (대한고혈압학회 2022) ──────────────────────────────────────
// 색 막대 순서(낮은 쪽 → 높은 쪽)
export const BP_CLASSES = [
  { key: 'low',    label: '저혈압 범위',   level: 'low',     sys: '90 미만',  op: '또는',   dia: '60 미만', ref: true },
  { key: 'normal', label: '정상혈압',      level: 'ok',      sys: '120 미만', op: '그리고', dia: '80 미만' },
  { key: 'elev',   label: '주의혈압',      level: 'watch',   sys: '120–129',  op: '그리고', dia: '80 미만' },
  { key: 'pre',    label: '고혈압 전단계', level: 'caution', sys: '130–139',  op: '또는',   dia: '80–89' },
  { key: 'htn1',   label: '고혈압 1기',    level: 'high',    sys: '140–159',  op: '또는',   dia: '90–99' },
  { key: 'htn2',   label: '고혈압 2기',    level: 'danger',  sys: '160 이상', op: '또는',   dia: '100 이상' },
];
// 색 막대에서 표식 위치를 잡는 데 쓰는 단계별 수치 범위
export const BP_RANGE = {
  low:    { sys: [70, 90],   dia: [40, 60] },
  normal: { sys: [90, 120],  dia: [60, 80] },
  elev:   { sys: [120, 130], dia: [60, 80] },
  pre:    { sys: [130, 140], dia: [80, 90] },
  htn1:   { sys: [140, 160], dia: [90, 100] },
  htn2:   { sys: [160, 200], dia: [100, 120] },
};
export const BP = { homeSys: 135, homeDia: 85, crisisSys: 180, crisisDia: 120 };

// ── 혈당 (대한당뇨병학회) ────────────────────────────────────────────
const HYPO2 = { lt: 54, key: 'hypo2', label: '저혈당(54 미만)', level: 'danger' };
const HYPO1 = { lt: 70, key: 'hypo1', label: '저혈당', level: 'low' };
export const GLUCOSE = {
  fasting: { unit: 'mg/dL', step: 1, scale: [40, 180], bands: [
    HYPO2, HYPO1,
    { lt: 100, key: 'normal', label: '정상', level: 'ok' },
    { lt: 126, key: 'ifg', label: '공복혈당장애', level: 'caution', sub: '당뇨병 전단계' },
    { lt: Infinity, key: 'dm', label: '당뇨병 범위', level: 'high' },
  ] },
  post2h: { unit: 'mg/dL', step: 1, scale: [40, 260], bands: [
    HYPO2, HYPO1,
    { lt: 140, key: 'normal', label: '정상', level: 'ok' },
    { lt: 200, key: 'igt', label: '내당능장애 범위', level: 'caution', sub: '당뇨병 전단계' },
    { lt: Infinity, key: 'dm', label: '당뇨병 범위', level: 'high' },
  ] },
  other: { unit: 'mg/dL', step: 1, scale: [40, 260], bands: [
    HYPO2, HYPO1,
    { lt: 200, key: 'na', label: '판정 기준 없음', level: 'none' },
    { lt: Infinity, key: 'dm', label: '높음(200 이상)', level: 'high' },
  ] },
};

export const HBA1C = { unit: '%', step: 0.1, scale: [4, 9], bands: [
  { lt: 5.7, key: 'normal', label: '정상', level: 'ok' },
  { lt: 6.5, key: 'pre', label: '당뇨병 전단계', level: 'caution' },
  { lt: Infinity, key: 'dm', label: '당뇨병 범위', level: 'high' },
] };

// ── 체중(BMI)·허리둘레 (대한비만학회) ───────────────────────────────
export const BMI = { unit: 'kg/m²', step: 0.1, scale: [15, 40], bands: [
  { lt: 18.5, key: 'under', label: '저체중', level: 'low' },
  { lt: 23, key: 'normal', label: '정상', level: 'ok' },
  { lt: 25, key: 'pre', label: '비만 전단계', level: 'caution' },
  { lt: 30, key: 'ob1', label: '1단계 비만', level: 'high' },
  { lt: 35, key: 'ob2', label: '2단계 비만', level: 'danger' },
  { lt: Infinity, key: 'ob3', label: '3단계 비만', level: 'danger' },
] };
export const BMI_NORMAL = [18.5, 23]; // 18.5 이상 23 미만

export const WAIST = {
  M: { unit: 'cm', step: 0.5, scale: [60, 120], bands: [
    { lt: 90, key: 'normal', label: '정상', level: 'ok' },
    { lt: Infinity, key: 'abd', label: '복부비만', level: 'high' },
  ] },
  F: { unit: 'cm', step: 0.5, scale: [55, 115], bands: [
    { lt: 85, key: 'normal', label: '정상', level: 'ok' },
    { lt: Infinity, key: 'abd', label: '복부비만', level: 'high' },
  ] },
};

// ── 심박수·체온·산소포화도 ──────────────────────────────────────────
export const HR = { unit: '회/분', step: 1, scale: [40, 140], bands: [
  { lt: 60, key: 'slow', label: '느림(60 미만)', level: 'low' },
  { lt: 101, key: 'normal', label: '정상', level: 'ok' },
  { lt: Infinity, key: 'fast', label: '빠름(100 초과)', level: 'caution' },
] };

export const TEMP = { unit: '℃', step: 0.1, scale: [35, 40], ref: true, bands: [
  { lt: 36, key: 'low', label: '낮음', level: 'low' },
  { lt: 37.5, key: 'normal', label: '정상 범위', level: 'ok' },
  { lt: 38, key: 'mild', label: '미열', level: 'caution' },
  { lt: Infinity, key: 'fever', label: '발열', level: 'high' },
] };

export const SPO2 = { unit: '%', step: 1, scale: [85, 100], bands: [
  { lt: 90, key: 'verylow', label: '매우 낮음', level: 'danger' },
  { lt: 95, key: 'lowish', label: '낮음', level: 'caution' },
  { lt: Infinity, key: 'normal', label: '정상', level: 'ok' },
] };

// ── 콜레스테롤 (한국지질·동맥경화학회 5판) ──────────────────────────
export const LIPID_KEYS = ['tc', 'ldl', 'hdl', 'tg'];
export const LIPID = {
  tc: { name: '총콜레스테롤', short: '총콜레스테롤', unit: 'mg/dL', step: 1, scale: [100, 300], bands: [
    { lt: 200, key: 'opt', label: '적정', level: 'ok' },
    { lt: 240, key: 'border', label: '경계', level: 'caution' },
    { lt: Infinity, key: 'high', label: '높음', level: 'high' },
  ] },
  ldl: { name: 'LDL 콜레스테롤', short: 'LDL', unit: 'mg/dL', step: 1, scale: [40, 230], bands: [
    { lt: 100, key: 'opt', label: '적정', level: 'ok' },
    { lt: 130, key: 'normal', label: '정상', level: 'ok' },
    { lt: 160, key: 'border', label: '경계', level: 'caution' },
    { lt: 190, key: 'high', label: '높음', level: 'high' },
    { lt: Infinity, key: 'vhigh', label: '매우 높음', level: 'danger' },
  ] },
  hdl: { name: 'HDL 콜레스테롤', short: 'HDL', unit: 'mg/dL', step: 1, scale: [20, 100], bands: [
    { lt: 40, key: 'low', label: '낮음', level: 'high' },
    { lt: 60, key: 'mid', label: '보통', level: 'ok' },
    { lt: Infinity, key: 'good', label: '높음(좋음)', level: 'ok' },
  ] },
  tg: { name: '중성지방', short: '중성지방', unit: 'mg/dL', step: 1, scale: [50, 600], bands: [
    { lt: 150, key: 'opt', label: '적정', level: 'ok' },
    { lt: 200, key: 'border', label: '경계', level: 'caution' },
    { lt: 500, key: 'high', label: '높음', level: 'high' },
    { lt: Infinity, key: 'vhigh', label: '매우 높음', level: 'danger' },
  ] },
};

// ── 수면 (미국수면재단, 단위: 분) ───────────────────────────────────
export const SLEEP = {
  adult: { unit: '분', step: 10, scale: [240, 660], rec: '7–9시간', bands: [
    { lt: 420, key: 'short', label: '권장보다 짧음', level: 'caution', text: '7시간 미만' },
    { lt: 541, key: 'ok', label: '권장 범위', level: 'ok', text: '7–9시간' },
    { lt: Infinity, key: 'long', label: '권장보다 김', level: 'watch', text: '9시간 초과' },
  ] },
  senior: { unit: '분', step: 10, scale: [240, 660], rec: '7–8시간', bands: [
    { lt: 420, key: 'short', label: '권장보다 짧음', level: 'caution', text: '7시간 미만' },
    { lt: 481, key: 'ok', label: '권장 범위', level: 'ok', text: '7–8시간' },
    { lt: Infinity, key: 'long', label: '권장보다 김', level: 'watch', text: '8시간 초과' },
  ] },
};

// ── 생활 습관 목표 ──────────────────────────────────────────────────
export const EXERCISE = { weeklyMin: 150, weeklyMax: 300, strengthDays: 2 };
export const DEFAULT_GOALS = { steps: 7000, waterMl: 1000 };
export const DEFAULT_WATER_QUICK = [200, 300]; // 오늘 화면의 물 빠른 단추(mL)

// ── 알람 기본 시각 (알람 설정에서 바꾼다) ───────────────────────────
export const DEFAULT_ALARM_TIMES = { morning: '08:00', noon: '12:30', evening: '18:30', bed: '22:00' };

// ── 다이어트 주사 (주 1회 맞는 주사) ────────────────────────────────
// halfLifeH(반감기)·tmaxText(최고 농도 도달 시간)는 제품 허가사항에 적힌 값이다.
// peakH는 「예상 체내 용량」 그래프를 그리려고 그 범위 안에서 고른 가정값이다.
export const SHOT_DRUGS = [
  { id: 'mounjaro', name: '마운자로', generic: '터제파타이드', doses: [2.5, 5, 7.5, 10, 12.5, 15], intervalDays: 7,
    halfLifeH: 120, halfLifeText: '약 5일', tmaxText: '8~72시간', peakH: 24, peakText: '하루쯤',
    sources: ['mounjaro', 'mounjaroKr'],
    schedule: '주 1회, 같은 요일에 맞습니다. 시작 용량은 2.5mg(4주)이고 그 뒤 5mg으로 올립니다. 더 올릴 때는 지금 용량을 4주 이상 맞은 뒤 2.5mg씩 올리며 최대 15mg입니다.',
    missed: '맞는 날을 놓쳤으면 4일(96시간) 안에는 가능한 한 빨리 맞고, 4일이 넘었으면 건너뛰고 다음 정해진 날에 맞습니다.',
    extra: ['맞는 요일을 바꿀 때는 두 주사 사이를 3일(72시간) 이상 띄웁니다.'] },
  { id: 'wegovy', name: '위고비', generic: '세마글루티드', doses: [0.25, 0.5, 1, 1.7, 2.4], intervalDays: 7,
    halfLifeH: 168, halfLifeText: '약 1주', tmaxText: '1~3일', peakH: 48, peakText: '이틀쯤',
    sources: ['wegovy'],
    schedule: '주 1회, 같은 요일에 맞습니다. 0.25mg(1~4주) → 0.5mg(5~8주) → 1mg(9~12주) → 1.7mg(13~16주) 순서로 올리고, 유지 용량은 1.7mg 또는 2.4mg입니다.',
    missed: '맞는 날을 놓쳤으면, 다음 정해진 날까지 2일 넘게 남았을 때는 가능한 한 빨리 맞고 2일이 안 남았을 때는 건너뜁니다. 두 번 이상 연달아 놓쳤으면 용량을 처방받은 곳과 상의하세요.',
    extra: [] },
];
export const SHOT_COMMON_NOTES = [
  '주사 부위는 배, 허벅지, 위팔입니다. 맞을 때마다 부위를 바꿉니다. (마운자로의 위팔 뒤쪽은 다른 사람이 놓아 줄 때)',
  '용량과 맞는 날은 처방받은 병원·약국의 안내가 우선입니다.',
];

// 그림은 거울처럼 본다: 그림 왼쪽이 내 왼쪽. x·y는 몸 그림(40×56) 안의 점 위치.
export const SHOT_SITES = [
  { id: 'abd-lu', label: '복부 - 왼쪽 위', x: 16.2, y: 21.5 },
  { id: 'abd-ll', label: '복부 - 왼쪽 아래', x: 16.2, y: 29 },
  { id: 'abd-ru', label: '복부 - 오른쪽 위', x: 23.8, y: 21.5 },
  { id: 'abd-rl', label: '복부 - 오른쪽 아래', x: 23.8, y: 29 },
  { id: 'thigh-l', label: '왼쪽 허벅지', x: 14.6, y: 41 },
  { id: 'thigh-r', label: '오른쪽 허벅지', x: 25.4, y: 41 },
  { id: 'arm-l', label: '왼팔 위', x: 8.6, y: 21 },
  { id: 'arm-r', label: '오른팔 위', x: 31.4, y: 21 },
];

// 주사 뒤 겪은 증상 기록에 쓰는 보기
export const SIDE_EFFECTS = [
  ['nausea', '메스꺼움'], ['vomit', '구토'], ['diarrhea', '설사'], ['constipation', '변비'], ['pain', '복통'],
  ['bloat', '소화불량·더부룩함'], ['reflux', '속쓰림·역류'], ['appetite', '식욕 저하'], ['fatigue', '피로'],
  ['headache', '두통'], ['dizzy', '어지러움'], ['site', '주사 부위 반응'], ['hair', '탈모'], ['other', '기타'],
];
export const EFFECT_LEVELS = [[1, '가벼움', 'watch'], [2, '보통', 'caution'], [3, '심함', 'danger']];
export const EFFECT_NOTE = '증상이 심하거나 오래가면 처방받은 병원에 알리세요. 심한 복통이 계속되거나 구토가 멈추지 않으면 바로 진료를 받으세요.';

// ── 항목 목록 (입력 화면·기록·통계가 모두 이 순서를 따른다) ─────────
export const METRICS = [
  { id: 'bp', name: '혈압', unit: 'mmHg', group: 'measure', input: 'wheel',
    fields: [
      { key: 'sys', label: '수축기', unit: 'mmHg', min: 60, max: 260, step: 1, def: 115 },
      { key: 'dia', label: '이완기', unit: 'mmHg', min: 30, max: 160, step: 1, def: 75 },
      { key: 'pulse', label: '맥박', unit: '회/분', min: 30, max: 220, step: 1, def: 70, optional: true },
    ],
    tags: [['morning', '아침'], ['evening', '저녁'], ['other', '기타']],
    sources: ['ksh', 'lowbp'],
    notes: [
      '집에서 잰 혈압은 135/85 이상이면 고혈압 범위로 봅니다.',
      '아침(일어나서 1시간 안, 식사·약 먹기 전)과 저녁(잠자기 전)에 1~2분 쉰 뒤 앉아서 두 번 이상 재는 방법을 권합니다.',
      '저혈압은 진료지침에 정해진 기준이 없어 통상 쓰는 값(90/60 미만)을 참고로 표시합니다.',
    ] },
  { id: 'glucose', name: '혈당', unit: 'mg/dL', group: 'measure', input: 'wheel',
    fields: [{ key: 'mgdl', label: '혈당', unit: 'mg/dL', min: 20, max: 600, step: 1, def: 100 }],
    tags: [['fasting', '공복'], ['post2h', '식후 2시간'], ['other', '그 외 시간']], tagRequired: true,
    sources: ['kda', 'hypo'],
    notes: [
      '당뇨병 진단은 병원 검사로 합니다. 집에서 쓰는 혈당측정기 수치로는 진단하지 않습니다.',
      '공복은 8시간 이상 아무것도 먹지 않은 상태입니다. 식후 2시간 기준(140·200)은 병원 당부하검사 기준을 참고로 적용했습니다.',
      '저혈당은 70 미만이고, 54 미만이면 더 주의가 필요한 단계입니다.',
    ] },
  { id: 'weight', name: '체중', unit: 'kg', group: 'measure', input: 'wheel',
    fields: [{ key: 'kg', label: '체중', unit: 'kg', min: 20, max: 250, step: 0.1, def: 65 }],
    sources: ['kosso'],
    notes: ['체질량지수(BMI) = 체중(kg) ÷ 키(m)². 정상은 18.5 이상 23 미만입니다.', '근육량과 나이에 따라 달리 볼 수 있습니다.'] },
  { id: 'waist', name: '허리둘레', unit: 'cm', group: 'measure', input: 'wheel',
    fields: [{ key: 'cm', label: '허리둘레', unit: 'cm', min: 40, max: 200, step: 0.5, def: 80 }],
    sources: ['kosso'],
    notes: ['복부비만 기준은 남자 90cm 이상, 여자 85cm 이상입니다.'] },
  { id: 'hr', name: '심박수', unit: '회/분', group: 'measure', input: 'wheel',
    fields: [{ key: 'bpm', label: '심박수', unit: '회/분', min: 30, max: 220, step: 1, def: 70 }],
    sources: ['vital'],
    notes: ['5분 이상 쉰 뒤 잰 값(안정 시)을 기준으로 합니다.', '운동을 꾸준히 하는 사람은 60 미만이어도 정상일 수 있습니다.'] },
  { id: 'temp', name: '체온', unit: '℃', group: 'measure', input: 'wheel',
    fields: [{ key: 'c', label: '체온', unit: '℃', min: 34, max: 42, step: 0.1, def: 36.5 }],
    sources: ['temp'],
    notes: ['체온은 측정 부위·시간·사람에 따라 달라서 참고값입니다. 평소 자신의 체온과 비교하세요.'] },
  { id: 'spo2', name: '산소포화도', unit: '%', group: 'measure', input: 'wheel',
    fields: [{ key: 'pct', label: '산소포화도', unit: '%', min: 70, max: 100, step: 1, def: 98 }],
    sources: ['spo2'],
    notes: ['손이 차거나 매니큐어가 있으면 낮게 나올 수 있습니다.'] },
  { id: 'lipid', name: '콜레스테롤', unit: 'mg/dL', group: 'measure', input: 'number',
    fields: [
      { key: 'tc', label: '총콜레스테롤', unit: 'mg/dL', min: 50, max: 600, step: 1, optional: true },
      { key: 'ldl', label: 'LDL', unit: 'mg/dL', min: 10, max: 500, step: 1, optional: true },
      { key: 'hdl', label: 'HDL', unit: 'mg/dL', min: 5, max: 200, step: 1, optional: true },
      { key: 'tg', label: '중성지방', unit: 'mg/dL', min: 10, max: 3000, step: 1, optional: true },
    ],
    sources: ['ksola'],
    notes: [
      '학회 표에는 HDL이 낮음(40 미만)과 높음(60 이상)만 있습니다. HDL은 높을수록 좋습니다.',
      '치료 목표는 심혈관 위험도에 따라 달라지므로 의사와 상의하세요.',
      '2026년 개정 지침은 위험군별 치료 목표를 바꾼 것으로 보도됐으며, 이 표의 분류는 5판(2022) 기준입니다.',
    ] },
  { id: 'hba1c', name: '당화혈색소', unit: '%', group: 'measure', input: 'wheel',
    fields: [{ key: 'pct', label: '당화혈색소', unit: '%', min: 3, max: 15, step: 0.1, def: 5.5 }],
    sources: ['kda'],
    notes: ['최근 2~3개월의 평균 혈당을 보여 주는 검사 수치입니다.'] },
  { id: 'steps', name: '걸음 수', unit: '보', group: 'habit', input: 'number',
    fields: [{ key: 'count', label: '걸음 수', unit: '보', min: 0, max: 100000, step: 1 }],
    sources: [],
    notes: [
      '걸음 수는 공식 정상 기준이 없어서 직접 정한 목표와 비교합니다.',
      '웹앱은 폰에 들어 있는 만보기 센서 값을 읽을 수 없습니다. 「오늘」 화면의 「측정」은 화면이 켜져 있는 동안 폰의 움직임으로 걸음을 셉니다.',
    ] },
  { id: 'water', name: '물', unit: 'mL', group: 'habit', input: 'number',
    fields: [{ key: 'ml', label: '마신 양', unit: 'mL', min: 10, max: 3000, step: 10 }],
    sources: ['water'],
    notes: [
      '필요한 수분량은 성별·나이·활동량에 따라 달라서 직접 정한 목표와 비교합니다.',
      '신장·심장 질환으로 수분을 제한해야 하는 분은 의사 지시를 따르세요.',
    ] },
  { id: 'sleep', name: '수면', unit: '', group: 'habit', input: 'wheel',
    fields: [
      { key: 'h', label: '시간', unit: '시간', min: 0, max: 16, step: 1, def: 7 },
      { key: 'm', label: '분', unit: '분', min: 0, max: 50, step: 10, def: 0 },
    ],
    sources: ['nsf'],
    notes: ['권장 수면 시간은 성인 7–9시간, 65세 이상 7–8시간입니다.', '개인차가 있어서 6~10시간도 적절할 수 있습니다.'] },
  { id: 'exercise', name: '운동', unit: '분', group: 'habit', input: 'wheel',
    fields: [{ key: 'min', label: '운동 시간', unit: '분', min: 5, max: 300, step: 5, def: 30 }],
    tags: [['mod', '중강도 유산소'], ['vig', '고강도 유산소'], ['strength', '근력']], tagRequired: true,
    sources: ['pa'],
    notes: [
      '권장: 중강도 유산소 주 150–300분(또는 고강도 75–150분)과 근력 운동 주 2일 이상. 65세 이상은 균형 운동 주 3일을 더합니다.',
      '중강도는 숨이 조금 차지만 대화할 수 있는 정도(빠르게 걷기), 고강도는 대화가 어려운 정도(달리기)입니다. 고강도 1분은 중강도 2분으로 계산합니다.',
    ] },
];

export const METRIC = Object.fromEntries(METRICS.map((m) => [m.id, m]));
export const TYPE_IDS = METRICS.map((m) => m.id);

export function tagLabel(type, tag) {
  const m = METRIC[type];
  const found = m && m.tags && m.tags.find(([k]) => k === tag);
  return found ? found[1] : '';
}
