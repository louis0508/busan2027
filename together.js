'use strict';

/* 全家一起排：把 FamilyCloud 的紀錄整理成行程、名字、想去的人和留言。
   紀錄編號：m_人、p_地方、w_地方_人、n_留言、c_打勾項目。 */
const meKey = 'busan-me-v1';
const seenKey = 'busan-seen-v1';
const noteKinds = {
  book: { name: '訂位', hint: '例如：2/5 18:00，8 位，用誰的名字訂' },
  hours: { name: '營業時間', hint: '例如：2/5 有開，11:00–21:00，電話問的' },
  idea: { name: '建議', hint: '例如：想排在 2/4 下午，人比較少' },
  other: { name: '備註', hint: '想提醒大家的事' }
};
const team = { me: '', people: {}, plans: {}, wants: {}, notes: [], checks: {}, events: [], signs: {}, drafts: {}, joined: false, then: null, seen: 0 };

const isTeam = () => FamilyCloud.on && FamilyCloud.ready;
const myself = () => team.people[team.me] ? team.me : '';
const nameOf = person => team.people[person]?.name || '家人';
const wantedBy = id => team.wants[id] || [];
const notesOf = to => team.notes.filter(note => note.to === to);
const hoursNote = id => notesOf(id).filter(note => note.kind === 'hours').pop();
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function when(at) {
  const minutes = Math.floor((Date.now() - at) / 60000);
  if (minutes < 1) return '剛剛';
  if (minutes < 60) return `${minutes} 分鐘前`;
  const date = new Date(at);
  if (date.toDateString() === new Date().toDateString()) return date.toTimeString().slice(0, 5);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

/* ---------- 讀 ---------- */
function readTeam() {
  Object.assign(team, { people: {}, plans: {}, wants: {}, notes: [], checks: {}, events: [] });
  const event = (at, by, text, id = '') => team.events.push({ at, by, text, id });
  for (const [id, value] of Object.entries(FamilyCloud.records())) {
    const [type, first, person] = id.split('_');
    if (!value || typeof value !== 'object') continue;
    if (type === 'm') team.people[first] = { name: String(value.name || '').slice(0, 12) };
    else if (type === 'p' && place[first]) {
      if (planKeys.includes(value.day)) team.plans[first] = { ...value, t: /^([01]\d|2[0-3]):[0-5]\d$/.test(value.t) ? value.t : '' };
      if (value.t && value.ta) event(value.ta, value.tb, `定在 ${value.t}`, first);
      if (value.day === '0') event(value.at, value.by, value.by === value.add ? '加進行程' : '改成未定日期', first);
      else event(value.at, value.by, dayByKey[value.day] ? `排到 ${dayLabel(value.day)}` : '從行程拿掉', first);
    } else if (type === 'w' && place[first] && value.on) {
      (team.wants[first] ||= []).push({ person, at: value.at });
      event(value.at, person, '想去', first);
    } else if (type === 'n' && !value.gone) {
      const kind = noteKinds[value.kind] ? value.kind : 'other';
      team.notes.push({ ...value, id, kind, text: String(value.text || '') });
      event(value.at, value.by, place[value.to] ? `記了${noteKinds[kind].name}` : value.to === 'trip' ? '在留言板留言' : value.to === 'meet' ? '寫了集合點' : `寫了 ${dayByKey[value.to.slice(1)]?.date || ''} 的備註`, place[value.to] ? value.to : '');
    } else if (type === 'c') {
      team.checks[first] = value;
      if (first === 'nye' && place[value.pick]) event(value.at, value.by, value.on ? '決定年夜飯' : '取消年夜飯的決定', value.pick);
      const title = document.querySelector(`[data-check="${CSS.escape(first)}"]`)?.closest('label').querySelector('b')?.textContent;
      if (value.on && title) event(value.at, value.by, `確認好了：${title}`);
    }
  }
  for (const list of Object.values(team.wants)) list.sort((a, b) => a.at - b.at);
  team.notes.sort((a, b) => a.at - b.at);
  // 點「想去」會同時加進行程，只留「想去」那一筆。
  team.events = team.events.filter(item => item.text !== '加進行程' || !team.events.some(other => other.text === '想去' && other.id === item.id && other.by === item.by))
    .sort((a, b) => b.at - a.at);
}

const teamPlan = () => cleanPlan(Object.fromEntries(planKeys.map(key => [key,
  Object.keys(team.plans).filter(id => team.plans[id].day === key).sort((a, b) => team.plans[a].n - team.plans[b].n || team.plans[a].at - team.plans[b].at)])));

// 別人改了東西也會走到這裡，只重畫有變的卡片。
function syncTeam() {
  if (!isTeam()) return renderTeamLines();
  const before = clonePlan(plan);
  const people = JSON.stringify(team.people);
  readTeam();
  plan = teamPlan();
  done.clear();
  checked.clear();
  for (const [name, value] of Object.entries(team.checks)) if (value.on && name !== 'nye') (name.startsWith('done-') ? done : checked).add(name.replace('done-', ''));
  const signs = Object.fromEntries(spots.map(item => [item.id, JSON.stringify([dayOf(item.id), team.plans[item.id]?.by, team.wants[item.id], notesOf(item.id), alertsOf(item.id, dayOf(item.id))])]));
  const changed = spots.map(item => item.id).filter(id => signs[id] !== team.signs[id]);
  team.signs = signs;
  const bumped = days.filter(day => plan[day.key].length > before[day.key].length).map(day => day.key);
  if (people !== JSON.stringify(team.people)) renderFind();
  if (!team.joined) joinTeam();
  refreshPlan(changed, bumped, encodePlan(before) !== encodePlan(plan));
  renderChecks();
}

function startTeam(code) {
  if (!FamilyCloud.available || FamilyCloud.on) return;
  team.me = read(meKey, '');
  team.seen = read(seenKey, 0);
  FamilyCloud.open(code, { change: syncTeam, status: renderTeamLines });
}

function stopTeam() {
  FamilyCloud.close();
  Object.assign(team, { people: {}, plans: {}, wants: {}, notes: [], checks: {}, events: [], signs: {}, joined: false });
  plan = cleanPlan(read(planKey, null));
  for (const [set, name] of [[done, doneKey], [checked, checkKey]]) { set.clear(); for (const id of read(name, [])) set.add(id); }
  ui.shared = null;
  renderFind();
  refreshPlan([], []);
  renderChecks();
}

// 第一次連上：手機裡原本選的地方先問過再加進共用行程，然後問名字。
function joinTeam() {
  team.joined = true;
  if (!team.seen) { team.seen = Date.now(); write(seenKey, team.seen); }
  const mine = cleanPlan(read(planKey, null) || {});
  if (ui.shared) for (const key of planKeys) mine[key].push(...ui.shared[key]);
  const own = missingFrom(cleanPlan(mine));
  ui.sharedTimes = { ...times, ...ui.sharedTimes };
  ui.shared = planKeys.some(key => own[key].length) ? own : null;
  if (!ui.shared) forgetLocal();
  let later = '';
  try { later = sessionStorage.getItem('busan-who-later'); } catch { /* 沒有就直接問 */ }
  if (!myself() && !later && !document.querySelector('dialog[open]')) openWho();
}
// 已經併進共用行程，這支手機的舊版本就不用留。
function forgetLocal() {
  write(planKey, null);
  write(nyeKey, null);
  nyePick = '';
  keepTimes({});
  ui.sharedTimes = null;
}
const missingFrom = incoming => Object.fromEntries(planKeys.map(key => [key, incoming[key].filter(id => !dayOf(id))]));

/* ---------- 寫 ---------- */
function withMe(run) {
  if (myself()) return run();
  openWho(run);
}

function commit(patch, message, undoable) {
  const now = FamilyCloud.records();
  const before = Object.fromEntries(Object.keys(patch).map(id => [id, now[id] ||
    (id[0] === 'p' ? { ...patch[id], day: '' } : id[0] === 'w' ? { on: false, at: patch[id].at } : id[0] === 'c' ? { ...patch[id], on: false } : { ...patch[id], gone: true })]));
  FamilyCloud.put(patch);
  if (message) notify(message, undoable ? () => { FamilyCloud.put(before); notify('已復原'); } : undefined);
}

// 只送有變的地方。同一天只換順序時，不改「誰排的」。
function planPatch(next) {
  const patch = {};
  const at = Date.now();
  for (const key of planKeys) {
    let last = -1;
    for (const id of next[key]) {
      const old = team.plans[id];
      const same = old?.day === key;
      const n = same && old.n > last ? old.n : Math.floor(last) + 1;
      const t = old ? { t: old.t, tb: old.tb, ta: old.ta } : ui.sharedTimes?.[id] ? { t: ui.sharedTimes[id], tb: team.me, ta: at } : {};
      if (!same || n !== old.n) patch[`p_${id}`] = { ...(t.t && t), day: key, n, add: old?.add || team.me, by: same ? old.by : team.me, at: same ? old.at : at };
      last = n;
    }
  }
  for (const id of Object.keys(team.plans)) {
    if (planKeys.some(key => next[key].includes(id))) continue;
    patch[`p_${id}`] = { ...team.plans[id], day: '', by: team.me, at };
    for (const { person } of wantedBy(id)) patch[`w_${id}_${person}`] = { on: false, at };
  }
  return patch;
}

const changeTeamPlan = (edit, message, undoable) => withMe(() => {
  const next = clonePlan(plan);
  edit(next);
  commit(planPatch(next), message, undoable);
});

// 「想去」是各人的；最後一個人取消、又沒有別人排日期，才會離開行程。
const toggleWant = id => withMe(() => {
  const at = Date.now();
  const mine = wantedBy(id).some(want => want.person === team.me);
  const others = wantedBy(id).filter(want => want.person !== team.me);
  const patch = { [`w_${id}_${team.me}`]: { on: !mine, at } };
  if (!mine) {
    if (!dayOf(id)) patch[`p_${id}`] = { day: '0', n: Math.max(-1, ...plan[0].map(other => Math.floor(team.plans[other].n))) + 1, add: team.me, by: team.me, at };
    return commit(patch, dayOf(id) ? `你也想去：${place[id].zh}` : `已加進全家的行程：${place[id].zh}`);
  }
  const keep = others.length ? `${others.map(want => nameOf(want.person)).join('、')}還想去` : dayOf(id) !== '0' && team.plans[id]?.by !== team.me ? `${nameOf(team.plans[id]?.by)}已經排了日期` : '';
  if (!keep && team.plans[id]) patch[`p_${id}`] = { ...team.plans[id], day: '', by: team.me, at };
  commit(patch, keep ? `已取消。${keep}，所以留在行程裡。` : `已取消：${place[id].zh}`, true);
});

const setTeamCheck = (name, on) => withMe(() => FamilyCloud.put({ [`c_${name}`]: { on, by: team.me, at: Date.now() } }));

/* ---------- 名字 ---------- */
function openWho(then = null) {
  team.then = then;
  const me = myself();
  const others = Object.keys(team.people).filter(person => person !== me).sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'zh-Hant'));
  const dialog = $('who');
  dialog.innerHTML = `<h2 id="who-title">${me ? '你的名字' : '你是誰？'}</h2>
    <p>選地方、改日期和留言都會標上名字，全家都看得到。</p>
    ${!me && others.length ? `<div class="actions people">${others.map(person => `<button class="btn" type="button" data-iam="${esc(person)}">${esc(nameOf(person))}</button>`).join('')}</div>` : ''}
    <form id="who-form"><label for="who-name">${me ? '改成' : others.length ? '名單上沒有，就輸入名字' : '輸入名字'}</label>
      <div class="field"><input id="who-name" type="text" maxlength="12" autocomplete="off" value="${me ? esc(nameOf(me)) : ''}"><button class="btn primary" type="submit">${me ? '儲存' : '就是我'}</button></div></form>
    ${me && others.length ? `<p class="label">這支手機換人用</p><div class="actions people">${others.map(person => `<button class="btn" type="button" data-iam="${esc(person)}">${esc(nameOf(person))}</button>`).join('')}</div>` : ''}
    <button class="btn plain" type="button" data-closewho>${me ? '關閉' : '先看看就好'}</button>`;
  if (!dialog.open) dialog.showModal();
}

