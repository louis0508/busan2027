'use strict';

/* 每站幾點到、來不來得及，還有年夜飯決定哪一家。
   全家共用時，時間記在 t_地方，年夜飯記在 c_nye；沒解鎖時記在這支手機。 */

/* ---------- 時間 ---------- */
const toMinutes = text => { const [hour, minute] = text.split(':').map(Number); return hour * 60 + minute; };
// 凌晨 4 點前算前一天的深夜，宵夜才排得進去。
const lateMinutes = text => { const value = toMinutes(text); return value < 240 ? value + 1440 : value; };
const clockText = value => `${String(Math.floor(value / 60) % 24).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
const minStay = item => Math.round((stayHours(item)?.[0] || 0) * 60);
const stayText = value => value % 60 ? value > 60 ? `${value / 60} 小時` : `${value} 分鐘` : `${value / 60} 小時`;
// 13:57 念成「下午 1:57」，選錯上午下午一眼看得出來。
function spoken(text) {
  const [hour, minute] = text.split(':');
  const value = Number(hour);
  const part = value < 5 ? '凌晨' : value < 12 ? '上午' : value === 12 ? '中午' : value < 18 ? '下午' : '晚上';
  return `${part} ${value > 12 ? value - 12 : value}:${minute}`;
}

// 訂位的時間直接從留言讀：18:00、晚上 6 點、下午 5 點半。分不出早晚的不猜。
function timeIn(text) {
  const match = text.match(/(早上|上午|中午|下午|傍晚|晚上)?\s*(?<!\d)(\d{1,2})\s*(?:[:：]([0-5]\d)|點\s*(半|[0-5]?\d(?=\s*分))?)/);
  if (!match) return '';
  const [, part, hourText, minuteText, half] = match;
  let hour = Number(hourText);
  if (hour > 23 || (!part && hour < 8)) return '';
  if (/下午|傍晚|晚上/.test(part || '') && hour < 12) hour += 12;
  return `${String(hour).padStart(2, '0')}:${minuteText || (half === '半' ? '30' : String(half || 0).padStart(2, '0'))}`;
}
const datesIn = text => text.match(/(?<!\d)2\/[3-7](?!\d)/g);
function bookTime(id, key = dayOf(id)) {
  if (!isTeam() || !dayByKey[key]) return '';
  const times = notesOf(id).filter(note => note.kind === 'book' && (datesIn(note.text)?.includes(dayByKey[key].date) ?? true)).map(note => timeIn(note.text));
  return times.filter(Boolean).pop() || '';
}
const setTimeOf = id => isTeam() ? team.times[id] || '' : times[id] || '';
const timeOn = (id, key) => setTimeOf(id) || bookTime(id, key);
const timeOf = id => timeOn(id, dayOf(id));

/* ---------- 車程 ---------- */
// 照直線距離估：1 公里內用走的（一小時 3 公里），再遠算計程車。和資料裡寫的計程車時間比對過，差距多半在 5 分內。
function rideMinutes(from, to) {
  const gap = km(from, to);
  if (gap < .05) return 0;
  return Math.max(5, Math.ceil((gap < 1 ? gap * 1.3 / 3 * 60 : 6 + 1.75 * gap) / 5) * 5);
}
const rideText = value => value < 60 ? `${value} 分鐘` : `${Math.round(value / 30) / 2} 小時`;

/* ---------- 營業時間 ---------- */
const spans = text => text.split(',').map(part => {
  const [from, to] = part.split('/')[0].split('-').map(toMinutes);
  return [from, to <= from ? to + 1440 : to];
});
function openOn(item, key) {
  if (item.off?.includes(key)) return null;
  const note = isTeam() && hoursNote(item.id);
  // 家人補的時間優先；讀不出時段就不比對，免得拿舊資料提醒錯。
  if (note && (datesIn(note.text)?.includes(dayByKey[key].date) ?? true)) {
    const found = [...note.text.matchAll(/(\d{1,2}:\d{2})\s*[–\-~～到至]\s*(\d{1,2}:\d{2})/g)].map(match => `${match[1]}-${match[2]}`);
    return found.length ? { spans: spans(found.join()), last: null } : null;
  }
  const text = item.open?.[key] || item.open?.d;
  if (!text) return null;
  const last = text.split('/')[1];
  return { spans: spans(text), last: last ? toMinutes(last) : null };
}
const isOpenAt = (open, at) => open.spans.some(([from, to]) => at >= from && at < to);

// 班機日能用的時間：落地後約 90 分鐘才到市區（出關 50 分、車程 40 分）；回程看「出發」那一步，沒有就抓起飛前 3 小時。
function dayWindow(key) {
  const flight = family?.flights?.find(item => item.date === dayByKey[key]?.iso);
  const valid = text => /^\d{1,2}:\d{2}$/.test(text || '');
  if (key === '3' && valid(flight?.arr)) return { land: toMinutes(flight.arr), from: toMinutes(flight.arr) + 90 };
  if (key === '7' && valid(flight?.dep)) {
    const leave = family.steps?.find(step => /出發/.test(step.text) && valid(step.time));
    return { to: leave ? toMinutes(leave.time) : toMinutes(flight.dep) - 180 };
  }
  return {};
}

function openClash(item, at, open, stay) {
  const end = open.spans[open.spans.length - 1][1];
  const span = open.spans.find(([from, to]) => at >= from && at < to);
  if (!span) {
    const next = open.spans.find(([from]) => from > at);
    if (!next) return `${clockText(at)} 已經打烊，${clockText(end)} 關門`;
    return open.spans[0] === next ? `${clockText(at)} 還沒開，${clockText(next[0])} 開門` : `${clockText(at)} 在休息，${clockText(next[0])} 再開`;
  }
  if (open.last && at > open.last) return `${clockText(open.last)} 就停止${item.type === 'eat' ? '點餐' : '入場'}了`;
  if (stay && at + stay > span[1]) return `${clockText(span[1])} ${span[1] === end ? '關門' : '開始休息'}，待不到 ${stayText(stay)}`;
  return '';
}

// 照順序走一遍，用最短停留加估計的車程往後推。hard 是真的不行，其他是要留意。
function timeNotes(key, ids = plan[key]) {
  const result = {};
  if (!dayByKey[key]) return result;
  const { land, from, to } = dayWindow(key);
  const home = family?.hotel?.lat ? family.hotel : null;
  let clock = null; // 上一站最快走得開的時間
  let last = '';
  for (const id of ids) {
    const item = place[id];
    const notes = result[id] = [];
    const note = (text, hard = false, muse = false) => { if (text) notes.push({ text, hard, muse }); };
    const unsure = fromMuse(item, 'hours') && !(isTeam() && hoursNote(id));
    const stay = minStay(item);
    const time = timeOn(id, key);
    const open = openOn(item, key);
    const ride = last ? rideMinutes(place[last], item) : 0;
    if (time) {
      const at = lateMinutes(time);
      const booked = bookTime(id, key);
      if (booked && booked !== time) note(`訂位是 ${booked}，這裡排 ${time}`, true);
      if (at >= 1440 && !(open && isOpenAt(open, at))) {
        const end = open && open.spans[open.spans.length - 1][1];
        note(`${time} 是凌晨${end ? `，這裡 ${clockText(end)} 就關門` : ''}。要排下午請改成 ${clockText(at - 720)}`, true);
      } else if (from && at < from) note(`${clockText(land)} 才落地，估計 ${clockText(from)} 才到市區`, true);
      else if (to && at + stay > to) note(`${clockText(to)} 就要出發去機場`, true);
      else if (to && home && at + stay + rideMinutes(item, home) > to) note(`回到住處估 ${clockText(at + stay + rideMinutes(item, home))}，${clockText(to)} 就要出發去機場`);
      else if (open) { const clash = openClash(item, at, open, stay); note(clash, !item.hq && !unsure && !/待不到/.test(clash), unsure); }
      if (clock !== null) {
        if (last && timeOn(last, key) && lateMinutes(timeOn(last, key)) === at) note(`和${place[last].zh}排在同一個時間`, true);
        else if (at < clock) note(`排太近：前一站照最短停留，${clockText(clock)} 才走得開`, true);
        else if (at < clock + ride) note(`車程估 ${ride} 分鐘，前一站 ${clockText(clock)} 離開，${clockText(clock + ride)} 才到`);
      }
      clock = Math.max(clock === null ? 0 : clock + ride, at) + stay;
    } else {
      if (open) {
        const first = open.spans[0][0];
        const end = open.last ?? open.spans[open.spans.length - 1][1];
        if (from && end <= from) note(`${clockText(land)} 才落地，估計 ${clockText(from)} 才到市區，這裡 ${clockText(end)} 就${open.last ? `停止${item.type === 'eat' ? '點餐' : '入場'}` : '關門'}`, true);
        if (to && first >= to) note(`${clockText(first)} 才開，${clockText(to)} 就要出發去機場`, true);
      }
      if (clock !== null) clock += ride + stay;
    }
    last = id;
  }
  return result;
}

// 一天大概要花多久：最短停留加估計的車程。
function dayLoad(key) {
  const points = dayPoints(key);
  const ride = points.slice(1).reduce((sum, point, index) => sum + rideMinutes(points[index], point), 0);
  const stay = plan[key].reduce((sum, id) => sum + minStay(place[id]), 0);
  return { ride, full: ride + stay > 480 };
}

/* ---------- 順序 ---------- */
// 把一站放進時間對的位置，其他的不動。
function slotByTime(list, id, timeFor = timeOf, hint = list.indexOf(id)) {
  const rest = list.filter(other => other !== id);
  const time = timeFor(id);
  if (!time) return list;
  const at = lateMinutes(time);
  const timed = rest.map((other, index) => ({ index, at: timeFor(other) && lateMinutes(timeFor(other)) })).filter(entry => entry.at);
  const after = timed.find(entry => entry.at > at)?.index ?? rest.length;
  const before = (timed.filter(entry => entry.at <= at && entry.index < after).pop()?.index ?? -1) + 1;
  rest.splice(Math.min(Math.max(hint, before), after), 0, id);
  return rest;
}

// 整天照時間排：已經照先後的不動，錯開的才移；沒定時間的留在原本的位置。
function byTime(ids, timeFor = timeOf) {
  const at = new Map(ids.filter(id => timeFor(id)).map(id => [id, lateMinutes(timeFor(id))]));
  const timed = [...at.keys()];
  const run = [];
  for (let i = timed.length - 1; i >= 0; i -= 1) {
    run[i] = 1 + Math.max(0, ...run.slice(i + 1).filter((_, j) => at.get(timed[i + 1 + j]) >= at.get(timed[i])));
  }
  const keep = [];
  for (let i = 0, need = Math.max(0, ...run); i < timed.length; i += 1) {
    if (run[i] === need && need && (!keep.length || at.get(timed[i]) >= at.get(keep[keep.length - 1]))) { keep.push(timed[i]); need -= 1; }
  }
  const moved = timed.filter(id => !keep.includes(id));
  return moved.reduce((list, id) => slotByTime(list, id, timeFor, ids.indexOf(id)), ids.filter(id => !moved.includes(id)));
}

// 照這個順序走，定好時間的站總共會遲到幾分鐘（最短停留加估計的車程）。
function lateBy(order) {
  let clock = null;
  let late = 0;
  let last = null;
  for (const id of order) {
    const item = place[id];
    if (clock !== null) clock += rideMinutes(last, item);
    const at = timeOf(id) && lateMinutes(timeOf(id));
    if (at && clock !== null) late += Math.max(0, clock - at);
    clock = at ? Math.max(clock ?? 0, at) : clock;
    if (clock !== null) clock += minStay(item);
    last = item;
  }
  return late;
}

// 排順路：定好時間的站照時間排死，其他的插進最順的空檔。
function smoothOrder(ids, start, end) {
  const timed = ids.filter(timeOf).sort((a, b) => lateMinutes(timeOf(a)) - lateMinutes(timeOf(b)));
  if (!timed.length) return shortestOrder(ids, start, end);
  const cost = order => pathLength(order, start, end) + 10 * lateBy(order);
  const best = (order, id) => {
    const options = Array.from({ length: order.length + 1 }, (_, index) => [...order.slice(0, index), id, ...order.slice(index)]);
    return options.reduce((low, option) => cost(option) < cost(low) - 1e-9 ? option : low);
  };
  const loose = ids.filter(id => !timed.includes(id));
  let order = loose.reduce(best, timed);
  for (let round = 0; round < 6; round += 1) {
    const next = loose.reduce((current, id) => best(current.filter(other => other !== id), id), order);
    if (cost(next) >= cost(order) - 1e-9) break;
    order = next;
  }
  return order;
}
const pathLength = (ids, start, end) => {
  const points = [start, ...ids.map(id => place[id]), end].filter(Boolean);
  return points.slice(1).reduce((sum, point, index) => sum + km(points[index], point), 0);
};

// 先給看排完的樣子，按了才套用。
function previewSort(key) {
  const { start, end } = endpoints(key);
  const before = plan[key].join();
  const order = smoothOrder(plan[key], start, end);
  const fixed = order.filter(timeOf).length;
  if (order.join() === before) return notify(fixed ? '定好時間的站不動，其他的順序已經很順' : '現在的順序已經很順，不用調整');
  ask({
    title: '改成這個順序？',
    body: `<ol class="preview">${order.map((id, index) => `<li${plan[key][index] === id ? '' : ' class="moved"'}><b>${index + 1}</b><span>${timeTag(id)}${esc(place[id].zh)}</span></li>`).join('')}</ol>
      <p>直線合計 ${distance(pathLength(plan[key], start, end))}，改成 ${distance(pathLength(order, start, end))}。${fixed ? '定好時間的站照時間先後。' : ''}車程是估的，營業時間請再看一眼。</p>`,
    choices: [{ label: '套用', run() {
      if (plan[key].join() !== before) return notify('家人剛剛改了這天的行程，請再按一次「依距離排順路」');
      changePlan(target => { target[key] = order; }, '已改成新的順序', { undoable: true });
    } }]
  });
}

function keepTimes(next) {
  times = next;
  write(timesKey, Object.keys(next).length ? next : null);
}

function setTime(id, value) {
  const { zh } = place[id];
  let message;
  changePlan(target => {
    const key = dayOf(id);
    const timeFor = other => other === id ? value || bookTime(id, key) : timeOn(other, key);
    const before = target[key].join();
    target[key] = byTime(slotByTime(target[key], id, timeFor), timeFor);
    message = !value ? `已清掉時間：${zh}`
      : target[key].join() === before ? `${zh}：${spoken(value)}到`
      : `已照時間排好，${zh}排在第 ${target[key].indexOf(id) + 1} 站`;
  }, () => message, { undoable: true, set: { [id]: value }, also: plan[dayOf(id)] });
}

function openTime(id) {
  const item = place[id];
  const day = dayByKey[dayOf(id)];
  const hours = isTeam() && hoursNote(id)?.text || item.key.hours;
  const booked = bookTime(id);
  const facts = [[item.type === 'eat' ? '營業' : '開放', hours], ['停留', item.key.stay], ['訂位', booked]].filter(([, value]) => value);
  $('time').innerHTML = `<form id="time-form" data-id="${id}">
    <h2 id="time-title">幾點到${esc(item.zh)}？</h2>
    <dl class="key wide">${[['日期', `${day.date}（${day.week}）`], ...facts].map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}${value === item.key.hours && fromMuse(item, 'hours') ? ` ${museTag}` : ''}</dd></div>`).join('')}</dl>
    <label class="sr-only" for="time-input">抵達時間</label>
    <input id="time-input" name="time" type="time" required value="${timeOf(id)}">
    <div id="time-said" role="status"></div>
    <div class="actions"><button class="btn primary" type="submit">儲存</button>${setTimeOf(id) ? '<button class="btn" type="button" data-cleartime>清掉時間</button>' : ''}<button class="btn" type="button" data-closetime>取消</button></div></form>`;
  $('time').showModal();
  sayTime();
  $('time-input').focus();
}
// 半夜到早上 6 點多半是上午、下午選反了，直接問。店那時真的有開就不問。
function sayTime() {
  const { id } = $('time-form').dataset;
  const { value } = $('time-input');
  const open = openOn(place[id], dayOf(id));
  const odd = value && toMinutes(value) < 360 && !(open && isOpenAt(open, lateMinutes(value)));
  const other = odd && clockText(toMinutes(value) + 720);
  $('time-said').innerHTML = !value ? '' : !odd ? `<p class="said">${spoken(value)}</p>`
    : `<p class="warn">現在選的是${spoken(value)}。</p><button class="btn" type="button" data-usetime="${other}">改成${spoken(other)}</button>`;
}
const timeButton = id => {
  const time = timeOf(id);
  return `<button class="at${time ? ' set' : ''}" type="button" data-time="${id}" aria-label="${time ? `${spoken(time)}到，改時間` : '定時間'}：${esc(place[id].zh)}">${time ? `${time}<small>${toMinutes(time) < 240 ? '凌晨' : setTimeOf(id) ? '到' : '訂位'}</small>` : `${icons.plus}時間`}</button>`;
};
const timeTag = id => timeOf(id) ? `<time>${timeOf(id)}</time> ` : '';

