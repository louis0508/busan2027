'use strict';

/* 全家一起排：把 FamilyCloud 的紀錄整理成行程、名字、想去的人和留言。
   紀錄編號：m_人、p_地方（排在哪天）、t_地方（幾點）、o_日期（當天順序）、w_地方_人（想去）、
   n_留言、c_打勾項目、s_地方_項目（電話問到的結果）。
   日期、時間、順序分開存，兩個人同時改不同的事才不會互相蓋掉。 */
const meKey = 'busan-me-v1';
const seenKey = 'busan-seen-v1';
const noteKinds = {
  book: { name: '訂位', hint: '例如：2/5 18:00，8 位，用誰的名字訂' },
  hours: { name: '營業時間', hint: '例如：2/5 有開，11:00–21:00，電話問的' },
  idea: { name: '建議', hint: '例如：想排在 2/4 下午，人比較少' },
  other: { name: '備註', hint: '想提醒大家的事' }
};
const checkNames = { bag: '行李', passport: '護照', ride: '叫好車' };
const emptyTeam = () => ({ people: {}, plans: {}, times: {}, orders: {}, wants: {}, notes: [], checks: {}, states: {}, events: [] });
const team = { ...emptyTeam(), me: '', signs: {}, drafts: {}, mine: {}, joined: false, then: null, seen: 0 };

const isTeam = () => FamilyCloud.on && FamilyCloud.ready;
const myself = () => team.people[team.me] ? team.me : '';
const nameOf = person => team.people[person]?.name || '家人';
const wantedBy = id => team.wants[id] || [];
const isMine = id => isTeam() ? wantedBy(id).some(want => want.person === team.me) : wants.has(id);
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
  Object.assign(team, emptyTeam());
  const event = (at, by, text, id = '') => team.events.push({ at, by, text, id });
  const clock = {}; // 舊版把時間寫在 p_地方，新版寫在 t_地方，看哪一筆比較新
  const keepTime = (id, t, at) => { if (at >= (clock[id] || 0)) { clock[id] = at; team.times[id] = /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : ''; } };
  for (const [id, value] of Object.entries(FamilyCloud.records())) {
    const [type, first, person] = id.split('_');
    if (!value || typeof value !== 'object' || value.gone) continue;
    if (type === 'm') team.people[first] = { name: String(value.name || '').slice(0, 12) };
    else if (type === 'p' && place[first]) {
      if (planKeys.includes(value.day)) team.plans[first] = value;
      if (value.ta) keepTime(first, value.t, value.ta);
      if (value.t && value.ta) event(value.ta, value.tb, `定在 ${value.t}`, first);
      if (dayByKey[value.day]) event(value.at, value.by, `排到 ${dayLabel(value.day)}`, first);
      else if (value.day === '') event(value.at, value.by, '從行程拿掉', first);
      else if (value.by !== value.add) event(value.at, value.by, '改成未定日期', first);
    } else if (type === 't' && place[first]) {
      keepTime(first, value.t, value.at);
      if (value.t) event(value.at, value.by, `定在 ${value.t}`, first);
    } else if (type === 'o' && dayByKey[first] && Array.isArray(value.ids)) {
      team.orders[first] = value.ids;
      if (value.ids.length) event(value.at, value.by, `調整了 ${dayLabel(first)} 的順序`);
    } else if (type === 'w' && place[first] && value.on) {
      (team.wants[first] ||= []).push({ person, at: value.at });
      event(value.at, person, '想去', first);
    } else if (type === 's' && place[first] && stateKinds[person]) {
      team.states[`${first}_${person}`] = value;
      if (value.v) event(value.at, value.by, `問到${stateKinds[person]}${stateNames[value.v]}`, first);
    } else if (type === 'n') {
      const kind = noteKinds[value.kind] ? value.kind : 'other';
      team.notes.push({ ...value, id, kind, text: String(value.text || '') });
      event(value.at, value.by, place[value.to] ? `記了${noteKinds[kind].name}` : value.to === 'trip' ? '在留言板留言' : value.to === 'meet' ? '寫了集合點' : `寫了 ${dayByKey[value.to.slice(1)]?.date || ''} 的備註`, place[value.to] ? value.to : '');
    } else if (type === 'c') {
      team.checks[first] = value;
      if (first === 'nye' && place[value.pick]) event(value.at, value.by, value.on ? '決定年夜飯' : '取消年夜飯的決定', value.pick);
      const title = checkNames[first] || document.querySelector(`[data-check="${CSS.escape(first)}"]`)?.closest('label').querySelector('b')?.textContent;
      if (value.on && title) event(value.at, value.by, `確認好了：${title}`);
    }
  }
  for (const list of Object.values(team.wants)) list.sort((a, b) => a.at - b.at);
  team.notes.sort((a, b) => a.at - b.at);
  // 清掉時間時，舊的那筆「定在幾點」不用再列。
  team.events = team.events.filter(item => !item.text.startsWith('定在') || item.text === `定在 ${team.times[item.id]}`).sort((a, b) => b.at - a.at);
}

