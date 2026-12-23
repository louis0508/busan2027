'use strict';

/* ---------- 資料與小工具 ---------- */
const $ = id => document.getElementById(id);
const place = Object.fromEntries(PLACES.map(item => [item.id, item]));
const spots = PLACES.filter(item => item.cat !== 'district');
const zones = {
  A: { name: '海雲台', color: '#1d4e6b', about: '住處這一區。海邊平坦，迎月路有坡' },
  B: { name: '廣安里・Centum・南區', color: '#2f63a8', about: '計程車 10–20 分。海邊和百貨都平坦' },
  C: { name: '南浦・影島・西面', color: '#814f34', about: '計程車 20–35 分。舊城區多坡和階梯' },
  D: { name: '東釜山・機張', color: '#2c6944', about: '包車 25–40 分。景點分散，市場擁擠' },
  '': { name: '機場', color: '#14283a', about: '' }
};
const zoneOfDistrict = { A03: 'A', A04: 'B', A05: 'C', A06: 'D' };
const days = [
  { key: '3', date: '2/3', iso: '2027-02-03', week: '三', short: '抵達', note: '抵達當天' },
  { key: '4', date: '2/4', iso: '2027-02-04', week: '四', short: '平日', note: '韓國平日' },
  { key: '5', date: '2/5', iso: '2027-02-05', week: '五', short: '除夕', note: '台灣除夕，韓國平日' },
  { key: '6', date: '2/6', iso: '2027-02-06', week: '六', short: '初一', note: '台灣初一，韓國連假第一天' },
  { key: '7', date: '2/7', iso: '2027-02-07', week: '日', short: '回程', note: '回程當天，韓國春節' }
];
const dayByKey = Object.fromEntries(days.map(day => [day.key, day]));
const planKeys = [...days.map(day => day.key), '0'];
const canonical = document.querySelector('link[rel="canonical"]').href;
const wide = matchMedia('(min-width: 980px)');

const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const svg = path => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const icons = {
  eat: svg('<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0zM8.5 21h7M8 3.5l2.5 8M14.5 3l-1 8.5"/>'),
  visit: svg('<path d="M2.5 19.5 9 7.5l4.2 7.6 2.4-3.6 5.9 8z"/><circle cx="17" cy="6" r="1.8"/>'),
  anchor: svg('<path d="M12 3c1 0 1.6 1.2 1.6 2.7V10l7.4 4.2v2L13.6 14v4l2.2 1.6V21L12 20l-3.8 1v-1.4l2.2-1.6v-4L3 16.2v-2L10.4 10V5.700C10.4 4.2 11 3 12 3z"/>'),
  home: svg('<path d="M4 11.5 12 4.500l8 7V20h-5.500v-5.500h-5V20H4z"/>'),
  check: svg('<path d="m5.5 12.5 4.2 4.2 8.8-9.4"/>'),
  up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  close: svg('<path d="m6 6 12 12M18 6 6 18"/>'),
  plus: svg('<path d="M12 5.500v13M5.500 12h13"/>'),
  car: svg('<path d="M4 16.500v-4l2.2-5.500h11.600L20 12.500v4zM4 12.500h16M7 16.500V19M17 16.500V19"/>'),
  heart: svg('<path d="M12 20S4.200 15.300 4.200 9.700A4.200 4.200 0 0 1 12 7.500a4.200 4.200 0 0 1 7.800 2.200C19.800 15.300 12 20 12 20z"/>'),
  note: svg('<path d="M6 4h12v11l-5 5H6zM13 20v-5h5M9 8.500h6M9 12h4"/>'),
  route: svg('<circle cx="6" cy="18.5" r="2.5"/><circle cx="18" cy="5.5" r="2.5"/><path d="M8.5 18.500H15a3.3 3.3 0 0 0 0-6.500H9a3.3 3.3 0 0 1 0-6.500h6.5"/>')
};
const link = (url, label, className = '') =>
  `<a${className ? ` class="${className}"` : ''} href="${esc(url)}" target="_blank" rel="noopener">${label}</a>`;

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* ---------- 狀態 ---------- */
const params = new URLSearchParams(location.search);
// 旅行期間自動切到當天。網址加 ?today=2027-02-04 可以預覽當天的畫面。
const koreaDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
const todayIso = params.get('today') || koreaDate();
const today = days.find(day => day.iso === todayIso)?.key || '';

const emptyPlan = () => Object.fromEntries(planKeys.map(key => [key, []]));
function cleanPlan(raw) {
  const seen = new Set();
  const result = emptyPlan();
  for (const key of planKeys) {
    for (const id of Array.isArray(raw?.[key]) ? raw[key] : []) {
      if (!place[id] || place[id].cat === 'district' || seen.has(id)) continue;
      seen.add(id);
      result[key].push(id);
    }
  }
  return result;
}

const planKey = 'busan-plan-v1';
const doneKey = 'busan-done-v1';
const checkKey = 'busan-checklist-v1';
const codeKey = 'busan-family-code-v1';
const timesKey = 'busan-times-v1';
const nyeKey = 'busan-nye-v1';
const wantsKey = 'busan-wants-v1';
const skipKey = 'busan-skip-v1';
const bigKey = 'busan-big-v1';
// 舊版的「收藏」直接變成還沒排日期的地方。
let plan = cleanPlan(read(planKey, null) || { 0: read('busan-saved-v1', []) });
// 以前選了就算想去；現在想去和排日期分開記。
let wants = new Set(read(wantsKey, null) || planKeys.flatMap(key => plan[key]));
const done = new Set(read(doneKey, []));
const skipped = new Set(read(skipKey, []));
const checked = new Set(read(checkKey, []));
let times = read(timesKey, {});
let nyePick = read(nyeKey, '');

const filterDefaults = { type: 'all', zone: 'all', food: 'all', query: '', list: 'mine' };
const filters = { ...filterDefaults, tags: new Set() };
const ui = { view: 'find', day: 'all', adding: '', dating: '', hover: '', editing: false, exporting: false, shared: null, me: null, near: false, findScroll: 0, sheet: '', total: 0, open: new Set() };
let family = null;
let vaultFile = null;
let vaultState = 'loading';

const dayOf = id => planKeys.find(key => plan[key].includes(id)) || '';
const allPicked = () => planKeys.flatMap(key => plan[key]);
const datedCount = () => days.reduce((sum, day) => sum + plan[day.key].length, 0);
const dayColor = key => `--c:var(--d${key || 0});--s:var(--s${key || 0})`;
const dayLabel = key => key === '0' ? '未定' : dayByKey[key].date;

/* ---------- 距離、時間、注意事項 ---------- */
function km(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const distance = value => value < 1 ? `${Math.max(50, Math.round(value * 20) * 50)} 公尺` : `${value < 10 ? value.toFixed(1) : Math.round(value)} 公里`;

function stayHours(item) {
  const match = item.time.match(/(\d+(?:\.\d+)?)(?:–(\d+(?:\.\d+)?))?\s*(小時|分鐘)/);
  if (!match) return null;
  const unit = match[3] === '分鐘' ? 1 / 60 : 1;
  return [Number(match[1]) * unit, Number(match[2] || match[1]) * unit];
}

function staySummary(items) {
  const known = items.map(stayHours).filter(Boolean);
  if (!known.length) return '';
  const round = value => String(Math.round(value * 2) / 2);
  const low = round(known.reduce((sum, range) => sum + range[0], 0));
  const high = round(known.reduce((sum, range) => sum + range[1], 0));
  const missing = items.length - known.length;
  return `停留約 ${low === high ? low : `${low}–${high}`} 小時${missing ? `（${missing} 處沒有資料）` : ''}`;
}

// 依選的日期，挑出資料裡和那天有關的營業提醒。
function dayNotes(item, key) {
  if (!dayByKey[key]) return [];
  const text = item.closure;
  const notes = item.off?.includes(key) ? [{ text: `週${dayByKey[key].week}固定公休`, hard: true }] : [];
  const eve = /(?<!\d)2\/5/.test(text);
  if (item.id === 'V32' && key !== '6') notes.push({ text: '無人機秀冬季通常只在週六' });
  const benign = !text || text === '開放' || text.startsWith('2/3–2/7') || text.startsWith('大景點');
  if (!benign) {
    const both = /(?<!\d)2\/6[–-]2\/7/.test(text) || (/春節|連假/.test(text) && !text.startsWith('2/7'));
    if ((key === '5' && eve) ||
        (key === '6' && (both || text.startsWith('2/6 '))) ||
        (key === '7' && (both || /(?<!\d)2\/7|2027-02-07/.test(text)))) notes.push({ text, muse: fromMuse(item, 'ny') });
  }
  if (item.nye && key === '5' && !eve && !(isTeam() && stateOf(item.id, 'open') === 'yes')) {
    const no = isTeam() && stateOf(item.id, 'open') === 'no';
    notes.push(no ? { text: '問過了：2/5 晚上不行', hard: true } : { text: '2/5 晚間營業與團體訂位待確認' });
  }
  return notes;
}
const dayNote = (item, key) => dayNotes(item, key).map(note => note.text).join('；');

/* ---------- 對外連結 ---------- */
const spotPoint = item => ({ lat: item.lat, lng: item.lng, name: item.dn || item.zh, zh: item.zh, id: item.id });
const kakaoPart = point => `${encodeURIComponent(point.name.replace(/[/,]/g, ' '))},${point.lat},${point.lng}`;
const kakaoTo = point => `https://map.kakao.com/link/to/${kakaoPart(point)}`;
const kakaoVia = (points, mode) => `https://map.kakao.com/link/by/${mode}/${points.map(kakaoPart).join('/')}`;
const googleTransit = (from, to) => 'https://www.google.com/maps/dir/?api=1' +
  `&origin=${from.lat}%2C${from.lng}&destination=${to.lat}%2C${to.lng}&travelmode=transit`;
const mapQuery = item => new URL(item.gm).searchParams.get('query') || item.ko || item.zh;
const naverUrl = item => item.naver || 'https://map.naver.com/p/search/' + encodeURIComponent(
  mapQuery(item).replace(/\p{Script=Han}+/gu, ' ').replace(/\s+/g, ' ').trim() || item.zh);

/* ---------- 提示與複製 ---------- */
let toastTimer;
function notify(message, undo, time = undo ? 9000 : 3600) {
  const toast = $('toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  if (undo) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '復原';
    button.addEventListener('click', () => { toast.textContent = ''; undo(); });
    toast.append(button);
  }
  toastTimer = setTimeout(() => { toast.textContent = ''; }, time);
}

// 會動到全家行程的事先問一次。title 用純文字，body 用已處理過的 HTML。
let choices = [];
function ask({ title, body = '', choices: list, cancel = '先不要' }) {
  choices = list;
  $('ask').innerHTML = `<h2 id="ask-title">${esc(title)}</h2>${body}<div class="actions stack">${list.map((choice, index) =>
    `<button class="btn${choice.danger ? ' danger' : index ? '' : ' primary'}" type="button" data-choice="${index}">${choice.label}</button>`).join('')}<button class="btn text" type="button" data-choice="">${cancel}</button></div>`;
  $('ask').showModal();
}
function askUnlock(message) {
  history.pushState(null, '', '#info');
  setView('info');
  $('family-title').scrollIntoView();
  $('code')?.focus({ preventScroll: true });
  if (message) notify(message);
}

function legacyCopy(value) {
  const focused = document.activeElement;
  const field = document.createElement('textarea');
  field.value = value;
  field.readOnly = true;
  field.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none';
  document.body.append(field);
  field.select();
  field.setSelectionRange(0, value.length);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    focused?.focus({ preventScroll: true });
  }
}

async function copy(value, message) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return notify(message);
    }
  } catch {
    // 部分 App 內建瀏覽器會拒絕 Clipboard API，改用下面的做法。
  }
  if (legacyCopy(value)) return notify(message);
  $('copy-text').value = value;
  if (!$('copy-dialog').open) $('copy-dialog').showModal();
  $('copy-text').select();
}

async function send(text, message) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  copy(text, message);
}

const placePayload = item => [
  `${item.id} ${item.zh}`, item.intro, '', 'Google Maps', item.gm, '', '介紹', shareUrl(`c-${item.id}`)
].join('\n');