/* ---------- 年夜飯 ---------- */
const nyeId = () => {
  const id = isTeam() ? team.checks.nye?.on && team.checks.nye.pick : nyePick;
  return place[id]?.nye ? id : '';
};

function saveNye(id, on, message, edit) {
  changePlan(edit, message, {
    undoable: true, also: spots.filter(item => item.nye).map(item => item.id), nye: on ? id : '',
    extra: () => ({ c_nye: { on, pick: id, by: team.me, at: Date.now() } })
  });
}

// 換一家或重新決定時，先問原本那家還留不留在 2/5。
function chooseNye(id) {
  const old = nyeId();
  const undo = old === id;
  const { zh } = place[id];
  const toEve = target => {
    if (undo) return;
    if (target[5].includes(id)) {
      // 原本就在 2/5、還沒定時間：移到下午的行程後面，年夜飯不會夾在白天。
      const daytime = target[5].filter(other => other !== id && timeOn(other, '5') && lateMinutes(timeOn(other, '5')) < 1020).pop();
      if (timeOn(id, '5') || !daytime || target[5].indexOf(daytime) < target[5].indexOf(id)) return;
      target[5] = target[5].filter(other => other !== id);
      target[5].splice(target[5].indexOf(daytime) + 1, 0, id);
      return;
    }
    removeFrom(target, id);
    target[5] = slotByTime([...target[5], id], id, other => timeOn(other, '5'));
  };
  const message = undo ? '年夜飯改成還沒決定' : `年夜飯決定了：${zh}，排在 2/5`;
  if (!old) return saveNye(id, true, message, toEve);
  const planned = dayOf(old) === '5';
  const by = isTeam() && team.checks.nye?.by;
  const booked = books(old).map(note => note.text).pop();
  const leave = where => target => { removeFrom(target, old); if (where) target[where].push(old); toEve(target); };
  const save = (edit, extra = '') => () => saveNye(id, !undo, message + extra, edit);
  ask({
    title: undo ? '重新決定年夜飯？' : `年夜飯改成${zh}？`,
    body: `<p>現在是${esc(place[old].zh)}${by ? `，${esc(nameOf(by))}決定的` : ''}。</p>${booked ? `<p class="warn hard">這家記了訂位：${esc(booked)}。不去的話記得取消。</p>` : ''}`,
    choices: planned ? [
      { label: `${esc(place[old].zh)}留作備案`, run: save(leave('0'), `。${place[old].zh}移到「還沒排日期」`) },
      { label: `${esc(place[old].zh)}從 2/5 移除`, run: save(leave('')) }
    ] : [{ label: undo ? '重新決定' : '改成這家', run: save(toEve) }]
  });
}