function setMe(person) {
  team.me = person;
  write(meKey, person);
  const run = team.then;
  team.then = null;
  if ($('who').open) $('who').close();
  renderFind();
  renderPlan();
  if (run) run();
  else notify(`你好，${nameOf(person)}`);
}

function submitWho() {
  const name = $('who-name').value.trim().slice(0, 12);
  if (!name) return $('who-name').focus();
  const same = Object.keys(team.people).find(person => nameOf(person) === name);
  const person = same || myself() || newId();
  if (!same) FamilyCloud.put({ [`m_${person}`]: { name } });
  setMe(person);
}

/* ---------- 留言 ---------- */
function openNote(to, kind = '', id = '') {
  withMe(() => {
    const old = team.notes.find(note => note.id === id);
    const mine = old?.by === team.me;
    const draft = team.drafts[id || to];
    const about = place[to]?.zh || (to === 'trip' ? '留言板' : to === 'meet' ? '走散了在哪裡集合' : `${dayByKey[to.slice(1)].date} 的備註`);
    const chosen = draft?.kind || kind || old?.kind || (place[to] ? 'book' : to === 'trip' ? 'idea' : 'other');
    const dialog = $('note');
    dialog.innerHTML = `<form id="note-form" data-to="${esc(to)}" data-id="${mine ? esc(id) : ''}">
      <h2 id="note-title">${esc(about)}</h2>
      ${place[to] ? `<div class="kinds" role="radiogroup" aria-label="種類">${Object.entries(noteKinds).map(([key, info]) =>
        `<label><input type="radio" name="kind" value="${key}"${key === chosen ? ' checked' : ''}><span>${info.name}</span></label>`).join('')}</div>` : `<input type="hidden" name="kind" value="${chosen}">`}
      <label class="sr-only" for="note-text">內容</label>
      <textarea id="note-text" name="text" rows="4" maxlength="400" placeholder="${to === 'meet' ? '例如：走散就回住處大廳等，打不通電話就傳 LINE' : noteKinds[chosen].hint}">${esc(draft?.text ?? old?.text ?? '')}</textarea>
      <p class="hint">不要寫訂位代號、護照號碼、卡號或門鎖密碼。</p>
      <div class="actions"><button class="btn primary" type="submit">儲存</button><button class="btn" type="button" data-closenote>取消</button>${mine ? '<button class="btn drop-note" type="button" data-dropnote>刪除</button>' : ''}</div></form>`;
    dialog.showModal();
    $('note-text').focus();
  });
}