/* ---------- 改行程 ---------- */
const clonePlan = source => Object.fromEntries(planKeys.map(key => [key, [...source[key]]]));

// edit 改草稿；set 是要一起改的時間，want 是 [地點, 想不想去]，nye 是年夜飯，extra 只有全家共用時送出。
function changePlan(edit, message, { undoable = false, also = [], set = {}, want, nye, extra } = {}) {
  const say = () => typeof message === 'function' ? message() : message;
  if (isTeam()) return withMe(() => {
    const next = clonePlan(plan);
    edit(next);
    commit({ ...planPatch(next, set), ...extra?.() }, say(), undoable);
  });
  const old = { plan: clonePlan(plan), times, wants: new Set(wants), nye: nyePick };
  edit(plan);
  if (want) wants[want[1] ? 'add' : 'delete'](want[0]);
  if (nye !== undefined) nyePick = nye;
  // 想去但沒有日期的，都列在「還沒排日期」。
  for (const id of wants) if (!dayOf(id)) plan[0].push(id);
  times = Object.fromEntries(Object.entries({ ...times, ...set }).filter(([id, time]) => time && dayOf(id)));
  for (const { key } of days) plan[key] = byTime(plan[key]);
  saveLocal(old, say(), undoable, also);
}
function saveLocal(old, message, undoable, also) {
  const stored = write(planKey, plan) && write(wantsKey, [...wants]) && write(nyeKey, nyePick || null);
  keepTimes(times);
  // 一站變動會影響同一天其他站的時間提醒，所以整天一起重畫。
  const changed = [...new Set([...planKeys.filter(key => old.plan[key].join() !== plan[key].join()).flatMap(key => [...old.plan[key], ...plan[key]]), ...also])];
  const bumped = days.filter(day => plan[day.key].length > old.plan[day.key].length).map(day => day.key);
  refreshPlan(changed, bumped);
  if (!stored) notify('這個瀏覽器不能存檔，關掉頁面後行程會消失。請先用「傳給家人」留一份。');
  else if (message) notify(message, undoable ? () => {
    const now = { plan: clonePlan(plan) };
    ({ plan, times, wants, nye: nyePick } = old);
    saveLocal(now, '已復原', false, also);
  } : undefined);
}

function removeFrom(target, id) {
  for (const key of planKeys) target[key] = target[key].filter(item => item !== id);
}

// 移除排好的行程：全家共用時先確認。有人想去的會回到「還沒排日期」。
function dropStop(id) {
  const key = dayOf(id);
  const { zh } = place[id];
  if (key === '0') return dropCandidate(id);
  const back = isTeam() ? wantedBy(id).length : wants.has(id);
  const run = () => changePlan(target => removeFrom(target, id), `已從 ${dayLabel(key)} 拿掉${zh}${back ? '，放回「還沒排日期」' : ''}`, { undoable: true });
  if (!isTeam()) return run();
  const { by } = team.plans[id];
  const booked = books(id).map(note => note.text).pop();
  ask({
    title: `從 ${dayLabel(key)} 拿掉${zh}？`,
    body: `<p>${esc(nameOf(by))}排的${timeOf(id) ? `，${timeOf(id)} 到` : ''}。全家的行程都會拿掉${back ? `，但有 ${back} 人想去，會放回「還沒排日期」` : ''}。</p>${booked ? `<p class="warn hard">記了訂位：${esc(booked)}</p>` : ''}`,
    choices: [{ label: '拿掉', danger: true, run }]
  });
}
// 「還沒排日期」裡的 ✕：取消自己的想去；別人還想去就留著。
function dropCandidate(id) {
  if (isMine(id)) return togglePick(id);
  const others = isTeam() ? wantedBy(id).map(want => nameOf(want.person)) : [];
  if (others.length) return notify(`${others.join('、')}想去，先留著`);
  changePlan(target => removeFrom(target, id), `已移除：${place[id].zh}`, { undoable: true });
}

function togglePick(id) {
  if (isTeam()) return toggleTeamWant(id);
  const on = !wants.has(id);
  const key = dayOf(id);
  changePlan(target => { if (!on && key === '0') removeFrom(target, id); },
    `${on ? '記下你想去' : '你不想去了'}：${place[id].zh}${!on && dayByKey[key] ? `。行程裡的 ${dayLabel(key)} 不變` : ''}`,
    { undoable: !on, want: [id, on], also: [id] });
}

function setDay(id, key) {
  const from = dayOf(id);
  ui.dating = '';
  if (from === key) return redrawCards([id]);
  const { zh } = place[id];
  const moving = dayByKey[from];
  const run = () => changePlan(target => {
    removeFrom(target, id);
    target[key] = dayByKey[key] ? slotByTime([...target[key], id], id, other => timeOn(other, key)) : [...target[key], id];
  }, () => `${zh}：${moving ? `${dayLabel(from)} 改到 ${key === '0' ? '未定日期' : dayLabel(key)}` : `排進 ${dayLabel(key)}`}${moving && dayByKey[key] && setTimeOf(id) ? `，時間還是 ${setTimeOf(id)}` : ''}`, { undoable: true, also: [id] });
  const by = isTeam() && team.plans[id]?.by;
  if (!moving || !(ui.adding || (by && by !== team.me))) return run();
  redrawCards([id]);
  ask({
    title: `${zh}改到 ${key === '0' ? '未定日期' : dayLabel(key)}？`,
    body: `<p>現在排在 ${dayLabel(from)}${timeOf(id) ? ` ${timeOf(id)}` : ''}${by ? `，${esc(nameOf(by))}排的` : ''}。</p>`,
    choices: [{ label: `改到 ${key === '0' ? '未定日期' : dayLabel(key)}`, run }], cancel: `留在 ${dayLabel(from)}`
  });
}

function moveStop(id, step) {
  const key = dayOf(id);
  const index = plan[key].indexOf(id);
  const other = plan[key][index + step];
  if (!other) return;
  const [mine, theirs] = [timeOf(id), timeOf(other)].map(time => time && lateMinutes(time));
  if (mine && theirs && mine !== theirs) return notify(`這兩站都定了時間，照時間先後排。要換順序，請改${place[id].zh}的時間。`);
  changePlan(target => { [target[key][index], target[key][index + step]] = [other, id]; });
  renderPlan();
  document.querySelector(`[data-move="${id}:${step}"]:not(:disabled), [data-move="${id}:${-step}"]`)?.focus();
}

// 每個點輪流當第一站，用最近鄰加 2-opt 找出直線總距離最短的順序。
function shortestOrder(ids, start, end) {
  const points = ids.map(id => place[id]);
  const cost = order => order.reduce((sum, point, index) => sum + (index ? km(order[index - 1], point) : 0), 0) +
    (start ? km(start, order[0]) : 0) + (end ? km(order[order.length - 1], end) : 0);
  let best = points;
  let bestCost = cost(points);
  for (const seed of points) {
    let order = [seed];
    const rest = points.filter(point => point !== seed);
    while (rest.length) {
      const last = order[order.length - 1];
      rest.sort((a, b) => km(last, a) - km(last, b));
      order.push(rest.shift());
    }
    let current = cost(order);
    for (let improved = true; improved;) {
      improved = false;
      for (let i = 0; i < order.length - 1; i += 1) {
        for (let j = i + 1; j < order.length; j += 1) {
          const candidate = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
          const value = cost(candidate);
          if (value < current - 1e-9) { order = candidate; current = value; improved = true; }
        }
      }
    }
    if (current < bestCost - 1e-9) { best = order; bestCost = current; }
  }
  return best.map(point => point.id);
}

/* ---------- 分享 ---------- */
const encodePlan = source => planKeys.filter(key => source[key].length).map(key => key + source[key].join('.')).join('_');
// 分享連結多帶時間：E01-1800。
const encodeShare = () => planKeys.filter(key => plan[key].length).map(key => key + plan[key].map(id => id + (setTimeOf(id) ? `-${setTimeOf(id).replace(':', '')}` : '')).join('.')).join('_');
function decodePlan(text) {
  const raw = {};
  const at = {};
  for (const part of text.split('_')) {
    raw[part[0]] = part.slice(1).toUpperCase().split('.').map(entry => {
      const [id, time] = entry.split('-');
      if (/^([01]\d|2[0-3])[0-5]\d$/.test(time || '')) at[id] = `${time.slice(0, 2)}:${time.slice(2)}`;
      return id;
    });
  }
  return { incoming: cleanPlan(raw), at };
}
// openExternalBrowser=1 讓 LINE 改用手機本身的瀏覽器開，勾選的內容才留得住。
const shareUrl = hash => `${canonical}?openExternalBrowser=1#${hash}`;

function sharePlan() {
  const lines = planKeys.filter(key => plan[key].length).map(key =>
    `${key === '0' ? '未定日期' : `${dayLabel(key)}（${dayByKey[key].week}）`} ${plan[key].map(id => (key !== '0' && timeOf(id) ? `${timeOf(id)} ` : '') + place[id].zh).join(' → ')}`);
  send(['釜山行程', ...lines, '', shareUrl(isTeam() ? 'plan' : 'p=' + encodeShare())].join('\n'), '行程連結已複製，可以貼到 LINE');
}

function receivePlan(text) {
  const { incoming, at } = decodePlan(text);
  const count = planKeys.flatMap(key => incoming[key]).length;
  if (!count) return notify('這條行程連結讀不到內容，請對方再傳一次。');
  if (encodePlan(incoming) === encodePlan(plan) && planKeys.flatMap(key => incoming[key]).every(id => (at[id] || '') === setTimeOf(id))) return;
  ui.sharedTimes = at;
  if (isTeam()) {
    const missing = missingFrom(incoming);
    ui.shared = planKeys.some(key => missing[key].length) ? missing : null;
    return;
  }
  if (!allPicked().length) {
    return changePlan(target => { wants = new Set(incoming[0]); Object.assign(target, incoming); }, `已載入家人傳來的行程，共 ${count} 個地方`, { set: at });
  }
  ui.shared = incoming;
}

// 傳來的行程（或這支手機原本排的）要怎麼處理。
function takeShared(how) {
  const incoming = ui.shared;
  const at = ui.sharedTimes || {};
  ui.shared = null;
  if (how === 'replace') {
    changePlan(next => { for (const id of incoming[0]) wants.add(id); Object.assign(next, clonePlan(incoming)); }, '已換成家人的行程', { undoable: true, set: at });
  } else if (how === 'merge') {
    const dated = days.flatMap(({ key }) => incoming[key].filter(id => !dayByKey[dayOf(id)]).map(id => [id, key]));
    const set = Object.fromEntries(dated.filter(([id]) => at[id]).map(([id]) => [id, at[id]]));
    const loose = incoming[0].filter(id => !dayOf(id));
    changePlan(next => {
      if (!isTeam()) for (const id of loose) wants.add(id);
      for (const [id, key] of dated) {
        removeFrom(next, id);
        next[key] = slotByTime([...next[key], id], id, other => set[other] || timeOn(other, key));
      }
    }, isTeam() ? '已加進全家的行程' : '已加進你的行程', {
      undoable: true, set,
      extra: () => ({
        ...Object.fromEntries(loose.map(id => [`w_${id}_${team.me}`, { on: true, at: Date.now() }])),
        ...(nyePick && !nyeId() && { c_nye: { on: true, pick: nyePick, by: team.me, at: Date.now() } })
      })
    });
  } else renderPlan();
  if (isTeam()) forgetLocal();
}