// 已經決定了，2/5 晚上還排著別家候選就提醒。
function nyeClash(id) {
  const chosen = nyeId();
  if (!chosen || chosen === id || !place[id].nye || dayOf(id) !== '5') return '';
  return timeOf(id) && lateMinutes(timeOf(id)) < 960 ? '' : `年夜飯已經決定${place[chosen].zh}`;
}

const nyeButton = id => {
  const chosen = nyeId() === id;
  return `<button class="btn nye-pick" type="button" data-nye="${id}" aria-pressed="${chosen}">${chosen ? `${icons.check}年夜飯決定這家` : '年夜飯就這家'}</button>`;
};
const books = id => isTeam() ? notesOf(id).filter(note => note.kind === 'book') : [];

function nyeBanner() {
  const id = nyeId();
  if (!id) return '';
  const value = isTeam() && team.checks.nye;
  return `<section class="nye-set"><p>年夜飯決定了${value ? `<small>${esc(nameOf(value.by))}・${when(value.at)}</small>` : ''}</p>
    <h4><a href="#c-${id}">${esc(place[id].zh)}</a></h4>
    ${isTeam() ? noteItems(books(id)) || '<p class="todo">還沒記訂位。訂好後記一筆，時間會自動排進 2/5。</p>' : ''}
    <div class="actions">${isTeam() && !books(id).length ? `<button class="btn primary" type="button" data-note="${id}:book">記訂位</button>` : ''}<a class="btn" href="#plan-5">看 2/5 行程</a><button class="btn" type="button" data-nye="${id}">重新決定</button></div></section>`;
}
const nyeReminder = key => key === '5' && !nyeId() ? '<p class="todo eve">年夜飯還沒決定。<button type="button" data-nyelist>看候選</button></p>' : '';