function submitNote(form) {
  const text = form.elements.text.value.trim();
  if (!text) return form.elements.text.focus();
  const { to, id } = form.dataset;
  delete team.drafts[id || to];
  const old = team.notes.find(note => note.id === id);
  FamilyCloud.put({ [id || `n_${newId()}`]: { to, kind: form.elements.kind.value, text, by: team.me, at: Date.now(), ...(old && { first: old.first || old.at }) } });
  $('note').close();
  // 記了訂位時間，就移到當天對的順序。
  const key = place[to] && form.elements.kind.value === 'book' ? dayOf(to) : '';
  if (dayByKey[key] && timeOf(to)) {
    const next = clonePlan(plan);
    next[key] = slotByTime(next[key], to);
    const patch = planPatch(next);
    if (Object.keys(patch).length) FamilyCloud.put(patch);
  }
  notify('已記下，全家都看得到');
}

function dropNote(form) {
  const { id } = form.dataset;
  const { id: _id, ...old } = team.notes.find(note => note.id === id);
  delete team.drafts[id];
  $('note').close();
  FamilyCloud.put({ [id]: { ...old, gone: true, at: Date.now() } });
  notify('已刪除', () => FamilyCloud.put({ [id]: old }));
}

const withLinks = text => esc(text).replace(/https?:\/\/[^\s<]+/g, url => `<a href="${url}" target="_blank" rel="noopener">${url.replace(/^https?:\/\//, '').slice(0, 34)}</a>`);
function noteItems(notes) {
  return notes.length ? `<ul class="notes">${notes.map(note => `<li><p>${place[note.to] ? `<b class="kind ${note.kind}">${noteKinds[note.kind].name}</b>` : ''}${withLinks(note.text)}</p>
    <p class="by">${esc(nameOf(note.by))}・${when(note.at)}${note.by === team.me ? `<button type="button" data-note="${note.to}::${note.id}" aria-label="修改這則">改</button>` : ''}</p></li>`).join('')}</ul>` : '';
}