/* ---------- 匯出 Google 我的地圖 ---------- */
function exportKml(includeHome) {
  const css = getComputedStyle(document.documentElement);
  const color = key => css.getPropertyValue(`--d${key}`).trim().replace(/^#(..)(..)(..)$/, 'ff$3$2$1');
  const mark = (name, note, point, key, order) => `<Placemark><name>${esc(name)}</name><description>${esc(note)}</description>` +
    `<styleUrl>#d${key}</styleUrl><ExtendedData><Data name="日期"><value>${esc(dayLabel(key))}</value></Data>` +
    `<Data name="順序"><value>${order}</value></Data></ExtendedData><Point><coordinates>${point.lng},${point.lat},0</coordinates></Point></Placemark>`;
  const folders = planKeys.filter(key => plan[key].length).map(key => `<Folder><name>${esc(dayLabel(key))}</name>${plan[key].map((id, index) => {
    const item = place[id];
    const note = [timeOf(id) && key !== '0' && `${timeOf(id)} 到`, item.dn, item.da, item.hours && item.hours + (fromMuse(item, 'hours') ? '（不確定，Muse 提供）' : ''), item.time, dayNote(item, key), `${canonical}#c-${id}`].filter(Boolean).join('\n');
    return mark(`${key === '0' ? '' : `${dayLabel(key)}-${index + 1} `}${item.zh}`, note, item, key, index + 1);
  }).join('')}</Folder>`);
  if (includeHome && family?.hotel?.lat) {
    folders.push(`<Folder><name>住處</name>${mark('住處', [family.hotel.ko, family.hotel.addrKo].filter(Boolean).join('\n'), family.hotel, '0', '')}</Folder>`);
  }
  const styles = planKeys.map(key => `<Style id="d${key}"><IconStyle><color>${color(key)}</color><Icon><href>https://maps.gstatic.com/mapfiles/ms2/micons/blue-dot.png</href></Icon></IconStyle></Style>`).join('');
  const kml = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>釜山行程</name>${styles}${folders.join('')}</Document></kml>`;
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' }));
  anchor.download = '釜山行程.kml';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 10000);
  notify('已下載 釜山行程.kml');
}

/* ---------- 共用元件 ---------- */
const pickButton = id => {
  const mine = isMine(id);
  return `<button class="pick" type="button" data-pick="${id}" aria-pressed="${mine}" aria-label="我想去：${esc(place[id].zh)}">${icons.heart}想去</button>`;
};
// 排日期：平常先展開日期，正在安排某一天時直接加進那天。
const dayButton = id => {
  const key = dayOf(id);
  const { zh } = place[id];
  const dated = dayByKey[key];
  if (ui.adding) {
    const goal = dayLabel(ui.adding);
    if (key === ui.adding) return `<button class="btn placed" type="button" data-remove="${id}" style="${dayColor(key)}" aria-label="${esc(zh)}已排進 ${goal}，點一下拿掉">${icons.check}已排 ${goal}</button>`;
    return `<button class="btn${dated ? '' : ' primary'}" type="button" data-setday="${id}:${ui.adding}" aria-label="把${esc(zh)}加入 ${goal}">${dated ? `在 ${dayLabel(key)}，改到 ${goal}` : `${icons.plus}加入 ${goal}`}</button>`;
  }
  return `<button class="btn${dated ? ' placed' : ''}" type="button" data-dating="${id}" aria-expanded="${ui.dating === id}"${dated ? ` style="${dayColor(key)}"` : ''} aria-label="${dated ? `${esc(zh)}排在 ${dayLabel(key)}，改日期` : `把${esc(zh)}排進行程`}">${dated ? `${icons.check}${dayLabel(key)}${timeOf(id) ? ` ${timeOf(id)}` : ''}` : '排進行程'}</button>`;
};
const dayPicker = id => {
  const current = dayOf(id);
  const keys = dayByKey[current] ? planKeys : days.map(day => day.key);
  return `<div class="days" style="--n:${keys.length}" role="group" aria-label="排在哪一天">${keys.map(key =>
    `<button type="button" data-setday="${id}:${key}" style="${dayColor(key)}" aria-pressed="${key === current}" aria-label="${key === '0' ? '日期未定' : `${dayLabel(key)} 週${dayByKey[key].week}`}">${dayLabel(key)}</button>`).join('')}</div>`;
};
// 紅色是真的不行，黃色是要留意或還沒確認。
const alertsOf = (id, key) => dayByKey[key] ? [...dayNotes(place[id], key), { text: bookingClash(id), hard: true }, { text: nyeClash(id) }, ...(timeNotes(key)[id] || [])].filter(note => note.text) : [];
// Muse（另一個 AI）整理的資料：還沒向店家確認，旁邊註記一下。
const museTag = '<small class="muse">不確定・Muse 提供</small>';
const fromMuse = (item, field) => Boolean(item.muse?.includes(field));
const warnings = notes => notes.map(note => `<span class="warn${note.hard ? ' hard' : ''}">${esc(note.text)}${note.muse ? ` ${museTag}` : ''}</span>`).join('');
const warning = (item, key) => warnings(alertsOf(item.id, key));
// 重點條列：短的兩個一列，長的自己一列，過年營業放最後。
const keyLabels = { go: '車程', stay: '停留', price: '價格', walk: '走路', hours: '營業', ny: '過年' };
const textWidth = text => [...text].reduce((sum, char) => sum + (/[\u2e80-\uffef]/.test(char) ? 1 : .55), 0);
function keyList(item, fields = Object.keys(keyLabels), [left, right] = [6.9, 6.7]) {
  const added = isTeam() && hoursNote(item.id);
  const list = fields.filter(name => item.key[name] || (name === 'hours' && added)).map(name => ({
    name, text: name === 'hours' && added ? added.text : item.key[name], label: name === 'hours' && item.type !== 'eat' ? '開放' : keyLabels[name]
  }));
  const half = (entry, room) => entry && !['hours', 'ny'].includes(entry.name) && !(entry.name === 'price' && twd(entry.text)) && textWidth(entry.text) <= room;
  for (let index = 0; index < list.length; index += 1) {
    if (half(list[index], left) && half(list[index + 1], right)) index += 1;
    else list[index].full = true;
  }
  return list.length ? `<dl class="key">${list.map(({ name, text, label, full }) =>
    `<div class="k-${name}${full ? ' full' : ''}"><dt>${label}</dt><dd>${esc(text)}${name === 'price' && twd(text) ? ` <small>${twd(text)}</small>` : ''}${name === 'hours' ? hoursTool(item, added) : name === 'ny' && fromMuse(item, 'ny') ? ` ${museTag}` : ''}</dd></div>`).join('')}</dl>` : '';
}
// 家人補的營業時間會標名字；還沒查到的可以直接補。
const hoursDoubt = { one: '只有一個來源', mixed: '來源不一' };
const hoursTool = (item, added) => !added && (item.hq || fromMuse(item, 'hours')) ? ` ${fromMuse(item, 'hours') ? museTag : `<small>${hoursDoubt[item.hq]}</small>`}${isTeam() ? `<button class="mini" type="button" data-note="${item.id}:hours">補上</button>` : ''}`
  : !isTeam() ? ''
  : added ? ` <small>${esc(nameOf(added.by))} ${when(added.at)}補</small><button class="mini" type="button" data-note="${item.id}:hours:${added.id}">改</button>`
  : item.key.hours === '待查' ? `<button class="mini" type="button" data-note="${item.id}:hours">補上</button>` : '';
const driverButton = (id, className = 'btn', label = '給司機看') => `<button class="${className}" type="button" data-driver="${id}">${icons.car}${label}</button>`;

/* ---------- 找地方 ---------- */
const normalize = value => value.normalize('NFKC').toLowerCase();
const moreText = item => [item.intro, ...item.terrain, item.key.walk, item.key.hours, item.key.ny, ...item.tips, item.closure].filter(Boolean);
const searchIndex = Object.fromEntries(spots.map(item => [item.id, normalize([
  item.id, item.zh, item.ko, item.dn, item.cat, item.area, zones[item.zone].name, item.addr, mapQuery(item), ...item.bul, ...moreText(item)
].filter(Boolean).join(' '))]));
const searchWords = () => normalize(filters.query).trim().replace(/#/g, '').split(/\s+/).filter(Boolean);
// 想去：我自己的、大家的票數、已經排好日期的。
const listNames = () => ({ mine: '我想去', ...(isTeam() && { all: '大家想去' }), dated: '已排行程' });
const inList = (item, list) => list === 'mine' ? isMine(item.id) : list === 'all' ? wantedBy(item.id).length > 0 : Boolean(dayByKey[dayOf(item.id)]);
const listNow = () => listNames()[filters.list] ? filters.list : 'mine';
const hasType = (item, type) => type === 'all' || (type === 'nye' ? item.nye : type === 'picked' ? inList(item, listNow()) : item.type === type);
// 快速篩選只看資料寫明的，沒寫的不算。
const tags = {
  easy: item => item.type !== 'anchor' && /平坦/.test(item.key.walk || '') && !/擁擠|濕滑|階/.test(item.key.walk),
  seat: item => /坐著|座位|窗座|包廂|大桌/.test(item.terrain.join()) && !/無座位|座位有限/.test(item.terrain.join()) && !/階/.test(item.key.walk || ''),
  indoor: item => item.io === 'indoor',
  near: item => { const ride = (item.key.go || '').match(/計程車 (?:\d+–)?(\d+) 分/); return /離住處近|走路可到|走 \d+ 公尺/.test(item.key.go || '') || Boolean(ride && ride[1] <= 15); }
};
const isPlain = () => filters.zone === 'all' && filters.food === 'all' && !filters.tags.size && !filters.query.trim() && !ui.near;

function matches() {
  const words = searchWords();
  return spots.filter(item =>
    (filters.zone === 'all' || item.zone === filters.zone) &&
    [...filters.tags].every(tag => tags[tag](item)) &&
    (filters.food === 'all' || (item.type === 'eat' && item.cat === filters.food)) &&
    words.every(word => searchIndex[item.id].includes(word)));
}
// 關鍵字不在店名裡，就把找到的那一句列出來。
function foundLine(item) {
  const top = normalize([item.id, item.zh, item.ko, item.dn, item.cat, item.area].join(' '));
  const word = searchWords().find(value => !top.includes(value));
  if (!word) return '';
  const text = [...item.terrain, item.key.walk, ...item.tips, ...item.bul, item.closure, ...item.intro.split(/(?<=[。；])/)].find(part => part && normalize(part).includes(word));
  if (!text) return '';
  const at = normalize(text).indexOf(word);
  return `<p class="found">${at < 0 || normalize(text).length !== text.length ? esc(text) : `${esc(text.slice(0, at))}<mark>${esc(text.slice(at, at + word.length))}</mark>${esc(text.slice(at + word.length))}`}</p>`;
}
const visible = () => matches().filter(item => hasType(item, filters.type));

function details(item) {
  const plain = text => (text || '').replace(/[\s約,，]/g, '');
  const fuller = (text, brief, muse) => plain(text) !== plain(brief) ? `${esc(text)}${muse ? ` ${museTag}` : ''}` : '';
  const facts = [
    ['現場', esc(item.terrain.join('；'))],
    ['價格', /來源未提供|^免費|依店家消費/.test(item.price) ? '' : fuller(item.price, item.key.price)],
    [item.type === 'eat' ? '營業' : '開放', fuller(item.hours, item.key.hours, fromMuse(item, 'hours'))],
    ['過年', fuller(item.closure, item.key.ny, fromMuse(item, 'ny'))],
    ['地址', esc(item.addr || item.da)],
    ['電話', item.tel ? `<a href="tel:${esc(item.tel.replace(/-/g, ''))}">${esc(item.tel)}</a>` : '']
  ].filter(([, value]) => value);
  const evidence = item.evnote?.[1] || ({ SUMMARY: '影片／圖片摘要', 'WEB-ONLY': '網頁資料', UNVERIFIED: '待查證' }[item.ev] ||
    (item.srcn >= 3 ? '清單文' : '社群原文'));
  const author = [item.author, item.plat, item.date].filter(Boolean).join('・');
  const sources = [
    item.url && link(item.url, esc(author || '原始連結')),
    item.url2 && link(item.url2, '第二來源'),
    ...(item.refs || []).map(ref => link(ref.url, esc(ref.label))),
    item.official && link(item.official, '官方公告')
  ].filter(Boolean);
  const korean = item.ko || item.dn;
  return `<div class="more" id="more-${item.id}">
    ${korean ? `<p class="ko" lang="ko">${esc(korean)}</p>` : ''}
    ${keyList(item, Object.keys(keyLabels).filter(name => name !== 'ny' || !dayNote(item, dayOf(item.id))))}
    <div class="actions">
      ${driverButton(item.id)}
      ${link(kakaoTo(spotPoint(item)), `${icons.route}導航過去`, 'btn')}
      ${link(item.gm, 'Google 地圖', 'btn')}
      ${link(naverUrl(item), 'NAVER 地圖', 'btn')}
      <button class="btn" type="button" data-locate="${item.id}">看位置</button>
      <button class="btn" type="button" data-line="${item.id}">複製給 LINE</button>
    </div>
    <dl class="facts">${facts.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join('')}</dl>
    ${item.tips.length && !item.told ? `<ul>${item.tips.map(text => `<li>${esc(text)}</li>`).join('')}</ul>` : ''}
    ${item.gnote && !item.told ? `<p class="source">${esc(item.gnote)}</p>` : ''}
    ${sources.length ? `<p class="source">${esc(evidence)}${item.sp ? '・贊助' : ''}${item.eng ? `・${esc(item.eng)}` : ''}<br>${sources.join('')}</p>` : ''}
    ${cardNotes(item.id)}
  </div>`;
}

// 第一層：看了就知道有沒有興趣。其他的點「詳情」。
const gist = item => {
  const { go, price, stay, walk } = item.key;
  const parts = [go, stay && `停留 ${stay}`, price && `${price}${twd(price) ? `（${twd(price)}）` : ''}`, item.type === 'visit' && walk].filter(Boolean);
  return parts.length ? `<p class="gist">${parts.map(text => `<span>${esc(text)}</span>`).join('')}</p>` : '';
};
function card(item) {
  const { id } = item;
  const key = dayOf(id);
  const open = ui.open.has(id);
  const talk = isTeam() ? notesOf(id).filter(note => note.kind !== 'book').length : 0;
  const meta = [
    item.area !== zones[item.zone].name && item.type !== 'anchor' ? item.area : '',
    item.type === 'anchor' ? '' : item.cat,
    item.hot ? '近期熱門' : ''
  ].filter(Boolean).join('・');
  // 正在安排某一天，還沒加進去的也先提醒那天有沒有開。
  const notes = dayByKey[key] ? alertsOf(id, key) : ui.adding ? dayNotes(item, ui.adding) : [];
  return `<article class="card ${item.type}${item.nye ? ' is-nye' : ''}${open ? ' open' : ''}" id="c-${id}" data-spot="${id}" tabindex="-1" aria-labelledby="t-${id}">
    <div class="card-top">
      <p class="card-meta"><span class="id-stamp">${id}</span>${ui.near && ui.me ? `<strong>${distance(km(ui.me, item))}</strong>` : ''}<span>${esc(meta)}</span></p>
      ${pickButton(id)}
    </div>
    <h4 id="t-${id}">${esc(item.zh)}</h4>
    <p class="intro">${esc(item.intro)}</p>
    ${gist(item)}${foundLine(item)}
    ${whoLine(id)}${warnings(notes)}${noteItems(books(id))}
    ${item.nye && filters.type === 'nye' ? nyeButton(id) : ''}
    <div class="actions pair">
      <button class="btn" type="button" data-more="${id}" aria-expanded="${open}" aria-label="詳情：${esc(item.zh)}">詳情${talk ? `<small>${talk} 則留言</small>` : ''}</button>
      ${dayButton(id)}
    </div>
    ${ui.dating === id && !ui.adding ? dayPicker(id) : ''}
    ${open ? details(item) : ''}
  </article>`;
}

const byDefault = (a, b) => (a.hot || Infinity) - (b.hot || Infinity) || b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
const cards = items => `<div class="cards">${items.map(card).join('')}</div>`;
const plainSection = (title, about, body) => `<section class="zone"><header class="zone-head plain"><div><h3>${title}</h3>${about ? `<p>${about}</p>` : ''}</div></header>${body}</section>`;

// 沒有下任何條件時，每區先列 3 個，整頁看得完；選了分區再列全部。
const overview = () => ['all', 'eat', 'visit'].includes(filters.type) && isPlain();
function zoneSection(zone, items) {
  const info = zones[zone];
  const shown = overview() && items.length > 4 ? items.slice(0, 3) : items;
  return `<section class="zone"><header class="zone-head">
      <span class="stamp" style="--b:${info.color}" aria-hidden="true">${zone || icons.anchor}</span>
      <div><h3>${info.name}</h3>${info.about ? `<p>${info.about}</p>` : ''}</div><b>${items.length} 個</b></header>
    ${cards(shown)}
    ${shown.length < items.length ? `<button class="btn zone-more" type="button" data-zone="${zone}">看${info.name.split('・')[0]}這區全部 ${items.length} 個</button>` : ''}
  </section>`;
}

// 年夜飯先看比較表，再看各家介紹。價格單位不同，直接照寫。
function comparison(items) {
  const all = spots.filter(item => item.nye);
  return `<table class="compare"><caption><span class="sr-only">年夜飯候選比較</span></caption>
    <thead><tr>${isTeam() ? '<th scope="col">想去</th>' : ''}<th scope="col">餐廳</th><th scope="col">價格</th></tr></thead>
    ${items.map(item => `<tbody${item.id === nyeId() ? ' class="chosen"' : ''}><tr>${isTeam() ? `<td>${wantedBy(item.id).length || '–'}</td>` : ''}
      <th scope="row"><a href="#c-${item.id}">${esc(item.zh)}</a><small>原推薦第 ${1 + all.filter(other => other.rank < item.rank).length}・${esc(item.key.go)}</small>${wantedBy(item.id).length ? `<small class="names">${esc(wantedBy(item.id).map(want => nameOf(want.person)).join('、'))}想去</small>` : ''}${item.id === nyeId() ? '' : books(item.id).map(note => `<small class="booked">訂位 ${esc(note.text)}</small>`).join('')}</th>
      <td>${esc(item.key.price || '待查')}${twd(item.key.price) ? `<small>${twd(item.key.price)}</small>` : ''}</td></tr>
      <tr class="asked"><td colspan="3">${stateButton(item.id, 'seat')}${stateButton(item.id, 'open')}</td></tr></tbody>`).join('')}</table>
    ${isTeam() ? '<p class="hint">打電話問到了，點「待確認」就會換成可以或不行，全家都看得到。</p>' : ''}`;
}

function renderCounts() {
  const base = matches();
  for (const count of document.querySelectorAll('[data-count]')) {
    const { count: type } = count.dataset;
    count.textContent = base.filter(item => type === 'picked' ? isMine(item.id) || (isTeam() && wantedBy(item.id).length) : hasType(item, type)).length;
  }
  for (const button of document.querySelectorAll('.seg [data-type], .zones [data-zone], [data-tag]')) {
    const { type, zone, tag } = button.dataset;
    button.setAttribute('aria-pressed', type ? type === filters.type : zone ? zone === filters.zone : filters.tags.has(tag));
  }
  const shown = base.filter(item => hasType(item, filters.type)).length;
  $('result').textContent = !shown || filters.type === 'picked' ? ''
    : filters.type === 'nye' ? '2/5（五）晚上吃。營業和團體訂位都還要確認。'
    : filters.tags.has('easy') ? `${shown} 個，只列資料寫明平坦的。餐廳多半沒有走路資料，沒列到不代表難走。`
    : overview() ? '每區先列 3 個。'
    : `${shown} 個地方`;
  $('finder-toggle').classList.toggle('on', [...filters.tags].some(tag => tag !== 'easy') || filters.food !== 'all' || ui.near);
  return shown;
}

// 正在安排哪一天：一路跟著，可以連續加。
function renderAdding() {
  const day = dayByKey[ui.adding];
  $('adding').hidden = !day;
  if (!day) return;
  $('adding').style.cssText = dayColor(ui.adding);
  $('adding').innerHTML = `<p><b>正在安排 ${day.date}（${day.week}）</b><span>已排 ${plan[ui.adding].length} 個地方</span></p><button class="btn" type="button" data-doneadding>完成</button>`;
}
function startAdding(key) {
  ui.adding = key;
  ui.dating = '';
  clearFilters();
  history.pushState(null, '', '#find');
  setView('find');
  renderFind();
  updateMap(true);
  window.scrollTo(0, document.querySelector('.mast').offsetHeight);
}

const subTabs = base => `<div class="subseg" role="group" aria-label="想去的清單">${Object.entries(listNames()).map(([list, name]) =>
  `<button type="button" data-list="${list}" aria-pressed="${list === listNow()}">${name}<b>${base.filter(item => inList(item, list)).length}</b></button>`).join('')}</div>`;
const emptyList = {
  mine: ['還沒有想去的地方', '看到喜歡的點「想去」，會集中在這裡。這是你自己的一票，不會改到行程。'],
  all: ['還沒有人投票', '每個人點「想去」，這裡會照人數排。'],
  dated: ['還沒有排好日期的地方', '點「排進行程」選一天，就會列在這裡。']
};
function pickedList(items) {
  const list = listNow();
  const votes = (a, b) => wantedBy(b.id).length - wantedBy(a.id).length || a.id.localeCompare(b.id);
  if (!items.length) {
    const [title, text] = matches().length < spots.length && !isPlain() ? ['找不到符合的地方', '試試少一點條件。'] : emptyList[list];
    return `<div class="empty"><h3>${title}</h3><p>${text}</p><button class="btn primary" type="button" data-clear>看全部地方</button></div>`;
  }
  if (list === 'dated') return days.map(day => {
    const own = plan[day.key].map(id => place[id]).filter(item => items.includes(item));
    return own.length ? plainSection(`${day.date}（${day.week}）`, day.note, cards(own)) : '';
  }).join('');
  if (list === 'all') return plainSection('大家想去', '想去的人多的排前面', cards(items.sort(votes)));
  return plainSection('我想去', '', cards(items.sort((a, b) => Boolean(dayByKey[dayOf(a.id)]) - Boolean(dayByKey[dayOf(b.id)]) || votes(a, b))));
}

function renderFind() {
  renderAdding();
  const shown = renderCounts();
  const items = visible();
  let html;
  if (filters.type === 'picked') {
    html = subTabs(matches()) + pickedList(items);
  } else if (!shown) {
    html = '<div class="empty"><h3>找不到符合的地方</h3><p>試試少一點條件，或換個關鍵字。</p><button class="btn primary" type="button" data-clear>清除條件</button></div>';
  } else if (ui.near && ui.me) {
    html = plainSection('離我最近', '依直線距離排列', cards(items.sort((a, b) => km(ui.me, a) - km(ui.me, b))));
  } else if (filters.type === 'nye') {
    items.sort((a, b) => wantedBy(b.id).length - wantedBy(a.id).length || a.rank - b.rank || a.id.localeCompare(b.id));
    html = plainSection('年夜飯候選', isTeam() ? '想去的人多的排前面，同票照原推薦順序' : '依原推薦順序，第 2 名並列', nyeBanner() + comparison(items) + cards(items));
  } else {
    html = Object.keys(zones).map(zone => {
      const group = items.filter(item => item.zone === zone).sort(byDefault);
      return group.length ? zoneSection(zone, group) : '';
    }).join('');
  }
  $('list').innerHTML = html;
}

function toggleMore(button, id) {
  const open = !ui.open.delete(id);
  if (open) ui.open.add(id);
  const box = button.closest('.card');
  box.classList.toggle('open', open);
  button.setAttribute('aria-expanded', open);
  if (open) box.insertAdjacentHTML('beforeend', details(place[id]));
  else box.querySelector('.more').remove();
}
function toggleDating(id) {
  const old = ui.dating;
  ui.dating = old === id ? '' : id;
  redrawCards([...new Set([old, id])].filter(Boolean));
  if (ui.sheet === id) openSheet(id);
  document.querySelector(`${ui.sheet === id ? '#sheet ' : ''}[data-dating="${id}"]`)?.focus({ preventScroll: true });
}

function toggleFinder(open) {
  $('finder').classList.toggle('open', open);
  $('finder-toggle').setAttribute('aria-expanded', open);
}

function clearFilters() {
  const { list } = filters;
  Object.assign(filters, filterDefaults, { tags: new Set(), list });
  ui.near = false;
  $('near').setAttribute('aria-pressed', 'false');
  $('search').value = '';
  $('food').value = 'all';
}

function applyFilters() {
  closeSheet();
  renderFind();
  updateMap(true);
  const top = document.querySelector('.zones');
  if (document.body.dataset.pane === 'list' && top.getBoundingClientRect().top < $('controls').offsetHeight) window.scrollTo(0, top.getBoundingClientRect().top + window.scrollY - $('controls').offsetHeight);
}

function toggleNear() {
  if (ui.near) {
    ui.near = false;
    $('near').setAttribute('aria-pressed', 'false');
    return applyFilters();
  }
  if (!navigator.geolocation) return notify('這個瀏覽器不能定位。請改用 Safari 或 Chrome 開啟。');
  notify('定位中');
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    ui.me = { lat: coords.latitude, lng: coords.longitude };
    if (km(ui.me, { lat: 35.16, lng: 129.1 }) > 80) return notify('你現在不在釜山附近，到了當地再用這個排序。');
    ui.near = true;
    $('near').setAttribute('aria-pressed', 'true');
    notify('已依你的位置排序，位置只在這支手機上使用');
    applyFilters();
  }, () => notify('抓不到位置。請確認手機允許這個網站使用定位。'), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}

/* ---------- 五天 ---------- */
const dayNotesOf = key => isTeam() && dayByKey[key] ? notesOf(`d${key}`) : [];
function renderDayline(bumped = []) {
  const total = datedCount();
  const tab = ({ key = '', cls = '', title, sub, label, count, style }) => {
    const current = ui.view === 'plan' && ui.day === (key || 'all');
    const memo = dayNotesOf(key).length;
    return `<a class="day-tab${cls}${count ? ' has' : ''}" href="#plan${key && `-${key}`}" style="${style}"${current ? ' aria-current="true"' : ''} aria-label="${label}，${count} 個地方${memo ? `，${memo} 則備註` : ''}">
      <b>${title}</b><small${bumped.includes(key) ? ' class="bump"' : ''}>${count ? `${count} 處` : sub}</small>${memo ? `<i class="memo">${icons.note}</i>` : ''}</a>`;
  };
  $('dayline').innerHTML = tab({ cls: ' all', title: '全部', sub: '五天', label: '全部行程', count: total, style: '--c:var(--ink);--s:var(--s0)' }) +
    days.map(day => tab({
      key: day.key, title: day.date, sub: today === day.key ? '今天' : `${day.week}・${day.short}`,
      label: `${day.date} 週${day.week}，${day.short}`, count: plan[day.key].length, style: dayColor(day.key)
    })).join('');
  const badge = $('total');
  badge.textContent = total;
  badge.hidden = !total;
  badge.classList.remove('bump');
  if (total > ui.total && ui.total + total) { void badge.offsetWidth; badge.classList.add('bump'); }
  ui.total = total;
}

// 一天的份量：地方、停留、移動。
function loadLine(key) {
  const { ride, full } = dayLoad(key);
  return [staySummary(plan[key].map(id => place[id])), ride && `移動估 ${rideText(ride)}`, full && '<b class="heavy">這天偏滿</b>'].filter(Boolean);
}

// 一天一張票：日期、那天是什麼日子、排了哪些地方。
function dayPass(day) {
  const ids = plan[day.key];
  const { start, end } = endpoints(day.key);
  const flight = day.key === '3' ? start?.zh : day.key === '7' ? end?.zh : '';
  const alerts = ids.filter(id => alertsOf(id, day.key).length).length;
  const memo = dayNotesOf(day.key);
  return `<a class="pass" href="#plan-${day.key}" style="${dayColor(day.key)}">
    <span class="pass-date"><b>${day.date}</b><small>${today === day.key ? '今天' : `週${day.week}`}</small></span>
    <div class="pass-body"><strong>${day.note}</strong>${flight ? `<div>${esc(flight)}</div>` : ''}${day.key === '5' && !nyeId() ? '<div class="todo">年夜飯還沒決定</div>' : ''}
      ${memo.length ? `<div class="memo-line">${icons.note}<span>${esc(memo[memo.length - 1].text)}</span>${memo.length > 1 ? `<small>共 ${memo.length} 則</small>` : ''}</div>` : ''}
      ${ids.length ? `<ol>${ids.map((id, index) => `<li><b>${index + 1}</b><span>${timeTag(id)}${esc(place[id].zh)}${id === nyeId() && day.key === '5' ? '<i class="eve-tag">年夜飯</i>' : ''}${books(id).map(note => `<small>訂位 ${esc(note.text)}</small>`).join('')}</span></li>`).join('')}</ol>
      <div class="load">${loadLine(day.key).join('・')}</div>
      <span class="go">看這天${alerts ? `，${alerts} 處要注意` : ''}</span>` : '<span class="none">還沒排地方</span>'}</div></a>`;
}

/* ---------- 行程 ---------- */
// 解鎖後，每天的路線會接上住處和機場。
function endpoints(key) {
  if (!family?.hotel?.lat || !dayByKey[key]) return {};
  const home = { lat: family.hotel.lat, lng: family.hotel.lng, name: family.hotel.ko || family.hotel.zh, zh: '住處', id: 'home', icon: 'home' };
  const flight = iso => family.flights?.find(item => item.date === iso) || {};
  const airport = text => ({ ...spotPoint(place.A02), zh: text, id: 'A02', icon: 'anchor' });
  if (key === '3') return { start: airport(`${flight(dayByKey[3].iso).arr || ''} 抵達金海機場`.trim()), end: home };
  if (key === '7') return { start: home, end: airport(`金海機場${flight(dayByKey[7].iso).dep ? `，${flight(dayByKey[7].iso).dep} 起飛` : ''}`) };
  return { start: home, end: home };
}
function dayPoints(key) {
  const { start, end } = endpoints(key);
  return [start, ...plan[key].map(id => spotPoint(place[id])), end].filter(Boolean);
}

function leg(from, to) {
  const gap = km(from, to);
  const near = gap < 1;
  return `<li class="leg"><span>${near ? '走路' : '車程'}估 <b>${rideMinutes(from, to)} 分</b><small>直線 ${distance(gap)}</small></span>
    <span>${link(kakaoVia([from, to], near ? 'walk' : 'car'), near ? '走路路線' : '開車路線')}${near ? '' : link(googleTransit(from, to), '地鐵公車')}</span></li>`;
}

function fixedStop(point) {
  return `<li class="stop fixed"><span class="num stamp">${icons[point.icon]}</span><div class="stop-body"><h4>${esc(point.zh)}</h4>
    ${point.id === 'home' ? `<div class="actions">${driverButton('home')}</div>` : ''}</div></li>`;
}

function stopItem(id, key, index, nextId) {
  const item = place[id];
  const isToday = key === today;
  const isDone = isToday && done.has(id);
  const isNext = id === nextId;
  const count = plan[key].length;
  const past = skipped.has(id) ? '跳過了' : isTeam() ? '全家到了' : '到過了';
  return `<li class="stop${isDone ? ' done' : ''}${isNext ? ' next' : ''}" data-spot="${id}">
    <span class="num stamp">${isDone && !skipped.has(id) ? icons.check : index + 1}</span>
    <div class="stop-body">
      ${isNext ? '<span class="next-tag">下一站</span>' : ''}${id === nyeId() && key === '5' ? '<span class="eve-tag">年夜飯</span>' : ''}
      <div class="stop-head"><h4><button type="button" data-locate="${id}">${esc(item.zh)}</button></h4>${isDone ? '' : timeButton(id)}</div>
      ${isDone ? '' : `${item.dn ? `<p class="ko" lang="ko">${esc(item.dn)}</p>` : ''}
      ${keyList(item, ['stay', 'walk', 'hours'], [5, 5])}
      ${warning(item, key)}
      ${whoLine(id, true)}${placeNotes(id)}`}
      <div class="actions">
        ${isDone ? '' : `${driverButton(id)}
        ${link(kakaoTo(spotPoint(item)), `${icons.route}導航過去`, 'btn')}`}
        ${isToday ? `<button class="btn" type="button" data-done="${id}" aria-pressed="${isDone}">${past}</button>` : ''}
        ${isTeam() && !isDone ? `<button class="btn" type="button" data-note="${id}">記一筆</button>` : ''}
      </div>
      ${ui.editing ? `<div class="edit">
        <select data-changeday="${id}" aria-label="改日期：${esc(item.zh)}">${planKeys.map(option => `<option value="${option}"${option === key ? ' selected' : ''}>${option === '0' ? '日期未定' : `${dayLabel(option)}（${dayByKey[option].week}）`}</option>`).join('')}</select>
        <button class="btn square" type="button" data-move="${id}:-1" aria-label="往前移：${esc(item.zh)}"${index ? '' : ' disabled'}>${icons.up}</button>
        <button class="btn square" type="button" data-move="${id}:1" aria-label="往後移：${esc(item.zh)}"${index < count - 1 ? '' : ' disabled'}>${icons.down}</button>
        <button class="btn square" type="button" data-remove="${id}" aria-label="移除：${esc(item.zh)}">${icons.close}</button>
      </div>` : ''}
    </div>
  </li>`;
}

// 旅行當天最上面只放下一站，在路上不用往下找。都走完了，就接當天的終點：回住處，2/7 是去機場。
const nextStop = key => key === today ? plan[key].find(id => !done.has(id)) || '' : '';
const homePoint = () => ({ lat: family.hotel.lat, lng: family.hotel.lng, name: family.hotel.ko || family.hotel.zh });
function nextCard(key) {
  const id = nextStop(key);
  if (!id) {
    if (key === '7') return returnCard(true);
    const title = plan[key].length ? '今天的行程都走完了' : '今天還沒排地方';
    return `<section class="next-card" style="${dayColor(key)}"><h3>${title}${family?.hotel?.lat && plan[key].length ? '，回住處' : ''}</h3>
      ${family?.hotel?.lat ? `<div class="actions big">${driverButton('home', 'btn primary')}${link(kakaoTo(homePoint()), `${icons.route}回住處路線`, 'btn')}</div>` : ''}</section>`;
  }
  const item = place[id];
  return `<section class="next-card" style="${dayColor(key)}"><p class="next-top"><span class="next-tag">下一站</span>${timeOf(id) ? `<b>${timeOf(id)}</b>` : ''}</p>
    <h3>${esc(item.zh)}</h3>${item.dn ? `<p class="ko" lang="ko">${esc(item.dn)}</p>` : ''}
    ${keyList(item, ['hours'])}${warning(item, key)}${noteItems(books(id))}
    <div class="actions big">${driverButton(id, 'btn primary')}${link(kakaoTo(spotPoint(item)), `${icons.route}導航過去`, 'btn')}</div>
    <div class="actions after"><button class="btn" type="button" data-done="${id}" aria-pressed="false">${isTeam() ? '全家到了' : '到過了'}</button><button class="btn text" type="button" data-skip="${id}">跳過這站</button></div></section>`;
}

// 回程：不管 2/7 有沒有排地方都看得到。
function returnCard(live) {
  const flight = family?.flights?.find(item => item.date === dayByKey[7].iso);
  const steps = family?.steps || [];
  return `<section class="next-card return" style="${dayColor('7')}"><p class="next-top"><span class="next-tag">${live ? '今天回台灣' : '回程'}</span>${flight?.dep ? `<b>${esc(flight.dep)} 起飛</b>` : ''}</p>
    <h3>去金海機場國際線</h3>
    ${steps.length ? `<dl class="steps">${steps.map(step => `<div><dt>${esc(step.time)}</dt><dd>${esc(step.text)}</dd></div>`).join('')}</dl>`
      : `<p class="hint">起飛和出發時間，解鎖後會出現在這裡。</p>`}
    <div class="ready">${Object.entries(checkNames).map(([name, text]) => `<label><input type="checkbox" data-check="${name}"${checked.has(name) ? ' checked' : ''}><span><b>${text}</b></span></label>`).join('')}</div>
    <div class="actions big">${driverButton('airport', live ? 'btn primary' : 'btn')}${link(kakaoTo(airport), `${icons.route}導航到機場`, 'btn')}</div></section>`;
}

// 旅行當天的最上面：日期、下一站、回住處和走散時要用的。
function renderNow(loading) {
  const show = ui.view === 'plan' && today && ui.day === today && !loading;
  $('now').hidden = !show;
  if (!show) { $('now').innerHTML = ''; return; }
  const left = plan[today].filter(id => !done.has(id)).length;
  $('now').innerHTML = `${dayHead(today, left ? `今天還有 ${left} 個地方` : dayByKey[today].note)}${nextCard(today)}
    <div class="actions quick">${family?.hotel?.lat && (nextStop(today) || today === '7') ? driverButton('home', 'btn', '回住處') : ''}${family ? '<button class="btn" type="button" data-goto="meet">集合點</button>' : ''}<button class="btn" type="button" data-goto="sos-title">緊急電話</button></div>`;
}
const dayHead = (key, note) => `<div class="plan-head" style="${dayColor(key)}"><h2 id="plan-title"><b>${dayByKey[key].date}</b>週${dayByKey[key].week}</h2><span>${note}</span></div>`;

function dayLine(key) {
  const ids = plan[key];
  const nextId = nextStop(key);
  const { start, end } = endpoints(key);
  const nodes = [];
  if (start) nodes.push([start, fixedStop(start)]);
  ids.forEach((id, index) => nodes.push([spotPoint(place[id]), stopItem(id, key, index, nextId)]));
  if (end) nodes.push([end, fixedStop(end)]);
  return `<ol class="line" style="${dayColor(key)}">${nodes.map(([point, html], index) =>
    (index ? leg(nodes[index - 1][0], point) : '') + html).join('')}</ol>`;
}

// KakaoMap 一條路線最多 5 個經由點，加起終點是 7 個點，超過就分段。
function dayRoute(key) {
  const points = dayPoints(key);
  if (points.length < 3) return '';
  const parts = [];
  for (let from = 0; from < points.length - 1; from += 6) parts.push(points.slice(from, from + 7));
  return parts.map((part, index) =>
    link(kakaoVia(part, 'car'), `${icons.route}整天路線${parts.length > 1 ? ` ${index + 1}` : ''}`, 'btn')).join('');
}

// 有人想去、還沒排日期的。看某一天時，一按就排進那天。
function unsetList(title, key = '') {
  if (!plan[0].length) return '';
  return `<section class="pending"><h3>${title}</h3><ul>${plan[0].map(id => `<li><div><div><h4><a href="#c-${id}">${esc(place[id].zh)}</a></h4><p>${esc([zones[place[id].zone].name, place[id].key.stay && `停留 ${place[id].key.stay}`].filter(Boolean).join('・'))}</p></div>
    ${key ? `<button class="btn" type="button" data-setday="${id}:${key}" aria-label="把${esc(place[id].zh)}排進 ${dayLabel(key)}">${icons.plus}${dayLabel(key)}</button>` : ''}
    <button class="drop" type="button" data-remove="${id}" aria-label="移除：${esc(place[id].zh)}">${icons.close}</button></div>${whoLine(id)}${key ? '' : dayPicker(id)}</li>`).join('')}</ul></section>`;
}

function exportPanel() {
  if (!ui.exporting) return '';
  return `<div class="export">
    <p><strong>匯入 Google「我的地圖」，家人就能在 Google 地圖 App 看到同一組標記。</strong></p>
    <ol><li>下載檔案（標記照日期分色、編號）。</li><li>用電腦開 ${link('https://www.google.com/maps/d/', 'Google 我的地圖')}，建立新地圖，按「匯入」選這個檔。</li><li>在地圖上按「分享」，把連結傳給家人。</li></ol>
    ${family ? '<label><input type="checkbox" id="export-home">也放進住處位置</label>' : ''}
    <div class="actions"><button class="btn primary" type="button" data-kml>下載 KML 檔</button></div>
  </div>`;
}

function renderShared() {
  const box = $('shared');
  box.hidden = !ui.shared;
  if (!ui.shared) return;
  const count = planKeys.flatMap(key => ui.shared[key]).length;
  const dated = days.filter(day => ui.shared[day.key].length).map(day => day.date).join('、');
  if (isTeam()) {
    box.innerHTML = `<p><strong>這支手機有 ${count} 個地方還不在全家的行程裡${dated ? `，排了 ${dated}` : ''}。</strong><br>${planKeys.flatMap(key => ui.shared[key]).map(id => esc(place[id].zh)).join('、')}</p>
      <div class="actions"><button class="btn primary" type="button" data-shared="merge">加進全家的行程</button><button class="btn" type="button" data-shared="ignore">不用</button></div>`;
    return;
  }
  box.innerHTML = `<p><strong>家人傳來一份行程：${count} 個地方${dated ? `，排了 ${dated}` : ''}。</strong><br>你自己已經有一份，要怎麼處理？</p>
    <div class="actions"><button class="btn" type="button" data-shared="replace">換成這份</button><button class="btn" type="button" data-shared="merge">把沒有的加進來</button><button class="btn" type="button" data-shared="ignore">不用</button></div>`;
}

function renderPlan() {
  renderShared();
  const total = allPicked().length;
  const key = ui.day;
  const day = dayByKey[key];
  const live = Boolean(day) && key === today;
  const share = '<button class="btn" type="button" data-share>傳給家人</button>';
  const summary = parts => parts.length ? `<ul class="plan-sum">${parts.filter(Boolean).map(text => `<li>${text}</li>`).join('')}</ul>` : '';
  const loading = !total && FamilyCloud.on && !FamilyCloud.ready && !['offline', 'denied'].includes(FamilyCloud.state);
  const line = '<p class="team" data-team></p>';
  let html;
  if (loading) {
    html = `${line}<div class="empty"><h3>正在載入全家的行程</h3></div>`;
  } else if (day) {
    // 每一天都有同一套工具，有沒有排地方都一樣。
    const ids = plan[key];
    const memo = `d${key}`;
    const points = dayPoints(key);
    html = `${live ? '' : dayHead(key, day.note)}${line}
      <div class="toolbar"><div class="actions main"><button class="btn${live ? '' : ' primary'}" type="button" data-adddays="${key}">${icons.plus}新增地點</button><button class="btn" type="button" data-note="${memo}">${icons.note}記這天的事</button></div>
      ${ids.length ? `<div class="actions tools">${dayRoute(key)}${ids.length > 1 ? '<button class="btn" type="button" data-sort>依距離排順路</button>' : ''}<button class="btn" type="button" data-edit aria-pressed="${ui.editing}">調整</button>${share}</div>` : ''}</div>
      ${dayNotesOf(key).length ? `<section class="board memo-board"><h3>這天的備註</h3>${noteItems(notesOf(memo))}</section>` : ''}
      ${nyeReminder(key)}${key === '7' && !(live && !nextStop(key)) ? returnCard(false) : ''}
      ${ids.length ? summary([`${ids.length} 個地方`, ...loadLine(key)]) : '<div class="empty small"><p>這天還沒排地方。按「新增地點」可以一次加好幾個。</p></div>'}
      ${ids.length || (points.length && ['3', '7'].includes(key)) ? dayLine(key) : ''}
      ${unsetList('還沒排日期', key)}`;
  } else if (key === '0') {
    html = `<div class="plan-head"><h2 id="plan-title">日期未定</h2></div>${unsetList('點日期就會排進那天') || '<div class="empty"><h3>都排好日期了</h3><a class="btn primary" href="#plan">看全部行程</a></div>'}`;
  } else {
    const dated = datedCount();
    const used = days.filter(item => plan[item.key].length).length;
    const passes = `<section class="trip-days"><h3 class="sr-only">每一天</h3><div class="passes">${days.map(dayPass).join('')}</div></section>`;
    html = `${line}${newsLine()}<div class="plan-head"><h2 id="plan-title">全部行程</h2></div>
      ${dated ? `${summary([`${dated} 個地方`, `排了 ${used} 天`, plan[0].length && `${plan[0].length} 個還沒排`])}
      <div class="toolbar"><div class="actions">${share}<button class="btn" type="button" data-export aria-expanded="${ui.exporting}">匯出到 Google 地圖</button></div>${exportPanel()}</div>`
      : `<div class="empty"><h3>排行程的步驟</h3><ol><li>在「找地方」看到喜歡的，點「想去」。</li><li>點下面任何一天，按「新增地點」。</li><li>填上幾點到，順序會自己排好${isTeam() ? '，全家都看得到' : ''}。</li></ol><a class="btn primary" href="#find">去找地方</a></div>`}
      ${passes}
      ${unsetList('還沒排日期，點一下就排進去')}
      ${noteSection('trip', '留言板', '寫留言')}${recentSection()}`;
  }
  renderNow(loading);
  $('plan-body').innerHTML = html;
  renderTeamLines();
  document.body.classList.toggle('no-stops', !planMarkers().length);
  $('passes').innerHTML = days.map(dayPass).join('');
  renderMeet();
  renderLocked();
}

function redrawCards(ids) {
  for (const id of ids) {
    const old = $('list').querySelector(`#c-${id}`);
    if (old) old.outerHTML = card(place[id]);
  }
}