// 一天的順序：先照排過的順序，後來加的接在後面，再把定好時間的放到對的位置。每支手機算出來都一樣。
function dayOrder(key, added, order, timeFor) {
  const ids = Object.keys(added).sort((a, b) => added[a].n - added[b].n || added[a].at - added[b].at || a.localeCompare(b));
  const known = order.filter((id, index) => added[id] && order.indexOf(id) === index);
  return byTime([...known, ...ids.filter(id => !known.includes(id))], timeFor);
}
const plansOn = (key, plans) => Object.fromEntries(Object.entries(plans).filter(([, item]) => item.day === key));

// 有日期的是行程；有人想去、還沒排日期的列在 0，想去的人多的在前面。
function teamPlan() {
  const next = emptyPlan();
  for (const { key } of days) next[key] = dayOrder(key, plansOn(key, team.plans), team.orders[key] || [], id => timeOn(id, key));
  const first = id => wantedBy(id)[0]?.at ?? team.plans[id]?.at ?? 0;
  next[0] = spots.map(item => item.id).filter(id => !dayByKey[team.plans[id]?.day] && (wantedBy(id).length || team.plans[id]))
    .sort((a, b) => wantedBy(b).length - wantedBy(a).length || first(a) - first(b) || a.localeCompare(b));
  return cleanPlan(next);
}

// 別人改了東西也會走到這裡，只重畫有變的卡片。
function syncTeam() {
  if (!isTeam()) return renderTeamLines();
  const before = clonePlan(plan);
  const people = JSON.stringify(team.people);
  readTeam();
  plan = teamPlan();
  done.clear();
  skipped.clear();
  checked.clear();
  for (const [name, value] of Object.entries(team.checks)) {
    if (!value.on || name === 'nye') continue;
    const id = name.replace('done-', '');
    (name.startsWith('done-') ? done : checked).add(id);
    if (value.skip) skipped.add(id);
  }
  const signs = Object.fromEntries(spots.map(item => [item.id, JSON.stringify([dayOf(item.id), timeOf(item.id), team.plans[item.id]?.by, team.wants[item.id], notesOf(item.id), alertsOf(item.id, dayOf(item.id))])]));
  const changed = spots.map(item => item.id).filter(id => signs[id] !== team.signs[id]);
  team.signs = signs;
  const bumped = days.filter(day => plan[day.key].length > before[day.key].length).map(day => day.key);
  if (people !== JSON.stringify(team.people)) renderFind();
  if (!team.joined) joinTeam();
  noticeOverride();
  refreshPlan(changed, bumped, encodePlan(before) !== encodePlan(plan));
  renderChecks();
}

