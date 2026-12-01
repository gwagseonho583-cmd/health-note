// 설정 화면: 내 정보 · 목표 · 건강 관리 메뉴 · 화면 · 백업 · 앱 안내
import { DISCLAIMER } from '../ranges.js';
import { normalWeightRange } from '../classify.js';
import * as db from '../db.js';
import { h, toast, icon, chips, confirmSheet, openSheet, applyUi } from '../ui.js';
import { field, numInput } from '../forms.js';
import { buildBackup, buildCSV, backupName, csvName, downloadBlob, canShareFile, shareFile } from '../backup.js';
import { refresh } from '../nav.js';

const APP_VERSION = '1.1.0';

function profileCard() {
  const p = { sex: '', birthYear: null, heightCm: null, ...db.profile() };
  const info = h('p', { class: 'muted small' });
  function drawInfo() {
    const r = normalWeightRange(p.heightCm);
    info.textContent = r ? `정상 체중 범위: ${r[0].toFixed(1)}–${r[1].toFixed(1)}kg` : '키를 넣으면 정상 체중 범위를 계산합니다.';
  }
  const save = async () => { await db.setSetting('profile', p); drawInfo(); toast('저장했습니다'); };
  const sexRow = chips([['M', '남자'], ['F', '여자'], ['', '선택 안 함']], p.sex, (v) => { p.sex = v; sexRow.select(v); save(); }, { label: '성별' });
  drawInfo();
  return h('section', { class: 'card' },
    h('h2', { text: '내 정보' }),
    h('p', { class: 'muted small', text: '정상 체중·허리둘레·수면 권장 시간을 계산하는 데만 씁니다.' }),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '성별' }), sexRow),
    field('태어난 해', numInput(p.birthYear, { min: 1900, max: new Date().getFullYear(), placeholder: '예: 1960' }, (v) => { p.birthYear = v; save(); })),
    field('키 (cm)', numInput(p.heightCm, { min: 80, max: 250, step: 0.1, placeholder: '예: 165' }, (v) => { p.heightCm = v; save(); })),
    info);
}

function goalsCard() {
  const g = db.goals();
  const t = { bp: { ...(db.targets().bp || {}) }, glucose: { ...(db.targets().glucose || {}) } };
  const saveGoals = async () => { await db.setSetting('goals', g); toast('저장했습니다'); };
  // 오늘 화면의 물 빠른 단추 두 개(+200, +300 같은 것)
  const quick = [...db.waterQuick()];
  while (quick.length < 2) quick.push(quick.length ? quick[0] + 100 : 200);
  const saveQuick = async () => { await db.setSetting('water', { quick: quick.filter((x) => x != null) }); toast('저장했습니다'); };
  const saveTargets = async () => {
    const out = {};
    if (t.bp.sys && t.bp.dia) out.bp = { sys: t.bp.sys, dia: t.bp.dia };
    if (t.glucose.fastingMax || t.glucose.post2hMax) out.glucose = { ...t.glucose };
    await db.setSetting('targets', out);
    toast(t.bp.sys && !t.bp.dia || !t.bp.sys && t.bp.dia ? '혈압 목표는 두 값을 모두 넣어야 적용됩니다' : '저장했습니다');
  };
  return h('section', { class: 'card' },
    h('h2', { text: '내 목표' }),
    field('하루 걸음 수 목표 (보)', numInput(g.steps, { min: 100, max: 100000 }, (v) => { g.steps = v || 7000; saveGoals(); })),
    field('하루 물 목표 (mL)', numInput(g.waterMl, { min: 100, max: 5000 }, (v) => { g.waterMl = v || 1000; saveGoals(); })),
    h('div', { class: 'field' },
      h('span', { class: 'field-label', text: '물 빠른 단추 (mL)' }),
      h('div', { class: 'field-pair' },
        numInput(quick[0], { min: 10, max: 3000, placeholder: '예: 200' }, (v) => { quick[0] = v; saveQuick(); }),
        numInput(quick[1], { min: 10, max: 3000, placeholder: '예: 300' }, (v) => { quick[1] = v; saveQuick(); })),
      h('span', { class: 'field-hint', text: '자주 마시는 컵·병의 양을 넣어 두면 「오늘」 화면에서 한 번에 더합니다. 다른 양은 「직접」으로 넣습니다.' })),
    h('div', { class: 'field' },
      h('span', { class: 'field-label', text: '혈압 목표 (선택)' }),
      h('div', { class: 'field-pair' },
        numInput(t.bp.sys ?? null, { min: 90, max: 200, placeholder: '수축기' }, (v) => { t.bp.sys = v; saveTargets(); }),
        h('span', { text: '/' }),
        numInput(t.bp.dia ?? null, { min: 50, max: 130, placeholder: '이완기' }, (v) => { t.bp.dia = v; saveTargets(); }),
        h('span', { text: '미만' }))),
    h('div', { class: 'field' },
      h('span', { class: 'field-label', text: '혈당 목표 (선택)' }),
      h('div', { class: 'field-pair' },
        h('span', { text: '공복' }),
        numInput(t.glucose.fastingMax ?? null, { min: 70, max: 300, placeholder: '예: 130' }, (v) => { t.glucose.fastingMax = v; saveTargets(); }),
        h('span', { text: '이하' })),
      h('div', { class: 'field-pair' },
        h('span', { text: '식후 2시간' }),
        numInput(t.glucose.post2hMax ?? null, { min: 70, max: 400, placeholder: '예: 180' }, (v) => { t.glucose.post2hMax = v; saveTargets(); }),
        h('span', { text: '이하' }))),
    h('p', { class: 'muted small', text: '의사가 정해 준 목표가 있을 때만 넣으세요. 넣으면 판정 옆에 「내 목표」 달성 여부를 함께 보여 줍니다. 비워 두면 일반 기준만 씁니다.' }));
}