// 行程有變動時，只重畫受影響的部分，保留捲動位置與鍵盤焦點。
function refreshPlan(changed, bumped, refit = true) {
  const active = document.activeElement;
  const scope = active?.closest('#list, #plan-body, #sheet, #now')?.id;
  const attribute = ['pick', 'setday', 'changeday', 'note', 'time', 'nye', 'state'].find(name => active?.dataset?.[name]);
  const selector = attribute && scope ? `#${scope} [data-${attribute}="${active.dataset[attribute]}"]` : '';
  renderDayline(bumped);
  if (['picked', 'nye'].includes(filters.type)) renderFind();
  else {
    renderAdding();
    renderCounts();
    redrawCards(changed);
  }
  renderPlan();
  updateMap(refit && ui.view === 'plan');
  if (ui.sheet) openSheet(ui.sheet);
  if (selector) document.querySelector(selector)?.focus({ preventScroll: true });
}

// 還沒解鎖就先說清楚：現在選的家人看不到。
function renderLocked() {
  const show = FamilyCloud.available && !FamilyCloud.on && !family && ['locked', 'wrong', 'offline'].includes(vaultState);
  $('locked').hidden = !show || Boolean(ui.adding);
}

// 走散時要看的：住處和集合點，都只給解鎖的家人。
function renderMeet() {
  $('meet').innerHTML = !family ? '<p class="hint">住處地址和走散集合點，解鎖後會出現在這裡。</p>'
    : `<section class="stay"><h4>回住處</h4><div class="actions">${driverButton('home', 'btn primary')}${family.hotel?.tel ? `<a class="btn" href="tel:${esc(family.hotel.tel.replace(/[^\d+]/g, ''))}">打給住處</a>` : ''}</div></section>
      ${isTeam() ? `<section class="stay meet"><h4>走散了在哪裡集合</h4>${noteItems(notesOf('meet')) || '<p class="none">還沒有人寫。</p>'}<button class="btn" type="button" data-note="meet">${notesOf('meet').length ? '再寫一則' : '寫集合點'}</button></section>` : ''}`;
}

