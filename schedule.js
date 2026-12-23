'use strict';

/* 每站幾點到、來不來得及，還有年夜飯決定哪一家。
   全家共用時，時間記在 p_地方 的 t，年夜飯記在 c_nye；沒解鎖時記在這支手機。 */

/* ---------- 時間 ---------- */
const toMinutes = text => { const [hour, minute] = text.split(':').map(Number); return hour * 60 + minute; };
// 凌晨 4 點前算前一天的深夜，宵夜才排得進去。
const lateMinutes = text => { const value = toMinutes(text); return value < 240 ? value + 1440 : value; };
const clockText = value => `${String(Math.floor(value / 60) % 24).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
const minStay = item => Math.round((stayHours(item)?.[0] || 0) * 60);
const stayText = value => value % 60 ? value > 60 ? `${value / 60} 小時` : `${value} 分鐘` : `${value / 60} 小時`;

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
const setTimeOf = id => isTeam() ? team.plans[id]?.t || '' : times[id] || '';
const timeOf = id => setTimeOf(id) || bookTime(id);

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

// 照順序走一遍，用最短停留往後推，找出排不進去的站。不含車程，所以提醒的都是真的來不及。
function timeNotes(key, ids = plan[key]) {
  const result = {};
  if (!dayByKey[key]) return result;
  const { land, from, to } = dayWindow(key);
  let clock = null;
  for (const id of ids) {
    const item = place[id];
    const notes = result[id] = [];
    const stay = minStay(item);
    const time = timeOf(id);
    const open = openOn(item, key);
    if (time) {
      const at = lateMinutes(time);
      const booked = bookTime(id, key);
      if (booked && booked !== time) notes.push(`訂位是 ${booked}，這裡排 ${time}`);
      if (from && at < from) notes.push(`${clockText(land)} 才落地，估計 ${clockText(from)} 才到市區`);
      else if (to && at + stay > to) notes.push(`${clockText(to)} 就要出發去機場`);
      else if (open) notes.push(openClash(item, at, open, stay));
      if (clock !== null && at < clock) notes.push(`和前面的站太近：照最短停留，${clockText(clock)} 才走得開，還沒算車程`);
      clock = Math.max(clock ?? 0, at) + stay;
    } else {
      if (open) {
        const first = open.spans[0][0];
        const end = open.last ?? open.spans[open.spans.length - 1][1];
        if (from && end <= from) notes.push(`${clockText(land)} 才落地，估計 ${clockText(from)} 才到市區，這裡 ${clockText(end)} 就${open.last ? `停止${item.type === 'eat' ? '點餐' : '入場'}` : '關門'}`);
        if (to && first >= to) notes.push(`${clockText(first)} 才開，${clockText(to)} 就要出發去機場`);
      }
      if (clock !== null) clock += stay;
    }
    result[id] = notes.filter(Boolean);
  }
  return result;
}

// 有定時間的照先後排，其他的盡量不動。
function slotByTime(list, id, timeFor = timeOf) {
  const time = timeFor(id);
  if (!time) return list;
  const at = lateMinutes(time);
  const rest = list.filter(other => other !== id);
  const timed = rest.map((other, index) => ({ index, at: timeFor(other) && lateMinutes(timeFor(other)) })).filter(entry => entry.at);
  const after = timed.find(entry => entry.at > at)?.index ?? rest.length;
  const before = (timed.filter(entry => entry.at <= at && entry.index < after).pop()?.index ?? -1) + 1;
  rest.splice(Math.min(Math.max(list.indexOf(id), before), after), 0, id);
  return rest;
}

// 照這個順序走，定好時間的站總共會遲到幾分鐘（只算最短停留）。
function lateBy(order) {
  let clock = null;
  let late = 0;
  for (const id of order) {
    const at = timeOf(id) && lateMinutes(timeOf(id));
    if (at && clock !== null) late += Math.max(0, clock - at);
    clock = at ? Math.max(clock ?? 0, at) : clock;
    if (clock !== null) clock += minStay(place[id]);
  }
  return late;
}

// 排順路：定好時間的站照時間排死，其他的插進最順的空檔。
function smoothOrder(ids, start, end) {
  const timed = ids.filter(timeOf).sort((a, b) => lateMinutes(timeOf(a)) - lateMinutes(timeOf(b)));
  if (!timed.length) return shortestOrder(ids, start, end);
  const cost = order => {
    const points = [start, ...order.map(id => place[id]), end].filter(Boolean);
    const length = points.slice(1).reduce((sum, point, index) => sum + km(points[index], point), 0);
    return length + 10 * lateBy(order);
  };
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

function keepTimes(next) {
  times = next;
  write(timesKey, Object.keys(next).length ? next : null);
}

function setTime(id, value) {
  const key = dayOf(id);
  const message = value ? `${place[id].zh}：${value} 到` : `已清掉時間：${place[id].zh}`;
  const timeFor = other => other === id ? value || bookTime(id) : timeOf(other);
  if (isTeam()) return withMe(() => {
    const next = clonePlan(plan);
    next[key] = slotByTime(next[key], id, timeFor);
    const patch = planPatch(next);
    patch[`p_${id}`] = { ...(patch[`p_${id}`] || team.plans[id]), t: value, tb: team.me, ta: Date.now() };
    commit(patch, message, true);
  });
  const old = { times, plan: clonePlan(plan) };
  const { [id]: _old, ...others } = times;
  keepTimes(value ? { ...others, [id]: value } : others);
  changePlan(target => { target[key] = slotByTime(target[key], id, timeFor); }, '', { also: plan[key] });
  notify(message, () => {
    keepTimes(old.times);
    changePlan(target => Object.assign(target, old.plan), '已復原', { also: old.plan[key] });
  });
}

function openTime(id) {
  const item = place[id];
  const day = dayByKey[dayOf(id)];
  const hours = isTeam() && hoursNote(id)?.text || item.key.hours;
  const booked = bookTime(id);
  const facts = [[item.type === 'eat' ? '營業' : '開放', hours], ['停留', item.key.stay], ['訂位', booked]].filter(([, value]) => value);
  $('time').innerHTML = `<form id="time-form" data-id="${id}">
    <h2 id="time-title">幾點到${esc(item.zh)}？</h2>
    <dl class="key wide">${[['日期', `${day.date}（${day.week}）`], ...facts].map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
    <label class="sr-only" for="time-input">抵達時間</label>
    <input id="time-input" name="time" type="time" required value="${timeOf(id)}">
    <div class="actions"><button class="btn primary" type="submit">儲存</button>${setTimeOf(id) ? '<button class="btn" type="button" data-cleartime>清掉時間</button>' : ''}<button class="btn" type="button" data-closetime>取消</button></div></form>`;
  $('time').showModal();
  $('time-input').focus();
}
const timeButton = id => {
  const time = timeOf(id);
  return `<button class="at${time ? ' set' : ''}" type="button" data-time="${id}" aria-label="${time ? `${time} 到，改時間` : '定時間'}：${esc(place[id].zh)}">${time ? `${time}<small>${setTimeOf(id) ? '到' : '訂位'}</small>` : `${icons.plus}時間`}</button>`;
};
const timeTag = id => timeOf(id) ? `<time>${timeOf(id)}</time> ` : '';

/* ---------- 年夜飯 ---------- */
const nyeId = () => {
  const id = isTeam() ? team.checks.nye?.on && team.checks.nye.pick : nyePick;
  return place[id]?.nye ? id : '';
};

function chooseNye(id) {
  const undo = nyeId() === id;
  const zh = place[id].zh;
  const message = undo ? '已取消，年夜飯還沒決定' : `年夜飯決定了：${zh}，排在 2/5`;
  const toEve = target => {
    if (undo || target[5].includes(id)) return;
    removeFrom(target, id);
    target[5] = slotByTime([...target[5], id], id);
  };
  if (isTeam()) return withMe(() => {
    const next = clonePlan(plan);
    toEve(next);
    commit({ ...planPatch(next), c_nye: { on: !undo, pick: id, by: team.me, at: Date.now() } }, message, true);
  });
  const old = { pick: nyePick, plan: clonePlan(plan) };
  const save = pick => { nyePick = pick; write(nyeKey, pick || null); };
  const also = spots.filter(item => item.nye).map(item => item.id);
  save(undo ? '' : id);
  changePlan(toEve, '', { also });
  notify(message, () => { save(old.pick); changePlan(target => Object.assign(target, old.plan), '已復原', { also }); });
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
const wantNames = id => isTeam() ? wantedBy(id).map(want => nameOf(want.person)).join('、') : '';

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

/* ---------- 事件 ---------- */
document.addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target) return;
  const data = target.dataset;
  if (data.time) openTime(data.time);
  else if ('closetime' in data) $('time').close();
  else if ('cleartime' in data) { const { id } = $('time-form').dataset; $('time').close(); setTime(id, ''); }
  else if (data.nye) chooseNye(data.nye);
  else if ('nyelist' in data) {
    clearFilters();
    filters.type = 'nye';
    history.pushState(null, '', '#find');
    setView('find');
    applyFilters();
  }
});
document.addEventListener('submit', event => {
  if (event.target.id !== 'time-form') return;
  event.preventDefault();
  const { id } = event.target.dataset;
  const { value } = event.target.elements.time;
  $('time').close();
  if (value !== setTimeOf(id)) setTime(id, value);
});