// 我剛改的那一筆，被別人改成別的：說清楚現在是什麼樣子。
const recordText = (id, value) => id[0] === 't' ? value.t ? `${value.t} 到` : '沒有定時間' : dayByKey[value.day] ? `排在 ${dayLabel(value.day)}` : value.day === '0' ? '未定日期' : '從行程拿掉';
function noticeOverride() {
  const now = FamilyCloud.records();
  for (const [id, mine] of Object.entries(team.mine)) {
    const value = now[id];
    if (Date.now() - mine.z > 600000 || !value) { delete team.mine[id]; continue; }
    if (value.z === mine.z && value.by === team.me) continue;
    delete team.mine[id];
    const [was, is] = [recordText(id, mine), recordText(id, value)];
    if (value.by !== team.me && was !== is) notify(`${place[id.split('_')[1]].zh}：${nameOf(value.by)}改成「${is}」，你剛才的「${was}」被換掉了。`, null, 9000);
  }
}
// 離線時改的，家人後來又改過，就用後來的。
function noticeLost(lost) {
  const names = [...new Set(lost.map(([id]) => place[id.split('_')[1]]?.zh || (id[0] === 'o' ? '當天的順序' : id.startsWith('c_nye') ? '年夜飯' : '')).filter(Boolean))];
  for (const [id] of lost) delete team.mine[id];
  if (names.length) notify(`你沒有網路時改了${names.join('、')}，但家人後來也改過，所以用家人的版本。`, null, 9000);
}

function startTeam(code) {
  if (!FamilyCloud.available || FamilyCloud.on) return;
  team.me = read(meKey, '');
  team.seen = read(seenKey, 0);
  FamilyCloud.open(code, { change: syncTeam, status: renderTeamLines, lost: noticeLost });
}

function stopTeam() {
  FamilyCloud.close();
  Object.assign(team, emptyTeam(), { signs: {}, mine: {}, joined: false });
  plan = cleanPlan(read(planKey, null));
  wants = new Set(read(wantsKey, []));
  for (const [set, name] of [[done, doneKey], [skipped, skipKey], [checked, checkKey]]) { set.clear(); for (const id of read(name, [])) set.add(id); }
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
  write(wantsKey, null);
  wants = new Set();
  nyePick = '';
  keepTimes({});
  ui.sharedTimes = null;
}
const missingFrom = incoming => Object.fromEntries(planKeys.map(key => [key, incoming[key].filter(id => key === '0' ? !dayOf(id) : !dayByKey[dayOf(id)])]));

/* ---------- 寫 ---------- */
function withMe(run) {
  if (myself()) return run();
  openWho(run);
}

// 還沒有的紀錄，復原時寫成「沒有」。
const blank = (id, value) => id[0] === 'p' ? { ...value, day: '' } : id[0] === 't' ? { ...value, t: '' } : id[0] === 'o' ? { ...value, ids: [] }
  : id[0] === 'w' || id[0] === 'c' ? { ...value, on: false } : id[0] === 's' ? { ...value, v: '' } : { ...value, gone: true };
function commit(patch, message, undoable) {
  const now = FamilyCloud.records();
  const before = Object.fromEntries(Object.keys(patch).map(id => [id, now[id] || blank(id, patch[id])]));
  const put = values => { for (const [id, value] of Object.entries(FamilyCloud.put(values))) if ('pt'.includes(id[0])) team.mine[id] = value; };
  put(patch);
  if (message) notify(message, undoable ? () => { put(before); notify('已復原'); } : undefined);
}