/* ---------- 班機與住處 ---------- */
function renderFamily() {
  const box = $('family');
  renderLocked();
  renderMeet();
  if (vaultState === 'none') {
    box.innerHTML = '<div class="lock"><p>還沒有放上班機與住處資料。</p></div>';
  } else if (!family) {
    box.innerHTML = `<div class="lock">
      <p>班機、住處和回程時間已經加密，只有家人看得到。請點 LINE 群組裡的解鎖連結，或在這裡輸入解鎖碼。${FamilyCloud.available ? '解鎖後，選地方、改日期和留言都會和全家同步。' : ''}</p>
      <form id="unlock"><label class="sr-only" for="code">解鎖碼</label>
        <input id="code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="解鎖碼">
        <button class="btn primary" type="submit"${vaultState === 'working' ? ' disabled' : ''}>${vaultState === 'working' ? '解鎖中' : '解鎖'}</button></form>
      ${vaultState === 'wrong' ? '<p class="error" role="alert">解鎖碼不對。請從 LINE 群組重新複製，共 16 個字。</p>' : ''}
      ${vaultState === 'offline' ? '<p class="error" role="alert">加密資料下載失敗，請檢查網路後重新整理。</p>' : ''}
    </div>`;
  } else {
    const { flights = [], hotel = {}, steps = [], notes = [] } = family;
    const side = (time, where, label) => `<div>${time ? `<time>${esc(time)}</time>` : `<span class="tbd">${label}時間未填</span>`}<span>${esc(where || (label === '起飛' ? '出發機場未填' : '抵達機場未填'))}</span></div>`;
    const sentences = text => (text || '').split(/(?<=。)/).map(part => part.trim().replace(/。$/, '')).filter(Boolean);
    const bullets = list => list.length ? `<ul class="bullets">${list.map(text => `<li>${esc(text)}</li>`).join('')}</ul>` : '';
    const lines = [
      ['地址', [hotel.ko, hotel.addrKo].filter(Boolean).join('　'), 'ko'], ['中文', hotel.addrZh],
      ['入住', hotel.checkin], ['退房', hotel.checkout]
    ].filter(([, value]) => value);
    box.innerHTML = `<div class="trip"><p class="team" data-team></p>
      ${flights.map(flight => {
        const day = days.find(item => item.iso === flight.date);
        return `<section class="ticket" style="${dayColor(day?.key || '0')}"><header><span>${esc(flight.dir)}${flight.airline || flight.no ? `・${esc([flight.airline, flight.no].filter(Boolean).join(' '))}` : ''}</span><b>${day ? `${day.date}（${day.week}）` : esc(flight.date)}</b></header>
          <div class="hop">${side(flight.dep, flight.from, '起飛')}<i></i>${side(flight.arr, flight.to, '抵達')}</div>${flight.note ? `<p>${esc(flight.note)}</p>` : ''}</section>`;
      }).join('')}
      <section class="stay"><h4>${esc(hotel.zh)}</h4>
        <dl class="key wide">${lines.map(([label, value, lang]) => `<div><dt>${label}</dt><dd${lang ? ` lang="${lang}"` : ''}>${esc(value)}</dd></div>`).join('')}</dl>
        <div class="actions">${driverButton('home', 'btn primary')}${hotel.lat ? link(kakaoTo({ lat: hotel.lat, lng: hotel.lng, name: hotel.ko || hotel.zh }), `${icons.route}回住處路線`, 'btn') : ''}</div>
        ${bullets(sentences(hotel.note))}</section>
      ${steps.length ? `<section class="stay"><h4>2/7 回程</h4><dl class="steps">${steps.map(step => `<div><dt>${esc(step.time)}</dt><dd>${esc(step.text)}</dd></div>`).join('')}</dl></section>` : ''}
      ${notes.length ? `<section class="stay"><h4>交通與提醒</h4>${bullets(notes.flatMap(sentences))}</section>` : ''}
      <div class="actions"><button class="btn share" type="button" data-sharecode>傳解鎖連結給家人</button><button class="btn" type="button" data-lock>在這支手機上鎖</button><a class="btn" href="./family-edit.html">修改內容</a></div>
    </div>`;
    renderTeamLines();
  }
}

