'use strict';

const byId = Object.fromEntries(PLACES.map(place => [place.id, place]));
const zones = {
  A: '海雲台', B: '廣安里・Centum・南區', C: '南浦・西面與西側', D: '東釜山・機張'
};
const types = { all: '全部資源', eat: '吃的', visit: '逛的', nye: '年夜飯候選' };
const settings = { indoor: '室內', outdoor: '戶外', mixed: '室內＋戶外' };
const defaults = { type: 'all', zone: 'all', setting: 'all', food: 'all', query: '', saved: false };
const state = { ...defaults };
const canonical = document.querySelector('link[rel="canonical"]').href;
const search = document.getElementById('search');
const list = document.getElementById('list');
const sheet = document.getElementById('map-selection');
const mapElement = document.getElementById('map');
const mapReset = document.getElementById('reset-map');
const mapOverviewButton = document.getElementById('overview-map');
const dinnerMap = document.getElementById('dinner-map');
const copyDialog = document.getElementById('copy-dialog');
const copyText = document.getElementById('copy-text');
const status = document.getElementById('toast');
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const copyIcon = icon('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>');
const bookmarkIcon = icon('<path d="M6 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4-6 4z"/>');

function loadSet(key) {
  try {
    const values = JSON.parse(localStorage.getItem(key));
    return new Set(Array.isArray(values) ? values : []);
  } catch {
    return new Set();
  }
}

function saveSet(key, values) {
  try {
    localStorage.setItem(key, JSON.stringify([...values]));
    return true;
  } catch {
    return false;
  }
}

const savedKey = 'busan-saved-v1';
const checkKey = 'busan-checklist-v1';
const saved = loadSet(savedKey);
const checked = loadSet(checkKey);
const normalize = value => value.normalize('NFKC').toLowerCase();
const mapQuery = place => new URL(place.gm).searchParams.get('query') || place.ko || place.zh;
const searchIndex = Object.fromEntries(PLACES.map(place => [place.id, normalize([
  place.id, place.zh, place.ko, place.cat, place.area, zones[place.zone], place.addr,
  mapQuery(place), ...place.bul
].filter(Boolean).join(' '))]));
const hasType = (place, type) => type === 'all' || (type === 'nye' ? place.nye : place.type === type);
const placeSummary = place => place.bul.slice(0, 2).join('・');
const sortPlaces = (a, b) => (
  (a.hot || Infinity) - (b.hot || Infinity) || b.date.localeCompare(a.date) || a.id.localeCompare(b.id)
);
const dinner = PLACES.filter(place => place.nye).sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id));
const dinnerPositions = new Map(dinner.map(place => [
  place.id, dinner.findIndex(item => item.rank === place.rank) + 1
]));

function externalLink(url, label, className = '') {
  return `<a class="${className}" href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(label)}</a>`;
}

function naverUrl(place) {
  return place.naver || ('https://map.naver.com/p/search/' + encodeURIComponent(mapQuery(place).replace(/\p{Script=Han}+/gu, ' ').replace(/\s+/g, ' ').trim() || place.zh));
}

function shareButton(place) {
  return `<button class="btn share" type="button" data-copy="${place.id}" aria-label="複製給 LINE：${escapeHtml(place.zh)}">${copyIcon}複製給 LINE</button>`;
}

function copyPayload(place) {
  return [
    `${place.id} - ${place.zh}`,
    '',
    'Google Maps',
    place.gm,
    '',
    '資源卡',
    `${canonical}#c-${place.id}`
  ].join('\n');
}