function linksCard() {
  const row = (href, ic, title, sub) => h('a', { class: 'item-row', href },
    h('span', { class: 'item-ic' }, icon(ic, 20)),
    h('span', { class: 'item-main' }, h('strong', { text: title }), h('span', { class: 'muted', text: sub })),
    icon('next', 18));
  const lay = db.layout();
  const hidden = lay.items.filter((x) => !x.shown).length;
  const alarm = db.alarmPrefs();
  return h('section', { class: 'card list-card' },
    row('#/items', 'sliders', '항목 편집', hidden ? `꺼 둔 항목 ${hidden}개 · 켜고 끄기와 순서` : '쓰는 항목만 켜고 순서 바꾸기'),
    row('#/meds', 'pill', '약 관리', `등록한 약 ${db.store.meds.length}개`),
    row('#/alarms', 'bell', '알람 설정', alarm.on ? '약 먹는 시각 · 주사 알람 · 소리와 진동' : '알람이 꺼져 있습니다'),
    row('#/shot', 'syringe', '다이어트 주사 기록', `주사 기록 ${db.store.shots.length}건`),
    row('#/appts', 'hospital', '병원 일정', `등록한 일정 ${db.store.appts.length}건`),
    row('#/ref', 'book', '정상 범위 기준표', '모든 항목의 구간과 출처'));
}

function displayCard() {
  const prefs = db.uiPrefs();
  const save = async () => { await db.setSetting('ui', prefs); applyUi(prefs); };
  const font = chips([['0', '보통'], ['1', '크게'], ['2', '아주 크게']], String(prefs.fontScale), (v) => { prefs.fontScale = Number(v); font.select(v); save(); }, { label: '글자 크기' });
  const theme = chips([['auto', '기기 설정 따름'], ['light', '밝게'], ['dark', '어둡게']], prefs.theme, (v) => { prefs.theme = v; theme.select(v); save(); }, { label: '화면 모드' });
  const mode = chips([['wheel', '굴려서 넣기'], ['type', '숫자로 직접 넣기']], prefs.inputMode, (v) => { prefs.inputMode = v; mode.select(v); save(); }, { label: '입력 방식' });
  return h('section', { class: 'card' },
    h('h2', { text: '화면' }),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '글자 크기' }), font),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '화면 모드' }), theme),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '입력 방식' }), mode));
}

