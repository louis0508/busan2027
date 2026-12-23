'use strict';

/* ---------- 資料與小工具 ---------- */
const $ = id => document.getElementById(id);
const place = Object.fromEntries(PLACES.map(item => [item.id, item]));
const spots = PLACES.filter(item => item.cat !== 'district');
const zones = {
  A: { name: '海雲台', about: 'A03' },
  B: { name: '廣安里・Centum・南區', about: 'A04' },
  C: { name: '南浦・影島・西面', about: 'A05' },
  D: { name: '東釜山・機張', about: 'A06' },
  '': { name: '機場', about: '' }
};
const zoneOfDistrict = { A03: 'A', A04: 'B', A05: 'C', A06: 'D' };
const settings = { indoor: '室內', outdoor: '戶外', mixed: '室內＋戶外' };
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
  car: svg('<path d="M4 16.500v-4l2.2-5.500h11.600L20 12.500v4zM4 12.500h16M7 16.500V19M17 16.500V19"/>'),
  route: svg('<circle cx="6" cy="18.5" r="2.5"/><circle cx="18" cy="5.5" r="2.5"/><path d="M8.5 18.500H15a3.3 3.3 0 0 0 0-6.500H9a3.3 3.3 0 0 1 0-6.500h6.5"/>'),
  map: svg('<path d="m3.5 6.5 5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2zM9 4.500v13M15 6.500v13"/>'),
  list: svg('<path d="M8.5 6.500H20M8.5 12H20M8.5 17.500H20M4 6.500h.01M4 12h.01M4 17.500h.01"/>')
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
const todayIso = params.get('today') || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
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
// 舊版的「收藏」直接變成還沒排日期的地方。
let plan = cleanPlan(read(planKey, null) || { 0: read('busan-saved-v1', []) });
const done = new Set(read(doneKey, []));
const checked = new Set(read(checkKey, []));

const filterDefaults = { type: 'all', zone: 'all', setting: 'all', food: 'all', query: '' };
const filters = { ...filterDefaults };
const ui = { view: 'find', day: 'all', editing: false, exporting: false, shared: null, me: null, near: false, findScroll: 0, sheet: '' };
let family = null;
let vaultFile = null;
let vaultState = 'loading';

const dayOf = id => planKeys.find(key => plan[key].includes(id)) || '';
const allPicked = () => planKeys.flatMap(key => plan[key]);
const dayColor = key => `--c:var(--d${key || 0})`;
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
function dayNote(item, key) {
  if (!dayByKey[key]) return '';
  const text = item.closure;
  const notes = [];
  const eve = /(?<!\d)2\/5/.test(text);
  if (item.id === 'V32' && key !== '6') notes.push('無人機秀冬季通常只在週六');
  const benign = !text || text === '開放' || text.startsWith('2/3–2/7') || text.startsWith('大景點');
  if (!benign) {
    const both = /(?<!\d)2\/6[–-]2\/7/.test(text) || (/春節|連假/.test(text) && !text.startsWith('2/7'));
    if ((key === '5' && eve) ||
        (key === '6' && (both || text.startsWith('2/6 '))) ||
        (key === '7' && (both || /(?<!\d)2\/7|2027-02-07/.test(text)))) notes.push(text);
  }
  if (item.nye && key === '5' && !eve) notes.push('2/5 晚間營業與團體訂位待確認');
  return notes.join('；');
}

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
function notify(message, undo) {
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
  toastTimer = setTimeout(() => { toast.textContent = ''; }, undo ? 6500 : 3200);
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
  `${item.id} ${item.zh}`, '', 'Google Maps', item.gm, '', '介紹', `${canonical}#c-${item.id}`
].join('\n');

/* ---------- 改行程 ---------- */
const clonePlan = source => Object.fromEntries(planKeys.map(key => [key, [...source[key]]]));

function changePlan(edit, message, { undoable = false } = {}) {
  const before = clonePlan(plan);
  edit(plan);
  const stored = write(planKey, plan);
  const changed = [...new Set([...planKeys.flatMap(key => before[key]), ...allPicked()])]
    .filter(id => planKeys.some(key => before[key].includes(id) !== plan[key].includes(id)));
  const bumped = days.filter(day => plan[day.key].length > before[day.key].length).map(day => day.key);
  refreshPlan(changed, bumped);
  if (!stored) notify('這個瀏覽器不能存檔，關掉頁面後行程會消失。請先用「傳給家人」留一份。');
  else if (message) notify(message, undoable ? () => changePlan(target => Object.assign(target, before), '已復原') : undefined);
}

function removeFrom(target, id) {
  for (const key of planKeys) target[key] = target[key].filter(item => item !== id);
}

function togglePick(id) {
  const item = place[id];
  if (dayOf(id)) changePlan(target => removeFrom(target, id), `已取消：${item.zh}`, { undoable: true });
  else changePlan(target => target[0].push(id), `已選：${item.zh}。下面可以直接排日期。`);
}

function setDay(id, key) {
  if (dayOf(id) === key) return;
  changePlan(target => { removeFrom(target, id); target[key].push(id); },
    key === '0' ? '已改成未定日期' : `已排到 ${dayLabel(key)}`);
}