function localInfo(place) {
  const query = mapQuery(place);
  const road = query.match(/부산(?:광역시)?\s+[^（(；;]*?(?:[로길동]\s*\d[\d-]*)(?=\s|$)/u)?.[0];
  const address = place.addr.split(/[（(；;]/)[0];
  return [place.ko || query, /[가-힣]/u.test(address) ? address : road || place.addr, place.tel]
    .filter(Boolean).join('\n');
}

let toastTimer;
function notify(message) {
  clearTimeout(toastTimer);
  status.textContent = message;
  toastTimer = setTimeout(() => { status.textContent = ''; }, 2800);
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
      notify(message);
      return;
    }
  } catch {
    // Some in-app browsers reject the Clipboard API.
  }
  if (legacyCopy(value)) {
    notify(message);
    return;
  }
  copyText.value = value;
  if (!copyDialog.open) copyDialog.showModal();
  copyText.focus();
  copyText.select();
}

function placeDetails(place) {
  const facts = [
    ['現場', escapeHtml(place.terrain.join('；'))],
    ['場地', settings[place.io]],
    ['交通', escapeHtml(place.dist)],
    ['停留', escapeHtml(place.time)],
    ['價格', escapeHtml(place.price)],
    [place.type === 'eat' ? '一般營業' : '開放時間', escapeHtml(place.hours)],
    [place.type === 'eat' ? '連假備註' : '旅遊日期', escapeHtml(place.closure)],
    ['地址', escapeHtml(place.addr)],
    ['電話', place.tel ? `<a href="tel:${escapeHtml(place.tel.replace(/-/g, ''))}">${escapeHtml(place.tel)}</a>` : '']
  ];
  const more = [...place.bul.slice(2), ...place.tips];
  const sources = [place.author, place.plat, place.date].filter(Boolean).join('・');
  const evidence = place.evnote?.[1] || ({
    SUMMARY: '影片／圖片摘要', 'WEB-ONLY': '網頁資料', UNVERIFIED: '待查證'
  }[place.ev] || (place.srcn >= 3 ? '清單文' : '社群原文'));
  return `<details class="card-details">
    <summary>詳細資訊</summary>
    <div class="detail-body">
      ${more.length ? `<ul>${more.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
      <dl class="facts">${facts.filter(([, value]) => value).map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join('')}</dl>
      <div class="actions">
        ${externalLink(naverUrl(place), 'NAVER Map', 'btn')}
        <button class="btn" type="button" data-local-copy="${place.id}">複製當地資訊</button>
        ${place.lat ? `<button class="btn" type="button" data-map="${place.id}"${map ? '' : ' hidden'}>站內地圖</button>` : ''}
        ${place.official ? externalLink(place.official, '官方公告', 'btn') : ''}
      </div>
      ${place.gnote ? `<p class="source">${escapeHtml(place.gnote)}</p>` : ''}
      ${place.url || place.url2 || place.refs?.length ? `<div class="source">
        <span>${escapeHtml(evidence)}${place.sp ? '・贊助' : ''}</span>
        ${place.url ? externalLink(place.url, sources || '原始連結') : ''}
        ${place.url2 ? externalLink(place.url2, '第二來源') : ''}
        ${(place.refs || []).map(ref => externalLink(ref.url, ref.label)).join('')}
        ${place.eng ? `<span>${escapeHtml(place.eng)}</span>` : ''}
      </div>` : ''}
    </div>
  </details>`;
}

function card(place) {
  const meta = [place.area || zones[place.zone], place.type === 'anchor' ? '' : place.cat, place.hot ? '近期高互動貼文' : ''].filter(Boolean);
  const holiday = place.type === 'eat' ? (place.holidayHours?.label || (place.nye ? '2/5 晚間營業待確認' : '春節營業待確認')) : '';
  return `<article class="card ${place.type}${place.nye ? ' is-nye' : ''}" id="c-${place.id}" tabindex="-1" aria-labelledby="title-${place.id}">
    <div class="card-top">
      <div class="card-meta"><span class="id-stamp">${place.id}</span><span>${escapeHtml(meta.join('・'))}</span></div>
      <button class="btn save" type="button" data-save="${place.id}" aria-label="收藏：${escapeHtml(place.zh)}" aria-pressed="${saved.has(place.id)}">${bookmarkIcon}</button>
    </div>
    <h3 id="title-${place.id}">${escapeHtml(place.zh)}${place.ko ? `<span class="ko" lang="ko">${escapeHtml(place.ko)}</span>` : ''}</h3>
    ${place.bul.length ? `<p class="card-lead">${escapeHtml(placeSummary(place))}</p>` : ''}
    ${holiday ? `<p class="holiday">${escapeHtml(holiday)}</p>` : ''}
    <div class="actions">${shareButton(place)}${externalLink(place.gm, 'Google Maps', 'btn')}</div>
    ${placeDetails(place)}
  </article>`;
}

function renderComparison() {
  document.getElementById('rank').innerHTML = `<table class="compare">
    <caption class="sr-only">年夜飯候選餐廳比較</caption>
    <thead><tr><th scope="col">順位</th><th scope="col">餐廳</th><th scope="col">來源價格</th><th scope="col">交通</th><th scope="col">座位與現場</th></tr></thead>
    <tbody>${dinner.map(place => {
    const rank = dinnerPositions.get(place.id) + (dinner.filter(item => item.rank === place.rank).length > 1 ? '（並列）' : '');
    return `<tr>
      <td>${rank}</td>
      <th scope="row"><a data-jump="${place.id}" href="#c-${place.id}"><span>${place.id}</span>${escapeHtml(place.zh)}</a></th>
      <td>${escapeHtml(place.price || '—')}</td>
      <td>${escapeHtml(place.dist || '—')}</td>
      <td>${escapeHtml(place.terrain.join('；') || '—')}</td>
    </tr>`;
  }).join('')}</tbody></table>`;
}

function renderList(places) {
  const openDetails = new Set([...list.querySelectorAll('.card-details[open]')].map(details => details.closest('.card').id));
  const groups = Object.entries({ ...zones, '': '交通與分區地標' });
  document.getElementById('list-title').textContent = state.saved ? '我的收藏' : types[state.type];
  document.getElementById('list-count').textContent = `${places.length} 筆`;
  document.getElementById('nye-sec').hidden = state.saved || state.query.trim() !== '' ||
    state.zone !== 'all' || state.food !== 'all' || state.setting !== 'all' || state.type === 'visit';
  const empty = state.saved && !saved.size ? '還沒有收藏。點卡片上的書籤就能加入。' : '找不到符合的資源。';
  list.innerHTML = places.length ? groups.map(([zone, name]) => {
    const cards = places.filter(place => place.zone === zone);
    if (!cards.length) return '';
    return `<section aria-label="${name}">
      <div class="zone-head" data-area="${zone}">${zone ? `<span class="stamp">${zone}</span>` : ''}<h3>${name}</h3></div>
      <div class="grid">${cards.sort(sortPlaces).map(card).join('')}</div>
    </section>`;
  }).join('') : `<div class="empty"><p>${empty}</p><button class="btn" type="button" data-clear>查看全部資源</button></div>`;
  for (const id of openDetails) {
    document.getElementById(id)?.querySelector('.card-details')?.setAttribute('open', '');
  }
}

function apply() {
  const query = normalize(state.query).trim().replace(/#/g, '').split(/\s+/).filter(Boolean);
  const compatible = PLACES.filter(place =>
    (!state.saved || saved.has(place.id)) &&
    (state.zone === 'all' || place.zone === state.zone) &&
    (state.setting === 'all' || place.io === state.setting) &&
    (state.food === 'all' || (place.type === 'eat' && place.cat === state.food)) &&
    query.every(term => searchIndex[place.id].includes(term))
  );
  const visible = compatible.filter(place => hasType(place, state.type));
  for (const button of document.querySelectorAll('[data-type], [data-zone], [data-saved-view]')) {
    const { type, zone } = button.dataset;
    button.setAttribute('aria-pressed', type ? type === state.type : zone ? zone === state.zone : state.saved);
  }
  for (const count of document.querySelectorAll('[data-count]')) {
    count.textContent = compatible.filter(place => hasType(place, count.dataset.count)).length;
  }
  renderList(visible);
  updateMap(visible);
}

function clearFilters(savedOnly = false) {
  Object.assign(state, defaults, { saved: savedOnly });
  search.value = '';
  document.getElementById('setting').value = 'all';
  document.getElementById('food').value = 'all';
  document.querySelector('.zones').scrollLeft = 0;
  apply();
}

function jump(id) {
  if (!byId[id]) return;
  if (!document.getElementById('c-' + id)) clearFilters();
  const target = document.getElementById('c-' + id);
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
  target.classList.add('flash');
  setTimeout(() => target.classList.remove('flash'), 1800);
}

function followHash() {
  const match = location.hash.match(/^#c-([A-Z]\d{2})$/i);
  if (match) jump(match[1].toUpperCase());
}

function toggleSaved(button) {
  const id = button.dataset.save;
  if (!saved.delete(id)) saved.add(id);
  const isSaved = saved.has(id);
  const stored = saveSet(savedKey, saved);
  if (state.saved && !isSaved) {
    const nextId = button.closest('.card').nextElementSibling?.id;
    apply();
    (document.getElementById(nextId)?.querySelector('[data-save]') || document.querySelector('.saved-filter')).focus();
  } else {
    button.setAttribute('aria-pressed', isSaved);
  }
  notify(stored ? (isSaved ? '已收藏' : '已取消收藏') : '收藏只保留在目前頁面');
}

let map;
let markers;
let dinnerMarkers;
let mapOverview = false;
const haeundaeCenter = [35.1615, 129.1635];
let visibleMapPlaces = [];
let markerById = new Map();
let sheetOrigin;

function initMap() {
  if (!window.L) {
    mapElement.querySelector('p').textContent = '地圖暫時無法載入，可從卡片開啟 Google Maps。';
    return;
  }
  mapElement.replaceChildren();
  const touch = matchMedia('(pointer: coarse)').matches;
  map = L.map(mapElement, { maxZoom: 19, scrollWheelZoom: false, dragging: !touch, touchZoom: true, zoomAnimation: false })
    .setView(haeundaeCenter, 14);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  });
  const tileNote = document.getElementById('tile-note');
  let failures = 0;
  tiles.on('loading', () => { failures = 0; });
  tiles.on('tileerror', () => { failures += 1; });
  tiles.on('load', () => { tileNote.hidden = failures === 0; });
  tiles.addTo(map);
  markers = L.MarkerClusterGroup ? new L.MarkerClusterGroup({
    animate: false, maxClusterRadius: 38, showCoverageOnHover: false,
    iconCreateFunction: cluster => L.divIcon({
      className: 'map-pin',
      html: `<span class="cluster-dot">${cluster.getAllChildMarkers().reduce((count, marker) => count + marker.placeCount, 0)}</span>`,
      iconSize: [44, 44]
    }),
    clusterLabel: cluster => `${cluster.getAllChildMarkers().reduce((count, marker) => count + marker.placeCount, 0)} 個資源，放大查看`
  }) : L.layerGroup();
  markers.addTo(map);
  dinnerMarkers = L.layerGroup().addTo(map);
  map.on('click', () => closeSheet());
  mapReset.disabled = false;
  mapReset.addEventListener('click', () => {
    mapOverview = false;
    fitMap();
  });
  mapOverviewButton.addEventListener('click', () => {
    mapOverview = !mapOverview;
    fitMap();
  });
  if (window.ResizeObserver) {
    new ResizeObserver(() => {
      if (sheet.hidden) fitMap();
      else map.invalidateSize();
    }).observe(mapElement);
  }
}

function pinAt(places) {
  const first = places[0];
  const kind = places.some(place => place.nye) ? 'nye' : first.type;
  const count = places.length;
  const label = count > 1 ? count : (state.type === 'nye' ? dinnerPositions.get(first.id) : '');
  const title = count === 1 ? `${first.id} ${first.zh}` : `${count} 個資源：${places.map(place => place.zh).join('、')}`;
  const marker = L.marker([first.lat, first.lng], {
    title, alt: title, riseOnHover: true,
    icon: L.divIcon({
      className: 'map-pin',
      html: `<span class="pin-dot ${kind}${count > 1 ? ' multiple' : ''}">${label}</span>`,
      iconSize: [44, 44]
    })
  });
  marker.placeCount = count;
  marker.on('add', () => marker.getElement()?.setAttribute('aria-label', title));
  marker.on('click', () => openSheet(places, marker.getElement()));
  return marker;
}

function updateMap(places) {
  if (!map) return;
  closeSheet();
  markers.clearLayers();
  dinnerMarkers.clearLayers();
  mapElement.classList.toggle('dinner-focus', state.type === 'nye');
  mapOverview = false;
  markerById = new Map();
  visibleMapPlaces = places.filter(place =>
    place.cat !== 'district' && Number.isFinite(place.lat) && Number.isFinite(place.lng));
  const coordinates = new Map();
  for (const place of visibleMapPlaces) {
    const key = `${place.lat},${place.lng}`;
    if (!coordinates.has(key)) coordinates.set(key, []);
    coordinates.get(key).push(place);
  }
  for (const group of coordinates.values()) {
    const marker = pinAt(group);
    for (const place of group) markerById.set(place.id, marker);
    (state.type === 'nye' ? dinnerMarkers : markers).addLayer(marker);
  }
  dinnerMap.hidden = state.type !== 'nye' || !visibleMapPlaces.length;
  dinnerMap.innerHTML = dinnerMap.hidden ? '' : [...visibleMapPlaces]
    .sort((a, b) => dinnerPositions.get(a.id) - dinnerPositions.get(b.id))
    .map(place => `<button class="btn" type="button" data-map="${place.id}">
      <span class="id-stamp">${place.id}</span>${escapeHtml(place.zh)}
    </button>`).join('');
  fitMap();
}

function fitMap() {
  closeSheet();
  map.invalidateSize();
  const browseFocus = state.zone === 'all' && !state.saved && !state.query.trim() &&
    state.setting === 'all' && state.food === 'all';
  const nearbyDinner = visibleMapPlaces.filter(place => place.zone === 'A');
  const focusNearby = browseFocus && (state.type !== 'nye' || nearbyDinner.length > 0);
  mapOverviewButton.hidden = !focusNearby;
  mapOverviewButton.textContent = mapOverview ? '回到焦點' : state.type === 'nye' ? '全部候選' : '看全圖';
  mapOverviewButton.setAttribute('aria-pressed', mapOverview);
  if (!visibleMapPlaces.length) return;
  if (!mapOverview && focusNearby && state.type !== 'nye') {
    map.setView(haeundaeCenter, 14, { animate: false });
    return;
  }
  const points = !mapOverview && focusNearby ? nearbyDinner : visibleMapPlaces;
  map.fitBounds(points.map(place => [place.lat, place.lng]), {
    padding: [28, 26], maxZoom: state.type === 'nye' ? 16 : 15, animate: false
  });
}

function closeSheet(restoreFocus = false) {
  if (sheet.hidden) return;
  sheet.hidden = true;
  if (restoreFocus) {
    const origin = sheetOrigin?.isConnected ? sheetOrigin : mapElement;
    origin.focus({ preventScroll: true });
  }
}

function openSheet(places, origin) {
  sheetOrigin = origin;
  const place = places[0];
  const heading = places.length === 1 ? place.zh : '這個位置的資源';
  sheet.innerHTML = `<div class="sheet-wrap">
    <div>${places.length === 1 ? `<span class="id-stamp">${place.id}</span>` : ''}<h3>${escapeHtml(heading)}</h3>
    ${places.length === 1 ? `<p>${escapeHtml(placeSummary(place))}</p>` : ''}</div>
    <button class="btn" type="button" data-sheet-close>關閉</button>
  </div>
  ${places.length === 1 ? `<div class="actions">
    <a class="btn" href="#c-${place.id}" data-jump="${place.id}">看卡片</a>
    ${shareButton(place)}
    ${externalLink(place.gm, 'Google Maps', 'btn')}
  </div>` : `<div class="sheet-group">${places.map(item => `<button class="btn" type="button" data-sheet-place="${item.id}"><span class="id-stamp">${item.id}</span>${escapeHtml(item.zh)}</button>`).join('')}</div>`}`;
  sheet.hidden = false;
  sheet.querySelector('[data-sheet-close]').focus({ preventScroll: true });
}

function showOnMap(id, origin) {
  const marker = markerById.get(id);
  if (!marker) return;
  document.getElementById('map-section').scrollIntoView({ block: 'start' });
  map.setView(marker.getLatLng(), Math.max(map.getZoom(), state.type === 'nye' ? 17 : 16), { animate: false });
  openSheet([byId[id]], origin);
}

function toggleSavedView() {
  clearFilters(!state.saved);
  document.getElementById('browse').scrollIntoView({ block: 'start' });
}

document.addEventListener('click', event => {
  if (event.target.closest('.mobile-nav a')) closeSheet();
  const button = event.target.closest('button, [data-jump]');
  if (!button) return;
  const data = button.dataset;
  if (data.copy) copy(copyPayload(byId[data.copy]), '已複製，可貼到 LINE');
  else if (data.localCopy) copy(localInfo(byId[data.localCopy]), '已複製當地資訊');
  else if (data.save) toggleSaved(button);
  else if ('savedView' in data) toggleSavedView();
  else if ('clear' in data) { clearFilters(); search.focus(); }
  else if (data.type) {
    state.type = data.type;
    if (state.type === 'visit') state.food = document.getElementById('food').value = 'all';
    apply();
  }
  else if (data.zone) { state.zone = data.zone; apply(); }
  else if (data.map) showOnMap(data.map, button);
  else if ('sheetClose' in data) closeSheet(true);
  else if (data.sheetPlace) openSheet([byId[data.sheetPlace]], sheetOrigin);
  else if (data.jump) {
    event.preventDefault();
    closeSheet();
    if (location.hash !== '#c-' + data.jump) history.pushState(null, '', '#c-' + data.jump);
    jump(data.jump);
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !copyDialog.open) closeSheet(true);
});

search.addEventListener('input', () => { state.query = search.value; apply(); });
document.getElementById('setting').addEventListener('change', event => { state.setting = event.target.value; apply(); });
const foodFilter = document.getElementById('food');
for (const category of new Set(PLACES.filter(place => place.type === 'eat').map(place => place.cat).sort((a, b) => a.localeCompare(b, 'zh-Hant')))) {
  foodFilter.add(new Option(category, category));
}
foodFilter.addEventListener('change', () => {
  state.food = foodFilter.value;
  if (state.food !== 'all' && state.type === 'visit') state.type = 'eat';
  apply();
});

for (const input of document.querySelectorAll('[data-check]')) {
  input.checked = checked.has(input.dataset.check);
  input.addEventListener('change', () => {
    if (input.checked) checked.add(input.dataset.check);
    else checked.delete(input.dataset.check);
    if (!saveSet(checkKey, checked)) notify('勾選只保留在目前頁面');
  });
}

renderComparison();
try {
  initMap();
} catch {
  map?.remove();
  map = undefined;
  mapElement.textContent = '地圖暫時無法載入，可從卡片開啟 Google Maps。';
}
apply();
if (location.hash) requestAnimationFrame(followHash);
addEventListener('hashchange', followHash);