function backupCard() {
  const lastText = h('p', { class: 'muted small' });
  function drawLast() {
    const last = db.getSetting('lastBackupAt', 0);
    lastText.textContent = last ? `마지막 백업: ${new Date(last).toLocaleDateString('ko-KR')}` : '아직 백업한 적이 없습니다.';
  }
  const markBackup = async () => { await db.setSetting('lastBackupAt', Date.now()); drawLast(); };
  drawLast();

  const fileIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-hidden': 'true', tabindex: '-1' });
  fileIn.addEventListener('change', async () => {
    const file = fileIn.files && fileIn.files[0];
    fileIn.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { toast('파일이 너무 큽니다'); return; }
    let data;
    let preview;
    try {
      data = JSON.parse(await file.text());
      preview = db.sanitizeBackup(data);
    } catch (e) {
      toast(e instanceof SyntaxError ? '백업 파일을 읽을 수 없습니다' : e.message);
      return;
    }
    const run = async (mode) => {
      sheet.close();
      try {
        const n = await db.importData(data, mode);
        applyUi(db.uiPrefs());
        toast(`기록 ${n.records}건을 불러왔습니다`);
        refresh();
      } catch (e) {
        toast('불러오지 못했습니다. 다시 시도해 주세요.');
      }
    };
    const sheet = openSheet('백업 불러오기', h('div', {},
      h('p', { text: `이 파일에는 기록 ${preview.records.length}건, 약 ${preview.meds.length}개, 병원 일정 ${preview.appointments.length}건, 주사 기록 ${preview.shots.length}건이 들어 있습니다.` }),
      h('p', { class: 'muted small', text: `지금 이 기기에는 기록 ${db.store.records.length}건이 있습니다.` }),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => run('merge') }, '지금 기록에 합치기')),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn ghost danger-text', onclick: async () => {
          if (await confirmSheet('지금 이 기기의 기록을 모두 지우고 파일 내용으로 바꿉니다. 계속할까요?', { ok: '전부 바꾸기', danger: true })) run('replace');
        } }, '지금 기록을 지우고 전부 바꾸기'))));
  });

  const actionRow = (ic, title, sub, onClick) => h('button', { type: 'button', class: 'item-row', onclick: onClick },
    h('span', { class: 'item-ic' }, icon(ic, 20)),
    h('span', { class: 'item-main' }, h('strong', { text: title }), h('span', { class: 'muted', text: sub })));

  const rows = [
    actionRow('download', '백업 파일 저장', '모든 기록·약·일정·설정을 파일 하나로', async () => {
      downloadBlob(backupName(), new Blob([buildBackup()], { type: 'application/json' }));
      await markBackup();
      toast('백업 파일을 저장했습니다');
    }),
  ];
  if (canShareFile(backupName(), 'application/json')) {
    rows.push(actionRow('share', '백업 파일 보내기', '카카오톡·메일·드라이브 등으로 공유', async () => {
      const result = await shareFile(backupName(), 'application/json', buildBackup());
      if (result === 'shared') { await markBackup(); toast('백업 파일을 보냈습니다'); }
      else if (result === 'failed') toast('이 기기에서는 보내기를 쓸 수 없습니다. 「백업 파일 저장」을 써 주세요.');
    }));
  }
  rows.push(
    actionRow('upload', '백업 파일 불러오기', '저장해 둔 백업으로 되살리거나 다른 기기에서 옮기기', () => fileIn.click()),
    actionRow('list', '엑셀용 표(CSV) 저장', '기록을 엑셀에서 열 수 있는 파일로', () => {
      downloadBlob(csvName(), new Blob([buildCSV()], { type: 'text/csv' }));
      toast('CSV 파일을 저장했습니다');
    }));
  if (canShareFile(csvName(), 'text/csv')) {
    rows.push(actionRow('share', '엑셀용 표(CSV) 보내기', '진료 때 보여 주거나 가족에게 공유', async () => {
      const result = await shareFile(csvName(), 'text/csv', buildCSV());
      if (result === 'failed') toast('이 기기에서는 보내기를 쓸 수 없습니다. 「CSV 저장」을 써 주세요.');
    }));
  }
  rows.push(actionRow('trash', '모든 기록 삭제', '이 기기의 기록·약·일정·설정을 모두 지우기', async () => {
    if (!(await confirmSheet('이 기기에 저장된 기록·약·일정·설정을 모두 삭제합니다. 되돌릴 수 없으니 먼저 백업 파일을 저장했는지 확인하세요.', { ok: '모두 삭제', danger: true }))) return;
    await db.clearAll();
    applyUi(db.uiPrefs());
    toast('모두 삭제했습니다');
    refresh();
  }));

  return h('section', { class: 'card list-card' },
    h('h2', { class: 'list-title', text: '백업' }),
    h('p', { class: 'muted small', text: '기록은 이 기기 안에만 있습니다. 폰과 PC의 기록은 서로 따로이고, 옮길 때는 백업 파일을 씁니다.' }),
    lastText, rows, fileIn);
}

function aboutCard() {
  return h('section', { class: 'card' },
    h('h2', { text: '앱 안내' }),
    h('ul', { class: 'notes' },
      h('li', { text: '기록은 인터넷으로 보내지 않고 이 기기의 브라우저 안에만 저장합니다.' }),
      h('li', { text: '브라우저의 「인터넷 사용 기록·사이트 데이터 삭제」를 하면 기록도 지워집니다. 백업 파일을 가끔 저장해 두세요.' }),
      h('li', { text: '홈 화면에 설치: 안드로이드 크롬은 메뉴(⋮) → 「홈 화면에 추가」, 아이폰 사파리는 공유 → 「홈 화면에 추가」, PC 크롬·엣지는 주소창 오른쪽 설치 단추.' }),
      h('li', { text: '약·주사 알람은 앱 화면이 열려 있을 때만 울립니다. 꺼져 있을 때는 「알람 설정」의 캘린더 파일로 폰 캘린더 알림을 쓸 수 있습니다.' }),
      h('li', { text: '걸음 수는 폰의 만보기 센서를 읽지 못해서, 직접 넣거나 화면이 켜져 있는 동안의 움직임으로 셉니다.' })),
    h('p', { class: 'disclaimer', text: DISCLAIMER }),
    h('p', { class: 'muted small', text: `내 건강수첩 ${APP_VERSION}` }));
}

export function render(root) {
  root.append(profileCard(), goalsCard(), linksCard(), displayCard(), backupCard(), aboutCard());
}