async function unlock(code, announce) {
  if (!vaultFile) return;
  vaultState = 'working';
  renderFamily();
  try {
    family = await FamilyVault.decrypt(vaultFile, code);
    vaultState = 'open';
    write(codeKey, FamilyVault.normalize(code));
    startTeam(code);
    if (announce) notify('已解鎖，這支手機會記住');
  } catch {
    if (family) {
      vaultState = 'open';
      notify('這條連結的解鎖碼不對，維持原本的內容');
    } else {
      vaultState = announce ? 'wrong' : 'locked';
      if (!announce) { write(codeKey, null); if (FamilyCloud.on) stopTeam(); }
    }
  }
  renderFamily();
  renderPlan();
  redrawCards([...plan[3], ...plan[7]]);
  updateMap(true);
}

async function loadVault(linkCode) {
  try {
    const response = await fetch('./vault.json', { cache: 'no-cache' });
    if (response.status === 404) vaultState = 'none';
    else if (!response.ok) throw new Error(String(response.status));
    else {
      vaultFile = await response.json();
      vaultState = 'locked';
    }
  } catch {
    vaultState = 'offline';
  }
  renderFamily();
  if (!vaultFile) return;
  const saved = read(codeKey, '');
  if (saved) await unlock(saved, false);
  if (linkCode && !(family && FamilyVault.normalize(linkCode) === saved)) await unlock(linkCode, true);
}