function moveStop(id, step) {
  const key = dayOf(id);
  const index = plan[key].indexOf(id);
  const next = index + step;
  if (next < 0 || next >= plan[key].length) return;
  changePlan(target => { [target[key][index], target[key][next]] = [target[key][next], target[key][index]]; });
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
function decodePlan(text) {
  const raw = {};
  for (const part of text.split('_')) raw[part[0]] = part.slice(1).toUpperCase().split('.');
  return cleanPlan(raw);
}
// openExternalBrowser=1 讓 LINE 改用手機本身的瀏覽器開，勾選的內容才留得住。
const shareUrl = hash => `${canonical}?openExternalBrowser=1#${hash}`;

function sharePlan() {
  const lines = planKeys.filter(key => plan[key].length).map(key =>
    `${key === '0' ? '未定日期' : `${dayLabel(key)}（${dayByKey[key].week}）`} ${plan[key].map(id => place[id].zh).join(' → ')}`);
  send(['釜山行程', ...lines, '', shareUrl('p=' + encodePlan(plan))].join('\n'), '行程連結已複製，可以貼到 LINE');
}

function receivePlan(text) {
  const incoming = decodePlan(text);
  const count = planKeys.flatMap(key => incoming[key]).length;
  if (!count) return notify('這條行程連結讀不到內容，請對方再傳一次。');
  if (encodePlan(incoming) === encodePlan(plan)) return;
  if (!allPicked().length) return changePlan(target => Object.assign(target, incoming), `已載入家人傳來的行程，共 ${count} 個地方`);
  ui.shared = incoming;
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
    const note = [item.dn, item.da, item.hours, item.time, dayNote(item, key), `${canonical}#c-${id}`].filter(Boolean).join('\n');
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
  const picked = Boolean(dayOf(id));
  return `<button class="pick" type="button" data-pick="${id}" aria-pressed="${picked}" aria-label="選取：${esc(place[id].zh)}"><span>${icons.check}</span></button>`;
};
const dayPicker = id => {
  const current = dayOf(id);
  return `<div class="days" role="group" aria-label="排在哪一天">${planKeys.map(key =>
    `<button type="button" data-setday="${id}:${key}" style="${dayColor(key)}" aria-pressed="${key === current}" aria-label="${key === '0' ? '日期未定' : `${dayLabel(key)} 週${dayByKey[key].week}`}">${dayLabel(key)}</button>`).join('')}</div>`;
};
const warning = (item, key) => {
  const note = dayNote(item, key);
  return note ? `<span class="warn">${esc(note)}</span>` : '';
};
const driverButton = (id, className = 'btn') => `<button class="${className}" type="button" data-driver="${id}">${icons.car}給司機看</button>`;

/* ---------- 找地方 ---------- */
const normalize = value => value.normalize('NFKC').toLowerCase();
const searchIndex = Object.fromEntries(spots.map(item => [item.id, normalize([
  item.id, item.zh, item.ko, item.dn, item.cat, item.area, zones[item.zone].name, item.addr, mapQuery(item), ...item.bul
].filter(Boolean).join(' '))]));
const hasType = (item, type) => type === 'all' || (type === 'nye' ? item.nye : type === 'picked' ? Boolean(dayOf(item.id)) : item.type === type);

function matches() {
  const words = normalize(filters.query).trim().replace(/#/g, '').split(/\s+/).filter(Boolean);
  return spots.filter(item =>
    (filters.zone === 'all' || item.zone === filters.zone) &&
    (filters.setting === 'all' || item.io === filters.setting) &&
    (filters.food === 'all' || (item.type === 'eat' && item.cat === filters.food)) &&
    words.every(word => searchIndex[item.id].includes(word)));
}
const visible = () => matches().filter(item => hasType(item, filters.type));

function details(item) {
  const facts = [
    ['現場', esc(item.terrain.join('；'))],
    ['場地', settings[item.io]],
    ['交通', esc(item.dist)],
    ['價格', esc(item.price)],
    [item.type === 'eat' ? '營業' : '開放', esc(item.hours)],
    ['過年', esc(item.closure)],
    ['地址', esc(item.addr || item.da)],
    ['電話', item.tel ? `<a href="tel:${esc(item.tel.replace(/-/g, ''))}">${esc(item.tel)}</a>` : '']
  ].filter(([, value]) => value);
  const more = [...item.bul.slice(2), ...item.tips];
  const evidence = item.evnote?.[1] || ({ SUMMARY: '影片／圖片摘要', 'WEB-ONLY': '網頁資料', UNVERIFIED: '待查證' }[item.ev] ||
    (item.srcn >= 3 ? '清單文' : '社群原文'));
  const author = [item.author, item.plat, item.date].filter(Boolean).join('・');
  const sources = [
    item.url && link(item.url, esc(author || '原始連結')),
    item.url2 && link(item.url2, '第二來源'),
    ...(item.refs || []).map(ref => link(ref.url, esc(ref.label))),
    item.official && link(item.official, '官方公告')
  ].filter(Boolean);
  return `<div class="body">
    ${more.length ? `<ul>${more.map(text => `<li>${esc(text)}</li>`).join('')}</ul>` : ''}
    <dl class="facts">${facts.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join('')}</dl>
    <div class="actions">
      <button class="btn" type="button" data-line="${item.id}">複製給 LINE</button>
      ${driverButton(item.id)}
      ${link(item.gm, 'Google 地圖', 'btn')}
      ${link(kakaoTo(spotPoint(item)), 'Kakao 路線', 'btn')}
      ${link(naverUrl(item), 'NAVER 地圖', 'btn')}
      <button class="btn" type="button" data-locate="${item.id}">看位置</button>
    </div>
    ${item.gnote ? `<p class="source">${esc(item.gnote)}</p>` : ''}
    ${sources.length ? `<p class="source">${esc(evidence)}${item.sp ? '・贊助' : ''}${item.eng ? `・${esc(item.eng)}` : ''}<br>${sources.join('')}</p>` : ''}
  </div>`;
}

function row(item) {
  const key = dayOf(item.id);
  const nye = filters.type === 'nye';
  const korean = item.ko || item.dn;
  const meta = [item.id, item.type === 'anchor' ? '' : item.cat, item.time, item.hot ? '近期熱門貼文' : ''].filter(Boolean).map(esc);
  if (ui.near && ui.me) meta.unshift(`<strong>${distance(km(ui.me, item))}</strong>`);
  return `<article class="row${key ? ' picked' : ''}" id="c-${item.id}" tabindex="-1" style="${dayColor(key)}" aria-labelledby="t-${item.id}">
    <div class="row-main">
      <span class="glyph ${item.type}">${icons[item.type]}</span>
      <div>
        <h4 id="t-${item.id}">${esc(item.zh)}</h4>
        ${korean ? `<p class="ko" lang="ko">${esc(korean)}</p>` : ''}
        ${item.bul.length ? `<p class="lead">${esc(item.bul.slice(0, 2).join('；'))}</p>` : ''}
        ${nye ? `<dl class="facts brief"><dt>價格</dt><dd>${esc(item.price || '待查')}</dd><dt>營業</dt><dd>${esc(item.hours || '待查')}</dd><dt>現場</dt><dd>${esc(item.terrain.join('；'))}</dd></dl>` : ''}
        <p class="meta">${meta.map(text => `<span>${text}</span>`).join('')}</p>
      </div>
      ${pickButton(item.id)}
    </div>
    ${key ? dayPicker(item.id) + warning(item, key) : ''}
    <details class="more"><summary>詳細與路線</summary>${details(item)}</details>
  </article>`;
}

const byDefault = (a, b) => (a.hot || Infinity) - (b.hot || Infinity) || b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
const sectionOf = (title, items, about = '') => `<section class="zone">
  <header><h3>${title}<b>${items.length}</b></h3>${about ? `<p>${esc(about)}</p>` : ''}</header>
  <div class="rows">${items.map(row).join('')}</div>
</section>`;

function renderCounts() {
  const base = matches();
  for (const count of document.querySelectorAll('[data-count]')) {
    count.textContent = base.filter(item => hasType(item, count.dataset.count)).length;
  }
  for (const button of document.querySelectorAll('.seg button, .chips button')) {
    const { type, zone } = button.dataset;
    button.setAttribute('aria-pressed', type ? type === filters.type : zone === filters.zone);
  }
  const shown = base.filter(item => hasType(item, filters.type)).length;
  $('result').textContent = filters.type === 'nye' ? `${shown} 間候選，依原推薦順序。2/5 營業與團體訂位都還要確認。`
    : filters.type === 'all' && shown === spots.length ? `${shown} 個地方。右邊圓圈打勾，就會加進行程。` : `${shown} 個地方`;
  return shown;
}

function renderFind() {
  const opened = [...document.querySelectorAll('#list .more[open]')].map(node => node.closest('.row').id);
  const shown = renderCounts();
  const items = visible();
  let html;
  if (!shown) {
    html = filters.type === 'picked' && !allPicked().length
      ? '<div class="empty"><h3>還沒有選地方</h3><p>在清單右邊的圓圈打勾，選好的地方會集中在這裡，也會出現在「行程」的地圖上。</p><button class="btn primary" type="button" data-clear>看全部地方</button></div>'
      : '<div class="empty"><h3>找不到符合的地方</h3><p>試試少一點條件，或換個關鍵字。</p><button class="btn primary" type="button" data-clear>清除條件</button></div>';
  } else if (ui.near && ui.me) {
    html = sectionOf('離我最近', items.sort((a, b) => km(ui.me, a) - km(ui.me, b)), '依直線距離排列。');
  } else if (filters.type === 'nye') {
    html = sectionOf('年夜飯候選', items.sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id)));
  } else {
    html = Object.entries(zones).map(([zone, info]) => {
      const group = items.filter(item => item.zone === zone).sort(byDefault);
      const about = place[info.about];
      return group.length ? sectionOf(info.name, group, about ? [about.dist.startsWith('離') ? about.dist : '', ...about.terrain].filter(Boolean).join('；') : '') : '';
    }).join('');
  }
  $('list').innerHTML = html;
  for (const id of opened) $(id)?.querySelector('.more')?.setAttribute('open', '');
}