/* ---------- 畫面 ---------- */
// 卡片上：誰想去、誰排的日期。
function whoLine(id) {
  if (!isTeam()) return '';
  const wants = wantedBy(id).map(want => nameOf(want.person));
  const { by, day } = team.plans[id] || {};
  const placed = day && day !== '0' ? `排到 ${dayLabel(day)}` : '';
  const same = wants.length === 1 && wantedBy(id)[0].person === by;
  const parts = [wants.length ? `<b>${esc(wants.join('、'))}</b> 想去` : '', placed && `${same ? '' : esc(nameOf(by))}${placed}`].filter(Boolean);
  return parts.length ? `<p class="wants">${parts.join(same ? '，' : '・')}</p>` : '';
}
// 訂位寫的日期和排的日期不同時提醒。
function bookingClash(id) {
  const day = isTeam() && dayByKey[dayOf(id)];
  if (!day) return '';
  const wrong = notesOf(id).filter(note => note.kind === 'book').map(note => datesIn(note.text)).find(dates => dates && !dates.includes(day.date));
  return wrong ? `訂位寫的是 ${wrong[0]}，和排的日期不同` : '';
}
// 營業時間已經放進重點條列，這裡列其他的。
const placeNotes = id => isTeam() ? noteItems(notesOf(id).filter(note => note.kind !== 'hours')) : '';
const cardNotes = id => isTeam() ? `${placeNotes(id)}<button class="note-add" type="button" data-note="${id}">${icons.plus}記訂位、營業時間或建議</button>` : '';