/* ---------- 給司機看 ---------- */
const hospital = { zh: '海雲台白醫院（急診）', dn: '인제대학교 해운대백병원 응급실', da: '부산 해운대구 해운대로 875', tel: '051-797-0100', search: '인제대학교 해운대백병원' };
const airport = { zh: '金海機場國際線', dn: '김해국제공항 국제선', da: place.A02.da, name: '김해국제공항 국제선', lat: place.A02.lat, lng: place.A02.lng };
function openDriver(id) {
  const target = id === 'airport' ? airport : id === 'home'
    ? { zh: '住處', dn: family.hotel.ko || family.hotel.zh, da: family.hotel.addrKo, tel: family.hotel.tel, lat: family.hotel.lat, lng: family.hotel.lng }
    : id === 'hospital' ? hospital : place[id];
  const text = [target.dn, target.da].filter(Boolean).join('\n');
  const dialog = $('driver');
  dialog.innerHTML = `<header><p lang="ko">여기로 가 주세요</p><p>請載我到這裡</p></header>
    <div class="addr"><h2 class="zh" id="driver-name">${esc(target.zh)}</h2>
      ${target.dn ? `<p class="n" lang="ko">${esc(target.dn)}</p>` : ''}
      ${target.da ? `<p class="${target.dn ? 'a' : 'n'}" lang="ko">${esc(target.da)}</p>` : '<p class="zh">這裡沒有門牌地址。司機找不到時，開 Kakao 地圖給他看位置。</p>'}</div>
    <footer><button class="btn" type="button" data-copytext="${esc(text)}">複製韓文</button>
      ${link(target.search ? `https://map.kakao.com/link/search/${encodeURIComponent(target.search)}` : `https://map.kakao.com/link/map/${kakaoPart({ name: target.dn || target.zh, lat: target.lat, lng: target.lng })}`, 'Kakao 地圖', 'btn')}
      ${target.tel ? `<a class="btn" href="tel:${esc(target.tel.replace(/-/g, ''))}" aria-label="打電話 ${esc(target.tel)}">打電話</a>` : ''}
      <button class="btn primary" type="button" data-closedriver${target.tel ? '' : ' style="grid-column: 1 / -1"'}>關閉</button></footer>`;
  dialog.showModal();
  dialog.querySelector('[data-closedriver]').focus();
}

/* ---------- 地圖 ---------- */
let map;
let clusterLayer;
let planLayer;
let needsFit = false;
let markerById = new Map();

function initMap() {
  if (!window.L) {
    $('map').querySelector('p').textContent = '地圖暫時載不到，可以從每個地方的「Google 地圖」開啟。';
    return;
  }
  $('map').replaceChildren();
  map = L.map('map', { maxZoom: 19, zoomControl: false, zoomAnimation: !matchMedia('(prefers-reduced-motion: reduce)').matches })
    .setView([35.16, 129.11], 12);
  L.control.zoom({ position: 'topleft', zoomInTitle: '放大', zoomOutTitle: '縮小' }).addTo(map);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  });
  let failures = 0;
  tiles.on('loading', () => { failures = 0; });
  tiles.on('tileerror', () => { failures += 1; });
  tiles.on('load', () => { $('tile-note').hidden = failures === 0; });
  tiles.addTo(map);
  clusterLayer = L.MarkerClusterGroup ? new L.MarkerClusterGroup({
    animate: false, maxClusterRadius: 40, showCoverageOnHover: false,
    iconCreateFunction: cluster => L.divIcon({ className: 'pin', html: `<span class="cluster">${cluster.getChildCount()}</span>`, iconSize: [44, 44] })
  }) : L.layerGroup();
  clusterLayer.addTo(map);
  planLayer = L.layerGroup().addTo(map);
  map.on('click', closeSheet);
  $('fit').hidden = false;
  $('fit').addEventListener('click', () => { closeSheet(); needsFit = true; fitMap(); });
  new ResizeObserver(() => { map.invalidateSize(); fitMap(); }).observe($('map'));
}

function pin(point, html, label, onClick, zIndexOffset = 0) {
  const marker = L.marker([point.lat, point.lng], {
    title: label, alt: label, riseOnHover: true, zIndexOffset,
    icon: L.divIcon({ className: 'pin', html, iconSize: [44, 44] })
  });
  marker.on('add', () => marker.getElement()?.setAttribute('aria-label', label));
  if (onClick) marker.on('click', onClick);
  return marker;
}

function planMarkers() {
  const keys = ui.day === 'all' ? planKeys : [ui.day];
  return keys.flatMap(key => plan[key].map((id, index) => ({ id, key, index })));
}

let fitPoints = [];
function updateMap(refit) {
  if (!map) return;
  clusterLayer.clearLayers();
  planLayer.clearLayers();
  markerById = new Map();
  if (ui.view === 'plan') {
    const stops = planMarkers();
    const css = getComputedStyle(document.documentElement);
    for (const key of ui.day === 'all' ? days.map(day => day.key) : [ui.day]) {
      if (!dayByKey[key] || !plan[key].length) continue;
      const path = dayPoints(key).filter(point => ui.day !== 'all' || point.icon !== 'anchor').map(point => [point.lat, point.lng]);
      planLayer.addLayer(L.polyline(path, { color: '#fffdf8', weight: 9, opacity: .95, interactive: false }));
      planLayer.addLayer(L.polyline(path, { color: css.getPropertyValue(`--d${key}`).trim(), weight: 5, interactive: false }));
    }
    for (const { id, key, index } of stops) {
      const item = place[id];
      const label = key === '0' ? `${item.zh}，日期未定` : `${dayLabel(key)} 第 ${index + 1} 站：${item.zh}`;
      const isDone = key === today && done.has(id);
      const marker = pin(item, `<span class="post${isDone ? ' done' : ''}" style="${dayColor(key)}">${key === '0' ? '?' : index + 1}</span>`, label, () => openSheet(id), 200);
      markerById.set(id, marker);
      planLayer.addLayer(marker);
    }
    fitPoints = stops.map(stop => place[stop.id]);
    const { start, end } = endpoints(ui.day);
    fitPoints.push(...[start, end].filter(Boolean));
    if (stops.length && start?.id === 'A02') planLayer.addLayer(pin(start, `<span class="anchor">${icons.anchor}</span>`, '金海機場'));
    if (stops.length && end?.id === 'A02') planLayer.addLayer(pin(end, `<span class="anchor">${icons.anchor}</span>`, '金海機場'));
  } else {
    const items = visible();
    for (const item of items) {
      const key = dayOf(item.id);
      const marker = pin(item, key ? `<span class="post" style="${dayColor(key)}">${key === '0' ? icons.heart : dayLabel(key)}</span>`
        : `<span class="${item.type === 'anchor' ? 'anchor' : `dot ${item.type}${item.nye ? ' nye' : ''}`}">${icons[item.type]}</span>`,
        `${item.zh}${key ? `，${key === '0' ? '有人想去' : `排在 ${dayLabel(key)}`}` : ''}`, () => { openSheet(item.id); revealCard(item.id); }, key ? 200 : 0);
      markerById.set(item.id, marker);
      (key ? planLayer : clusterLayer).addLayer(marker);
    }
    const inTown = items.filter(item => item.id !== 'A02');
    fitPoints = inTown.length ? inTown : items;
  }
  if (family?.hotel?.lat) planLayer.addLayer(pin(family.hotel, `<span class="home">${icons.home}</span>`, '住處', () => openDriver('home'), 100));
  if (ui.me && ui.near) planLayer.addLayer(pin(ui.me, '<span class="me"></span>', '你的位置'));
  if (refit) { needsFit = true; fitMap(); }
}

function fitMap() {
  if (!map || !needsFit || !$('map').offsetWidth || !fitPoints.length) return;
  needsFit = false;
  map.invalidateSize();
  map.fitBounds(fitPoints.map(point => [point.lat, point.lng]), { padding: [38, 38], maxZoom: 15, animate: false });
}

function closeSheet() {
  ui.sheet = '';
  $('sheet').hidden = true;
  markPin(ui.hover);
  document.querySelector('.card.chosen')?.classList.remove('chosen');
}

// 桌機：滑過卡片，地圖上的標記放大；點標記，清單捲到那張卡片。
function markPin(id) {
  document.querySelector('.pin.active')?.classList.remove('active');
  const marker = markerById.get(id);
  if (!marker) return;
  const shown = marker.getElement() ? marker : clusterLayer.hasLayer(marker) && clusterLayer.getVisibleParent?.(marker);
  shown?.getElement?.()?.classList.add('active');
}
function revealCard(id) {
  if (!wide.matches) return;
  document.querySelector('.card.chosen')?.classList.remove('chosen');
  const box = $(`c-${id}`);
  if (!box) return;
  box.classList.add('chosen');
  box.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function openSheet(id) {
  const item = place[id];
  const key = dayOf(id);
  ui.sheet = id;
  $('sheet').innerHTML = `<div class="sheet-top"><div><h3>${esc(item.zh)}</h3>${item.dn ? `<p class="ko" lang="ko">${esc(item.dn)}</p>` : ''}</div>
    ${pickButton(id)}<button class="btn square" type="button" data-closesheet aria-label="關閉">${icons.close}</button></div>
    ${warnings(dayByKey[key] ? alertsOf(id, key) : ui.adding ? dayNotes(item, ui.adding) : [])}${noteItems(books(id))}
    ${keyList(item, key ? ['go', 'stay', 'price', 'walk'] : undefined)}
    ${ui.view === 'find' && ui.dating === id && !ui.adding ? dayPicker(id) : ''}
    <div class="actions">${ui.view === 'find' ? dayButton(id) : ''}${driverButton(id)}${link(kakaoTo(spotPoint(item)), `${icons.route}導航過去`, 'btn')}<a class="btn" href="#c-${id}">看介紹</a></div>`;
  $('sheet').hidden = false;
  markPin(id);
}

function locate(id) {
  if (!map) return notify('地圖暫時載不到，請改用 Google 地圖開啟。');
  if (ui.view === 'find' && !wide.matches && document.body.dataset.pane === 'list') {
    history.pushState(null, '', '#map');
    setView('find', null, 'map');
  }
  if (!wide.matches && ui.view === 'plan') window.scrollTo({ top: 0 });
  requestAnimationFrame(() => {
    map.invalidateSize();
    needsFit = false;
    const marker = markerById.get(id);
    if (!marker) return;
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), 17), { animate: false });
    openSheet(id);
  });
}

/* ---------- 換頁 ---------- */
const onList = () => ui.view === 'find' && document.body.dataset.pane === 'list';
function setView(view, day, pane = 'list') {
  const wasList = onList();
  if (ui.view === 'plan' && ui.day === 'all') markSeen();
  if (wasList) ui.findScroll = window.scrollY;
  // 離開找地方，就結束「正在安排」。
  if (view === 'plan' && ui.adding) { ui.adding = ''; renderFind(); }
  ui.view = view;
  if (day) ui.day = day;
  document.body.dataset.view = view;
  document.body.dataset.pane = view === 'find' && !wide.matches ? pane : 'list';
  for (const name of ['find', 'plan', 'info']) $(`view-${name}`).hidden = name !== view;
  const current = document.body.dataset.pane === 'map' ? 'map' : view;
  for (const tab of document.querySelectorAll('[data-nav]')) {
    if (tab.dataset.nav === current) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  closeSheet();
  renderDayline();
  if (view !== 'find') renderPlan();
  else { renderLocked(); $('now').hidden = true; }
  updateMap(true);
  if (onList()) { if (!wasList) window.scrollTo(0, ui.findScroll); }
  else window.scrollTo(0, Math.min(window.scrollY, document.querySelector('.mast').offsetHeight));
}

function showCard(id) {
  if (zoneOfDistrict[id]) {
    clearFilters();
    filters.zone = zoneOfDistrict[id];
    setView('find');
    return applyFilters();
  }
  if (!place[id]) return setView('find');
  if (!$(`c-${id}`)) { clearFilters(); filters.zone = place[id].zone || 'all'; renderFind(); }
  setView('find');
  const target = $(`c-${id}`);
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
  target.classList.add('flash');
  setTimeout(() => target.classList.remove('flash'), 1800);
}

function route() {
  const hash = location.hash.slice(1);
  if (hash.startsWith('p=')) {
    history.replaceState(null, '', '#plan');
    receivePlan(hash.slice(2));
    return setView('plan', 'all');
  }
  if (hash.startsWith('k=')) {
    const code = decodeURIComponent(hash.slice(2));
    history.replaceState(null, '', '#info');
    setView('info');
    if (vaultFile) unlock(code, true);
    return code;
  }
  const spot = hash.match(/^c-([A-Z]\d{2})$/i);
  if (spot) return showCard(spot[1].toUpperCase());
  const day = hash.match(/^plan(?:-([034567]))?$/);
  if (day) return setView('plan', day[1] || 'all');
  if (hash === 'info') return setView('info');
  if (hash === 'map') return setView('find', null, 'map');
  if (!hash && today) return setView('plan', today);
  setView('find');
}

/* ---------- 事件 ---------- */
document.addEventListener('click', event => {
  const target = event.target.closest('button, a');
  if (!target) return;
  const data = target.dataset;
  if (data.pick) togglePick(data.pick);
  else if (data.remove) dropStop(data.remove);
  else if (data.setday) setDay(...data.setday.split(':'));
  else if (data.dating) toggleDating(data.dating);
  else if (data.adddays) startAdding(data.adddays);
  else if ('doneadding' in data) { const day = ui.adding; history.pushState(null, '', `#plan-${day}`); setView('plan', day); }
  else if (data.choice !== undefined) { $('ask').close(); if (data.choice) choices[data.choice].run(); }
  else if (data.tag) { if (!filters.tags.delete(data.tag)) filters.tags.add(data.tag); applyFilters(); }
  else if (data.list) { filters.list = data.list; applyFilters(); }
  else if (data.goto) {
    history.pushState(null, '', '#info');
    setView('info');
    $(data.goto).scrollIntoView();
  }
  else if ('big' in data) setBig(!document.documentElement.classList.contains('big'));
  else if (data.type) { filters.type = data.type; if (data.type === 'visit') filters.food = $('food').value = 'all'; applyFilters(); }
  else if (data.zone) { filters.zone = data.zone; applyFilters(); }
  else if ('unlock' in data) askUnlock();
  else if ('clear' in data) { clearFilters(); applyFilters(); }
  else if (data.locate) locate(data.locate);
  else if (data.driver) openDriver(data.driver);
  else if ('closedriver' in data) $('driver').close();
  else if ('closesheet' in data) closeSheet();
  else if (data.line) copy(placePayload(place[data.line]), '已複製，可以貼到 LINE');
  else if (data.copytext) copy(data.copytext, '已複製韓文');
  else if (data.more) toggleMore(target, data.more);
  else if ('share' in data) sharePlan();
  else if ('edit' in data) { ui.editing = !ui.editing; renderPlan(); document.querySelector('[data-edit]')?.focus(); }
  else if ('export' in data) { ui.exporting = !ui.exporting; renderPlan(); document.querySelector('[data-export]')?.focus(); }
  else if ('kml' in data) exportKml($('export-home')?.checked);
  else if ('sort' in data) previewSort(ui.day);
  else if (data.move) { const [id, step] = data.move.split(':'); moveStop(id, Number(step)); }
  else if (data.done) setDone(data.done, !done.has(data.done));
  else if (data.skip) setDone(data.skip, true, true);
  else if (data.shared) {
    if (isTeam() && data.shared === 'merge') withMe(() => takeShared('merge'));
    else takeShared(data.shared);
  }
  else if ('sharecode' in data) send(`釜山班機與住處（只給家人）\n${shareUrl('k=' + read(codeKey, ''))}`, '解鎖連結已複製，只貼到家人的群組');
  else if ('lock' in data) {
    if (FamilyCloud.pending()) return notify(`還有 ${FamilyCloud.pending()} 筆修改沒送出，連上網路後再上鎖。`);
    write(codeKey, null);
    family = null;
    vaultState = 'locked';
    if (FamilyCloud.on) stopTeam();
    renderFamily();
    updateMap(true);
    notify('已上鎖');
  }
});