// 只送有變的地方：換日期寫 p_，改時間寫 t_，自己排的順序和自動算的不同才寫 o_。
function planPatch(next, set = {}) {
  const patch = {};
  const at = Date.now();
  const now = FamilyCloud.records();
  const plans = Object.fromEntries(Object.entries(team.plans).map(([id, value]) => [id, { day: value.day, n: value.n, at: value.at }]));
  let n = at;
  for (const key of planKeys) for (const id of next[key]) {
    const from = dayOf(id);
    if (from === key) continue;
    const old = team.plans[id];
    const { t, tb, ta } = now[`p_${id}`] || {};
    patch[`p_${id}`] = { ...(old && ta && { t, tb, ta }), day: key, n: n += 1, add: old?.add || team.me, by: team.me, at };
    plans[id] = patch[`p_${id}`];
    if (!old && setTimeOf(id) && !(id in set)) set = { ...set, [id]: '' };
  }
  for (const id of Object.keys(team.plans)) {
    if (planKeys.some(key => next[key].includes(id))) continue;
    patch[`p_${id}`] = { ...now[`p_${id}`], day: '', by: team.me, at };
    delete plans[id];
    if (setTimeOf(id)) set = { ...set, [id]: '' };
  }
  for (const [id, t] of Object.entries(set)) if (t !== setTimeOf(id)) patch[`t_${id}`] = { t, by: team.me, at };
  for (const { key } of days) {
    const timeFor = id => (id in set ? set[id] : setTimeOf(id)) || bookTime(id, key);
    if (dayOrder(key, plansOn(key, plans), team.orders[key] || [], timeFor).join() !== next[key].join()) patch[`o_${key}`] = { ids: next[key], by: team.me, at };
  }
  return patch;
}

// 「想去」只是各人投票，不會動到已經排好日期的行程。
const toggleTeamWant = id => withMe(() => {
  const on = !isMine(id);
  const others = wantedBy(id).filter(want => want.person !== team.me).length;
  const patch = { [`w_${id}_${team.me}`]: { on, at: Date.now() } };
  const key = dayOf(id);
  // 舊版的「想去」會多寫一筆未定日期，最後一個人取消時一起收掉。
  if (!on && !others && team.plans[id]?.day === '0') patch[`p_${id}`] = { ...FamilyCloud.records()[`p_${id}`], day: '', by: team.me, at: Date.now() };
  const { zh } = place[id];
  commit(patch, on ? `${others ? `連你有 ${others + 1} 人想去` : '記下你想去'}：${zh}` : `你不想去了：${zh}${dayByKey[key] ? `。行程裡的 ${dayLabel(key)} 不變` : ''}`, true);
});

const setTeamCheck = (name, on, message = '') => withMe(() => commit({ [`c_${name}`]: { on, by: team.me, at: Date.now() } }, message, true));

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
  if (!isTeam()) return FamilyCloud.on ? notify('正在連到全家的行程，等一下再寫') : askUnlock('解鎖後才能寫，寫了全家都看得到');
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
  // 記了訂位時間，當天的順序會自己照時間排。
  const time = place[to] && form.elements.kind.value === 'book' && dayByKey[dayOf(to)] ? bookTime(to) : '';
  if (time) return notify(`已記下，${dayLabel(dayOf(to))} 的順序照 ${time} 排`);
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
// 卡片上：幾個人想去、誰排的日期。
function whoLine(id, inDay = false) {
  if (!isTeam()) return '';
  const names = wantedBy(id).map(want => nameOf(want.person));
  const { by, day } = team.plans[id] || {};
  const parts = [names.length ? `<b>${names.length} 人想去</b>　${esc(names.join('、'))}` : '', dayByKey[day] ? inDay ? `${esc(nameOf(by))}排的` : `${esc(nameOf(by))}排到 ${dayLabel(day)}` : ''].filter(Boolean);
  return parts.length ? `<p class="wants">${parts.join(inDay ? '・' : '<br>')}</p>` : '';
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
// 訂位直接放在卡片上，其他留言放在詳情裡。
const cardNotes = id => isTeam() ? `${noteItems(notesOf(id).filter(note => !['hours', 'book'].includes(note.kind)))}<button class="note-add" type="button" data-note="${id}">${icons.plus}記訂位、營業時間或建議</button>` : '';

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
    if (value?.on && input.closest('.checklist')) input.closest('label').insertAdjacentHTML('beforeend', `<small>${esc(nameOf(value.by))}</small>`);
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