function noteSection(to, title, label) {
  if (!isTeam()) return '';
  return `<section class="board"><header><h3>${title}</h3><button class="btn" type="button" data-note="${to}">${label}</button></header>${noteItems(notesOf(to)) || '<p class="none">還沒有人寫。</p>'}</section>`;
}

function recentSection() {
  if (!isTeam() || !team.events.length) return '';
  return `<section class="board" id="recent"><header><h3>最近更新</h3></header><ul class="recent">${team.events.slice(0, 10).map(item =>
    `<li${item.at > team.seen && item.by !== team.me ? ' class="new"' : ''}><span><b>${esc(nameOf(item.by))}</b> ${esc(item.text)}${item.id ? `：<a href="#c-${item.id}">${esc(place[item.id].zh)}</a>` : ''}</span><small>${when(item.at)}</small></li>`).join('')}</ul></section>`;
}

const fresh = () => isTeam() ? team.events.filter(item => item.at > team.seen && item.by !== team.me).length : 0;
const newsLine = () => fresh() ? `<button class="news-line" type="button" data-recent>家人有 ${fresh()} 筆新的更新${icons.down}</button>` : '';

function markSeen() {
  if (!isTeam()) return;
  team.seen = Date.now();
  write(seenKey, team.seen);
}

function teamLine() {
  if (!FamilyCloud.available) return '';
  if (!FamilyCloud.on) return vaultState === 'working' || vaultState === 'loading' ? '' : '還沒解鎖：現在排的只存在這支手機，家人看不到。<button type="button" data-unlock>去解鎖</button>';
  const { state, ready } = FamilyCloud;
  const waiting = FamilyCloud.pending();
  if (state === 'denied') return '<i class="off"></i>共用行程的資料庫拒絕連線，請告訴 Louis 檢查設定。你的修改先留在這支手機。';
  if (!ready) return state === 'offline' ? '<i class="off"></i>連不上全家的行程，先用這支手機的版本。' : '<i></i>正在連到全家的行程';
  const who = `<button type="button" data-who>${myself() ? `你是 ${esc(nameOf(team.me))}` : '選你的名字'}</button>`;
  if (state === 'offline') return `<i class="off"></i>沒有網路，這是上次的內容。${waiting ? `${waiting} 筆修改連上後會送出。` : ''}${who}`;
  return `<i class="${state === 'online' ? 'on' : ''}"></i>全家共用中${who}`;
}
function renderTeamLines() {
  const html = teamLine();
  for (const line of document.querySelectorAll('[data-team]')) { line.innerHTML = html; line.hidden = !html; }
  document.querySelector('.tabs [data-nav="plan"]').classList.toggle('news', fresh() > 0);
}

function renderChecks() {
  for (const input of document.querySelectorAll('[data-check]')) {
    input.checked = checked.has(input.dataset.check);
    const value = isTeam() && team.checks[input.dataset.check];
    input.closest('label').querySelector('small')?.remove();
    if (value?.on) input.closest('label').insertAdjacentHTML('beforeend', `<small>${esc(nameOf(value.by))}</small>`);
  }
}

document.addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target) return;
  const data = target.dataset;
  if (data.note) { const [to, kind, id] = data.note.split(':'); openNote(to, kind, id); }
  else if ('who' in data) openWho();
  else if ('recent' in data) $('recent').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  else if (data.iam) setMe(data.iam);
  else if ('closewho' in data) {
    team.then = null;
    try { sessionStorage.setItem('busan-who-later', '1'); } catch { /* 下次再問 */ }
    $('who').close();
  }
  else if ('closenote' in data) $('note').close();
  else if ('dropnote' in data) dropNote($('note-form'));
});
document.addEventListener('submit', event => {
  if (event.target.id === 'who-form') { event.preventDefault(); submitWho(); }
  else if (event.target.id === 'note-form') { event.preventDefault(); submitNote(event.target); }
});
// 寫到一半關掉，下次打開還在。
document.addEventListener('input', event => {
  const form = event.target.closest?.('#note-form');
  if (!form) return;
  team.drafts[form.dataset.id || form.dataset.to] = { kind: form.elements.kind.value, text: form.elements.text.value };
  if (event.target.name === 'kind') form.elements.text.placeholder = noteKinds[event.target.value].hint;
});