function clearFilters() {
  Object.assign(filters, filterDefaults);
  ui.near = false;
  $('near').setAttribute('aria-pressed', 'false');
  $('search').value = '';
  $('setting').value = 'all';
  $('food').value = 'all';
}

function applyFilters() {
  closeSheet();
  renderFind();
  updateMap(true);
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

/* ---------- 每日路線列 ---------- */
function renderDayline(bumped = []) {
  $('dayline').innerHTML = days.map(day => {
    const count = plan[day.key].length;
    const current = ui.view === 'plan' && ui.day === day.key;
    return `<a class="stn${bumped.includes(day.key) ? ' bump' : ''}" href="#plan-${day.key}" style="${dayColor(day.key)}"${current ? ' aria-current="true"' : ''} aria-label="${day.date} 週${day.week}，${day.short}，${count} 個地方">
      <i>${count || ''}</i><b>${day.date}</b><small>${today === day.key ? '今天' : `${day.week}・${day.short}`}</small></a>`;
  }).join('');
  const total = allPicked().length;
  $('total').textContent = total;
  $('total').hidden = !total;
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
  return `<li class="leg"><span>直線 <b>${distance(gap)}</b></span>
    ${link(kakaoVia([from, to], near ? 'walk' : 'car'), near ? '走路路線' : '開車路線')}
    ${near ? '' : link(googleTransit(from, to), '地鐵公車')}</li>`;
}

function fixedStop(point) {
  return `<li class="stop fixed"><span class="num">${icons[point.icon]}</span><div class="stop-body"><h4>${esc(point.zh)}</h4>
    ${point.id === 'home' ? `<div class="actions">${driverButton('home')}</div>` : ''}</div></li>`;
}

function stopItem(id, key, index, nextId) {
  const item = place[id];
  const isToday = key === today;
  const isDone = isToday && done.has(id);
  const isNext = id === nextId;
  const hours = item.hours && (/^(\d|每日|平日|週|冬季)/.test(item.hours) ? `${item.type === 'eat' ? '營業' : '開放'} ${item.hours}` : item.hours);
  const count = plan[key].length;
  return `<li class="stop${isDone ? ' done' : ''}${isNext ? ' next' : ''}" style="${dayColor(key)}">
    <span class="num">${isDone ? icons.check : index + 1}</span>
    <div class="stop-body">
      ${isNext ? '<span class="next-tag">下一站</span>' : ''}
      <h4><button type="button" data-locate="${id}">${esc(item.zh)}</button></h4>
      ${isDone ? '' : `${item.dn ? `<p class="ko" lang="ko">${esc(item.dn)}</p>` : ''}
      <p>${esc([item.time, hours].filter(Boolean).join('・'))}</p>
      <p>現場：${esc(item.terrain.join('；'))}</p>
      ${warning(item, key)}`}
      <div class="actions">
        ${isDone ? '' : `${driverButton(id, isNext ? 'btn primary' : 'btn')}
        ${link(kakaoTo(spotPoint(item)), `${icons.route}導航過去`, 'btn')}`}
        ${isToday ? `<button class="btn" type="button" data-done="${id}" aria-pressed="${isDone}">到過了</button>` : ''}
      </div>
      ${ui.editing ? `<div class="edit">
        <select data-changeday="${id}" aria-label="改日期：${esc(item.zh)}">${planKeys.map(option => `<option value="${option}"${option === key ? ' selected' : ''}>${option === '0' ? '日期未定' : `${dayLabel(option)}（${dayByKey[option].week}）`}</option>`).join('')}</select>
        <button class="btn square" type="button" data-move="${id}:-1" aria-label="往前移：${esc(item.zh)}"${index ? '' : ' disabled'}>${icons.up}</button>
        <button class="btn square" type="button" data-move="${id}:1" aria-label="往後移：${esc(item.zh)}"${index < count - 1 ? '' : ' disabled'}>${icons.down}</button>
        <button class="btn square" type="button" data-pick="${id}" aria-label="移除：${esc(item.zh)}">${icons.close}</button>
      </div>` : ''}
    </div>
  </li>`;
}

function dayLine(key) {
  const ids = plan[key];
  const nextId = key === today ? ids.find(id => !done.has(id)) : '';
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
  return `<div class="day-route"><div class="actions">${parts.map((part, index) =>
    link(kakaoVia(part, 'car'), `${icons.route}整天開車路線${parts.length > 1 ? ` ${index + 1}` : ''}`, 'btn primary')).join('')}</div>
    <p>用 KakaoMap 開啟，會照上面的順序串起每一站。</p></div>`;
}

function unsetList(title) {
  if (!plan[0].length) return '';
  return `<section class="day" style="${dayColor('0')}"><h3>${title}</h3><div class="rows">${plan[0].map(id => `<div class="row" style="${dayColor('0')}">
    <div class="row-main"><span class="glyph ${place[id].type}">${icons[place[id].type]}</span><div><h4>${esc(place[id].zh)}</h4><p class="meta">${esc([zones[place[id].zone].name, place[id].time].filter(Boolean).join('・'))}</p></div>
    <button class="pick" type="button" data-pick="${id}" aria-pressed="true" aria-label="取消選取：${esc(place[id].zh)}"><span>${icons.check}</span></button></div>
    ${dayPicker(id)}</div>`).join('')}</div></section>`;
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
  box.innerHTML = `<p><strong>家人傳來一份行程：${count} 個地方${dated ? `，排了 ${dated}` : ''}。</strong><br>你自己已經有一份，要怎麼處理？</p>
    <div class="actions"><button class="btn" type="button" data-shared="replace">換成這份</button><button class="btn" type="button" data-shared="merge">把沒有的加進來</button><button class="btn" type="button" data-shared="ignore">不用</button></div>`;
}

function renderPlan() {
  renderShared();
  const total = allPicked().length;
  const key = ui.day;
  const scope = `<div class="scope"><button class="btn" type="button" data-scope="all" aria-pressed="${key === 'all'}">全部日期</button>${plan[0].length ? `<button class="btn" type="button" data-scope="0" aria-pressed="${key === '0'}">未定 ${plan[0].length}</button>` : ''}</div>`;
  const tools = `<div class="toolbar"><div class="actions">
    <button class="btn" type="button" data-share>傳給家人</button>
    ${dayByKey[key] && plan[key].length > 1 ? '<button class="btn" type="button" data-sort>排順路</button>' : ''}
    ${key !== '0' && days.some(day => plan[day.key].length) ? `<button class="btn" type="button" data-edit aria-pressed="${ui.editing}">調整</button>` : ''}
    <button class="btn" type="button" data-export aria-expanded="${ui.exporting}">匯出地圖</button></div>${exportPanel()}</div>`;
  let html;
  if (!total) {
    html = `<h2 id="plan-title" class="sr-only">行程</h2><div class="empty"><h3>先選幾個想去的地方</h3>
      <p>到「找地方」打勾，再點日期。選好的地方會在這裡照日期排成路線，地圖上也只留下這些地方。</p>
      <a class="btn primary" href="#find">去找地方</a></div>`;
  } else if (dayByKey[key]) {
    const day = dayByKey[key];
    const ids = plan[key];
    const points = dayPoints(key);
    const sum = points.slice(1).reduce((value, point, index) => value + km(points[index], point), 0);
    html = `<div class="plan-head" style="${dayColor(key)}"><h2 id="plan-title"><b>${day.date}</b>週${day.week}</h2>${scope}</div>
      <p class="plan-sum">${[day.note, ids.length ? `${ids.length} 個地方` : '', staySummary(ids.map(id => place[id])), points.length > 1 && ids.length ? `直線合計 ${distance(sum)}` : ''].filter(Boolean).join('・')}</p>
      ${tools}
      ${ids.length ? dayLine(key) + dayRoute(key) : `<div class="empty"><h3>${day.date} 還沒有排地方</h3><p>${plan[0].length ? '從下面還沒排日期的地方，點日期就能排進來。' : '到「找地方」打勾後，點這一天的日期。'}</p><a class="btn primary" href="#find">去找地方</a></div>`}
      ${unsetList('還沒排日期')}`;
  } else if (key === '0') {
    html = `<div class="plan-head"><h2 id="plan-title">日期未定</h2>${scope}</div>${tools}${unsetList('點日期就會排進那天') || '<div class="empty"><h3>都排好日期了</h3><a class="btn primary" href="#plan">看全部日期</a></div>'}`;
  } else {
    const used = days.filter(day => plan[day.key].length);
    html = `<div class="plan-head"><h2 id="plan-title">全部行程</h2>${scope}</div>
      <p class="plan-sum">共 ${total} 個地方，${used.length ? `排了 ${used.length} 天` : '都還沒排日期'}</p>${tools}
      ${unsetList('還沒排日期，點日期就會排進那天')}
      ${used.map(day => `<section class="day" style="${dayColor(day.key)}"><h3><b>${day.date}</b>週${day.week}<span>${day.note}</span><a href="#plan-${day.key}">看這天</a></h3>${dayLine(day.key)}</section>`).join('')}`;
  }
  $('plan-body').innerHTML = html;
  document.body.classList.toggle('no-stops', !planMarkers().length);
}

// 行程有變動時，只重畫受影響的部分，保留捲動位置與鍵盤焦點。
function refreshPlan(changed, bumped) {
  const active = document.activeElement;
  const scope = active?.closest('#list, #plan-body, #sheet')?.id;
  const attribute = ['pick', 'setday', 'changeday'].find(name => active?.dataset?.[name]);
  const selector = attribute && scope ? `#${scope} [data-${attribute}="${active.dataset[attribute]}"]` : '';
  renderDayline(bumped);
  if (filters.type === 'picked') renderFind();
  else {
    renderCounts();
    for (const id of changed) {
      const old = $('list').querySelector(`#c-${id}`);
      if (!old) continue;
      const open = old.querySelector('.more').open;
      old.outerHTML = row(place[id]);
      if (open) $('list').querySelector(`#c-${id} .more`).open = true;
    }
  }
  renderPlan();
  updateMap(ui.view === 'plan');
  if (ui.sheet) openSheet(ui.sheet);
  if (selector) document.querySelector(selector)?.focus({ preventScroll: true });
}

/* ---------- 班機與住處 ---------- */
function renderFamily() {
  const box = $('family');
  if (vaultState === 'none') {
    box.innerHTML = '<div class="lock"><p>還沒有放上班機與住處資料。</p></div>';
  } else if (!family) {
    box.innerHTML = `<div class="lock">
      <p>班機、住處和回程時間已經加密，只有家人看得到。請點 LINE 群組裡的解鎖連結，或在這裡輸入解鎖碼。</p>
      <form id="unlock"><label class="sr-only" for="code">解鎖碼</label>
        <input id="code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="解鎖碼">
        <button class="btn primary" type="submit"${vaultState === 'working' ? ' disabled' : ''}>${vaultState === 'working' ? '解鎖中' : '解鎖'}</button></form>
      ${vaultState === 'wrong' ? '<p class="error" role="alert">解鎖碼不對。請從 LINE 群組重新複製，共 16 個字。</p>' : ''}
      ${vaultState === 'offline' ? '<p class="error" role="alert">加密資料下載失敗，請檢查網路後重新整理。</p>' : ''}
    </div>`;
  } else {
    const { flights = [], hotel = {}, steps = [], notes = [] } = family;
    const side = (time, where, label) => `<div>${time ? `<time>${esc(time)}</time>` : `<span class="tbd">${label}時間未填</span>`}<span>${esc(where || (label === '起飛' ? '出發機場未填' : '抵達機場未填'))}</span></div>`;
    box.innerHTML = `<div class="trip">
      ${flights.map(flight => {
        const day = days.find(item => item.iso === flight.date);
        return `<section class="ticket" style="${dayColor(day?.key || '0')}"><header><span>${esc(flight.dir)}${flight.airline || flight.no ? `・${esc([flight.airline, flight.no].filter(Boolean).join(' '))}` : ''}</span><b>${day ? `${day.date}（${day.week}）` : esc(flight.date)}</b></header>
          <div class="hop">${side(flight.dep, flight.from, '起飛')}<i></i>${side(flight.arr, flight.to, '抵達')}</div>${flight.note ? `<p>${esc(flight.note)}</p>` : ''}</section>`;
      }).join('')}
      <section class="stay"><h4>${esc(hotel.zh)}</h4>
        <div>${hotel.ko || hotel.addrKo ? `<p class="ko" lang="ko">${esc([hotel.ko, hotel.addrKo].filter(Boolean).join('　'))}</p>` : ''}${hotel.addrZh ? `<p>${esc(hotel.addrZh)}</p>` : ''}</div>
        <p>${esc([hotel.checkin && `入住 ${hotel.checkin}`, hotel.checkout && `退房 ${hotel.checkout}`].filter(Boolean).join('・'))}</p>
        ${hotel.note ? `<p>${esc(hotel.note)}</p>` : ''}
        <div class="actions">${driverButton('home', 'btn primary')}${hotel.lat ? link(kakaoTo({ lat: hotel.lat, lng: hotel.lng, name: hotel.ko || hotel.zh }), `${icons.route}回住處路線`, 'btn') : ''}</div></section>
      ${steps.length ? `<section class="stay"><h4>2/7 回程</h4><dl class="steps">${steps.map(step => `<dt>${esc(step.time)}</dt><dd>${esc(step.text)}</dd>`).join('')}</dl></section>` : ''}
      ${notes.map(note => `<p>${esc(note)}</p>`).join('')}
      <div class="actions"><button class="btn" type="button" data-sharecode>傳解鎖連結給家人</button><button class="btn" type="button" data-lock>在這支手機上鎖</button><a class="btn" href="./family-edit.html">修改內容</a></div>
    </div>`;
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
    if (announce) notify('已解鎖，這支手機會記住');
  } catch {
    if (family) {
      vaultState = 'open';
      notify('這條連結的解鎖碼不對，維持原本的內容');
    } else {
      vaultState = announce ? 'wrong' : 'locked';
      if (!announce) write(codeKey, null);
    }
  }
  renderFamily();
  renderPlan();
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
function openDriver(id) {
  const target = id === 'home'
    ? { zh: '住處', dn: family.hotel.ko || family.hotel.zh, da: family.hotel.addrKo, tel: family.hotel.tel, lat: family.hotel.lat, lng: family.hotel.lng }
    : place[id];
  const text = [target.dn, target.da].filter(Boolean).join('\n');
  const dialog = $('driver');
  dialog.innerHTML = `<header><p lang="ko">여기로 가 주세요</p><p>請載我到這裡</p></header>
    <div class="addr"><h2 class="zh" id="driver-name">${esc(target.zh)}</h2>
      ${target.dn ? `<p class="n" lang="ko">${esc(target.dn)}</p>` : ''}
      ${target.da ? `<p class="${target.dn ? 'a' : 'n'}" lang="ko">${esc(target.da)}</p>` : '<p class="zh">這裡沒有門牌地址。司機找不到時，開 Kakao 地圖給他看位置。</p>'}</div>
    <footer><button class="btn" type="button" data-copytext="${esc(text)}">複製韓文</button>
      ${link(`https://map.kakao.com/link/map/${kakaoPart({ name: target.dn || target.zh, lat: target.lat, lng: target.lng })}`, 'Kakao 地圖', 'btn')}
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
      planLayer.addLayer(L.polyline(path, { color: '#fff', weight: 11, opacity: .95, interactive: false }));
      planLayer.addLayer(L.polyline(path, { color: css.getPropertyValue(`--d${key}`).trim(), weight: 6, interactive: false }));
    }
    for (const { id, key, index } of stops) {
      const item = place[id];
      const label = key === '0' ? `${item.zh}，日期未定` : `${dayLabel(key)} 第 ${index + 1} 站：${item.zh}`;
      const isDone = key === today && done.has(id);
      const marker = pin(item, `<span class="stopno${isDone ? ' done' : ''}" style="${dayColor(key)}">${key === '0' ? '' : index + 1}</span>`, label, () => openSheet(id), 200);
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
      const marker = pin(item, `<span class="${item.type}${key ? ' on' : ''}" style="${dayColor(key)}">${icons[item.type]}</span>`,
        `${item.zh}${key ? `，已選，${key === '0' ? '日期未定' : dayLabel(key)}` : ''}`, () => openSheet(item.id));
      markerById.set(item.id, marker);
      clusterLayer.addLayer(marker);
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
  document.querySelector('.pin.active')?.classList.remove('active');
}

function openSheet(id) {
  const item = place[id];
  const key = dayOf(id);
  ui.sheet = id;
  $('sheet').innerHTML = `<div class="sheet-top"><div><h3>${esc(item.zh)}</h3>${item.dn ? `<p class="ko" lang="ko">${esc(item.dn)}</p>` : ''}</div>
    ${pickButton(id)}<button class="btn square" type="button" data-closesheet aria-label="關閉">${icons.close}</button></div>
    <p class="lead">${esc([item.bul.slice(0, 2).join('；'), item.time].filter(Boolean).join('・'))}</p>
    ${key ? `<div style="${dayColor(key)}">${dayPicker(id)}${warning(item, key)}</div>` : ''}
    <div class="actions">${driverButton(id)}${link(kakaoTo(spotPoint(item)), `${icons.route}導航過去`, 'btn')}<a class="btn" href="#c-${id}">看介紹</a></div>`;
  $('sheet').style.cssText = dayColor(key);
  $('sheet').hidden = false;
  document.querySelector('.pin.active')?.classList.remove('active');
  markerById.get(id)?.getElement()?.classList.add('active');
}

function locate(id) {
  if (!map) return notify('地圖暫時載不到，請改用 Google 地圖開啟。');
  if (ui.view === 'find' && !wide.matches) setPane('map');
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
function setPane(pane) {
  document.body.dataset.pane = pane;
  $('pane-toggle').innerHTML = pane === 'map' ? `${icons.list}看清單` : `${icons.map}看地圖`;
  if (pane === 'map') { closeSheet(); requestAnimationFrame(() => { map?.invalidateSize(); fitMap(); }); }
}

function setView(view, day) {
  const changed = ui.view !== view;
  if (changed && ui.view === 'find') ui.findScroll = window.scrollY;
  ui.view = view;
  if (day) ui.day = day;
  document.body.dataset.view = view;
  for (const name of ['find', 'plan', 'info']) $(`view-${name}`).hidden = name !== view;
  for (const tab of document.querySelectorAll('[data-nav]')) {
    if (tab.dataset.nav === view) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  closeSheet();
  renderDayline();
  if (view === 'plan') renderPlan();
  updateMap(true);
  const mast = document.querySelector('.mast').offsetHeight;
  window.scrollTo(0, view === 'find' && changed ? ui.findScroll : Math.min(window.scrollY, wide.matches ? 0 : mast));
}

function showCard(id) {
  if (zoneOfDistrict[id]) {
    clearFilters();
    filters.zone = zoneOfDistrict[id];
    setView('find');
    return applyFilters();
  }
  if (!place[id]) return setView('find');
  if (!visible().some(item => item.id === id)) { clearFilters(); renderFind(); }
  setPane('list');
  setView('find');
  const target = $(`c-${id}`);
  target.querySelector('.more').open = true;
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
  const card = hash.match(/^c-([A-Z]\d{2})$/i);
  if (card) return showCard(card[1].toUpperCase());
  const day = hash.match(/^plan(?:-([034567]))?$/);
  if (day) return setView('plan', day[1] || 'all');
  if (hash === 'info') return setView('info');
  if (!hash && today && plan[today].length) return setView('plan', today);
  setView('find');
}

/* ---------- 事件 ---------- */
document.addEventListener('click', event => {
  const target = event.target.closest('button, a');
  if (!target) return;
  const data = target.dataset;
  if (data.pick) togglePick(data.pick);
  else if (data.setday) setDay(...data.setday.split(':'));
  else if (data.type) { filters.type = data.type; if (data.type === 'visit') filters.food = $('food').value = 'all'; applyFilters(); }
  else if (data.zone) { filters.zone = data.zone; applyFilters(); }
  else if ('clear' in data) { clearFilters(); applyFilters(); }
  else if (data.locate) locate(data.locate);
  else if (data.driver) openDriver(data.driver);
  else if ('closedriver' in data) $('driver').close();
  else if ('closesheet' in data) closeSheet();
  else if (data.line) copy(placePayload(place[data.line]), '已複製，可以貼到 LINE');
  else if (data.copytext) copy(data.copytext, '已複製韓文');
  else if (data.scope) location.hash = data.scope === 'all' ? '#plan' : '#plan-0';
  else if ('share' in data) sharePlan();
  else if ('edit' in data) { ui.editing = !ui.editing; renderPlan(); document.querySelector('[data-edit]')?.focus(); }
  else if ('export' in data) { ui.exporting = !ui.exporting; renderPlan(); document.querySelector('[data-export]')?.focus(); }
  else if ('kml' in data) exportKml($('export-home')?.checked);
  else if ('sort' in data) {
    const { start, end } = endpoints(ui.day);
    const order = shortestOrder(plan[ui.day], start, end);
    if (order.join() === plan[ui.day].join()) return notify('現在的順序已經很順，不用調整');
    const day = ui.day;
    changePlan(next => { next[day] = order; }, '已照直線距離排好，營業時間請再看一眼', { undoable: true });
  }
  else if (data.move) { const [id, step] = data.move.split(':'); moveStop(id, Number(step)); }
  else if (data.done) {
    if (!done.delete(data.done)) done.add(data.done);
    write(doneKey, [...done]);
    renderPlan();
    updateMap(false);
    document.querySelector(`[data-done="${data.done}"]`)?.focus({ preventScroll: true });
  }
  else if (data.shared) {
    const incoming = ui.shared;
    ui.shared = null;
    if (data.shared === 'replace') changePlan(next => Object.assign(next, clonePlan(incoming)), '已換成家人的行程', { undoable: true });
    else if (data.shared === 'merge') {
      changePlan(next => {
        const have = new Set(planKeys.flatMap(key => next[key]));
        for (const key of planKeys) next[key].push(...incoming[key].filter(id => !have.has(id)));
      }, '已加進你的行程', { undoable: true });
    } else renderPlan();
  }
  else if ('sharecode' in data) send(`釜山班機與住處（只給家人）\n${shareUrl('k=' + read(codeKey, ''))}`, '解鎖連結已複製，只貼到家人的群組');
  else if ('lock' in data) {
    write(codeKey, null);
    family = null;
    vaultState = 'locked';
    renderFamily();
    updateMap(true);
    notify('已上鎖');
  }
});

document.addEventListener('change', event => {
  if (event.target.dataset.changeday) setDay(event.target.dataset.changeday, event.target.value);
});
document.addEventListener('submit', event => {
  if (event.target.id !== 'unlock') return;
  event.preventDefault();
  if ($('code').value.trim()) unlock($('code').value, true);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('driver').open && !$('copy-dialog').open) closeSheet();
});
$('pane-toggle').addEventListener('click', () => {
  if (document.body.dataset.pane === 'list') { ui.findScroll = window.scrollY; setPane('map'); window.scrollTo(0, 0); }
  else { setPane('list'); window.scrollTo(0, ui.findScroll); }
});
$('near').addEventListener('click', toggleNear);
$('search').addEventListener('input', () => { filters.query = $('search').value; applyFilters(); });
$('setting').addEventListener('change', () => { filters.setting = $('setting').value; applyFilters(); });
for (const category of [...new Set(spots.filter(item => item.type === 'eat').map(item => item.cat))].sort((a, b) => a.localeCompare(b, 'zh-Hant'))) {
  $('food').add(new Option(category, category));
}
$('food').addEventListener('change', () => {
  filters.food = $('food').value;
  if (filters.food !== 'all' && filters.type === 'visit') filters.type = 'eat';
  applyFilters();
});
for (const input of document.querySelectorAll('[data-check]')) {
  input.checked = checked.has(input.dataset.check);
  input.addEventListener('change', () => {
    if (input.checked) checked.add(input.dataset.check);
    else checked.delete(input.dataset.check);
    write(checkKey, [...checked]);
  });
}

/* ---------- 啟動 ---------- */
try {
  initMap();
} catch {
  map?.remove();
  map = undefined;
  $('map').innerHTML = '<p class="map-message">地圖暫時載不到，可以從每個地方的「Google 地圖」開啟。</p>';
}
setPane('list');
renderFind();
renderFamily();
const linkCode = route();
loadVault(linkCode);
addEventListener('hashchange', route);