// 打電話問到的結果：點一下換成下一個狀態，全家一起更新。
const stateNames = { '': '待確認', yes: '可以', no: '不行' };
const stateKinds = { open: '2/5 晚上', seat: '8 人訂位' };
const stateOf = (id, kind) => team.states[`${id}_${kind}`]?.v || '';
const stateButton = (id, kind) => {
  const value = isTeam() ? stateOf(id, kind) : '';
  const by = value && team.states[`${id}_${kind}`].by;
  const text = `${stateKinds[kind]}<b>${stateNames[value]}</b>${by ? `<small>${esc(nameOf(by))}</small>` : ''}`;
  return isTeam() ? `<button class="state ${value}" type="button" data-state="${id}_${kind}" aria-label="${esc(place[id].zh)}，${stateKinds[kind]}：${stateNames[value]}，點一下改">${text}</button>` : `<span class="state">${text}</span>`;
};
function nextState(name) {
  const [id, kind] = name.split('_');
  const v = { '': 'yes', yes: 'no', no: '' }[stateOf(id, kind)];
  withMe(() => commit({ [`s_${name}`]: { v, by: team.me, at: Date.now() } }, `${place[id].zh}，${stateKinds[kind]}：${stateNames[v]}`, true));
}

/* ---------- 台幣 ---------- */
// 2026-12-23 的匯率（open.er-api.com）：1 元台幣換 40.4 韓元。
const wonPerTwd = 40.4;
const twd = text => {
  const found = [...(text || '').matchAll(/₩?([\d,]{4,})/g)].map(match => Math.round(Number(match[1].replace(/,/g, '')) / wonPerTwd / 10) * 10).filter(Boolean);
  return text?.includes('₩') && found.length ? `約 ${found.map(value => value.toLocaleString('en-US')).join('–')} 元` : '';
};

/* ---------- 事件 ---------- */
document.addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target) return;
  const data = target.dataset;
  if (data.time) openTime(data.time);
  else if ('closetime' in data) $('time').close();
  else if ('cleartime' in data) { const { id } = $('time-form').dataset; $('time').close(); setTime(id, ''); }
  else if (data.usetime) { $('time-input').value = data.usetime; sayTime(); }
  else if (data.nye) chooseNye(data.nye);
  else if (data.state) nextState(data.state);
  else if ('nyelist' in data) {
    clearFilters();
    filters.type = 'nye';
    history.pushState(null, '', '#find');
    setView('find');
    applyFilters();
  }
});
document.addEventListener('input', event => { if (event.target.id === 'time-input') sayTime(); });
document.addEventListener('submit', event => {
  if (event.target.id !== 'time-form') return;
  event.preventDefault();
  const { id } = event.target.dataset;
  const { value } = event.target.elements.time;
  $('time').close();
  if (value !== setTimeOf(id)) setTime(id, value);
});