document.addEventListener('change', event => {
  const { changeday, check } = event.target.dataset;
  if (changeday) {
    const { value } = event.target;
    event.target.value = dayOf(changeday); // 先擺回去，確認後才會真的換
    setDay(changeday, value);
  }
  else if (check) {
    const on = event.target.checked;
    if (isTeam()) { event.target.checked = !on; return setTeamCheck(check, on); }
    checked[on ? 'add' : 'delete'](check);
    write(checkKey, [...checked]);
    renderChecks();
  }
});
document.addEventListener('pointerover', event => {
  if (event.pointerType !== 'mouse' || !wide.matches || !map) return;
  const id = event.target.closest?.('[data-spot]')?.dataset.spot || '';
  if (id === ui.hover) return;
  ui.hover = id;
  markPin(id || ui.sheet);
});

// 到了、跳過：全家共用時是全家一起的狀態，按錯可以復原。
function setDone(id, on, skip = false) {
  const message = `${skip ? '跳過' : on ? isTeam() ? '全家到了' : '到過了' : '改回還沒去'}：${place[id].zh}`;
  if (isTeam()) return withMe(() => commit({ [`c_done-${id}`]: { on, skip: on && skip, by: team.me, at: Date.now() } }, message, true));
  const save = (value, passed) => {
    done[value ? 'add' : 'delete'](id);
    skipped[value && passed ? 'add' : 'delete'](id);
    write(doneKey, [...done]);
    write(skipKey, [...skipped]);
    renderPlan();
    updateMap(false);
    document.querySelector(`[data-done="${id}"]`)?.focus({ preventScroll: true });
  };
  save(on, skip);
  notify(message, () => save(!on, false));
}

function setBig(on) {
  document.documentElement.classList.toggle('big', on);
  $('big').setAttribute('aria-pressed', on);
  write(bigKey, on || null);
  map?.invalidateSize();
}
document.addEventListener('submit', event => {
  if (event.target.id !== 'unlock') return;
  event.preventDefault();
  if ($('code').value.trim()) unlock($('code').value, true);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !document.querySelector('dialog[open]')) closeSheet();
});
$('finder-toggle').addEventListener('click', () => toggleFinder(!$('finder').classList.contains('open')));
wide.addEventListener('change', route);
$('near').addEventListener('click', toggleNear);
$('search').addEventListener('input', () => { filters.query = $('search').value; applyFilters(); });
for (const category of [...new Set(spots.filter(item => item.type === 'eat').map(item => item.cat))].sort((a, b) => a.localeCompare(b, 'zh-Hant'))) {
  $('food').add(new Option(category, category));
}
$('food').addEventListener('change', () => {
  filters.food = $('food').value;
  if (filters.food !== 'all' && filters.type === 'visit') filters.type = 'eat';
  applyFilters();
});
/* ---------- 啟動 ---------- */
try {
  initMap();
} catch {
  map?.remove();
  map = undefined;
  $('map').innerHTML = '<p class="map-message">地圖暫時載不到，可以從每個地方的「Google 地圖」開啟。</p>';
}
if (read(bigKey, false)) setBig(true);
plan = cleanPlan(plan);
for (const { key } of days) plan[key] = byTime(plan[key]);
renderChecks();
renderFind();
renderFamily();
if (read(codeKey, '')) startTeam(read(codeKey, ''));
const linkCode = route();
loadVault(linkCode);
addEventListener('hashchange', () => { if ($('ask').open) $('ask').close(); route(); });
// 手機沒關頁面就過了一天：重新整理，換成新的今天。
document.addEventListener('visibilitychange', () => {
  if (document.hidden || params.get('today') || koreaDate() === todayIso || document.querySelector('dialog[open]')) return;
  if (location.hash === `#plan-${today}`) history.replaceState(null, '', location.pathname + location.search);
  location.reload();
});
// 開過一次之後，沒有網路也打得開（行程、住處和韓文地址都在手機裡）。
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
