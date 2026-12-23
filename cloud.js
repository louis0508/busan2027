'use strict';

/* 全家共用的行程：Firebase Realtime Database（REST），不用 SDK。
   每一筆都先在手機上加密才上傳，資料庫只有編號和密文。
   空間編號和金鑰都由解鎖碼推導，不寫在這個公開的檔案裡。 */
const FamilyCloud = (() => {
  const configured = 'https://busan2027-a9af4-default-rtdb.asia-southeast1.firebasedatabase.app';
  const cacheKey = 'busan-cloud-cache-v1';
  const queueKey = 'busan-cloud-queue-v1';
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const url = (local && new URLSearchParams(location.search).get('cloud')) || configured;

  let room = '';
  let key = null;
  let source = null;
  let base = {};    // 資料庫上的內容
  let queue = {};   // 這支手機改了、還沒送出的內容
  let hooks = null;
  let state = 'off'; // off、connecting、online、offline、denied
  let ready = false; // 收過一次完整內容
  let fresh = false; // 這次連線已經拿到最新內容，才送出離線時改的
  let chain = Promise.resolve();
  let sending = false;
  let retry = 0;
  let beat = 0;       // 最後一次收到資料庫訊息的時間

  const load = name => { try { return JSON.parse(localStorage.getItem(name)) || {}; } catch { return {}; } };
  const save = (name, value) => { try { localStorage.setItem(name, JSON.stringify(value)); } catch { /* 存不下時仍可在線上使用 */ } };
  const pending = () => Object.keys(queue).length;
  const records = () => ({ ...base, ...queue });
  // z 是寫入的時間。舊版寫的沒有 z，就看它自己記的時間。
  const stamp = value => Math.max(value?.z || 0, value?.at || 0, value?.ta || 0);

  function setState(next) {
    state = next;
    hooks?.status();
  }

  function later() {
    clearTimeout(retry);
    retry = setTimeout(() => { connect(); flush(); }, 12000);
  }

  // 連不上時分辨是沒有網路，還是資料庫的規則不允許。
  async function diagnose() {
    try {
      const response = await fetch(`${room}.json?shallow=true`, { cache: 'no-store' });
      setState([401, 403, 404].includes(response.status) ? 'denied' : 'offline');
    } catch {
      setState('offline');
    }
    later();
  }

  function receive(event, replace) {
    const { path, data } = JSON.parse(event.data);
    const from = room;
    chain = chain.then(async () => {
      const one = path.slice(1);
      const changes = one ? { [one]: data } : data || {};
      const opened = {};
      for (const [id, text] of Object.entries(changes)) {
        if (text === null) { opened[id] = null; continue; }
        try { opened[id] = await FamilyVault.openRecord(key, id, text); } catch { /* 不是這把鑰匙寫的，略過 */ }
      }
      if (!key || from !== room) return;
      base = replace && !one ? opened : { ...base, ...opened };
      for (const id of Object.keys(base)) if (base[id] === null) delete base[id];
      save(cacheKey, base);
      ready = true;
      if (replace && !one) fresh = true;
      hooks.change();
      flush();
    });
  }

  function connect() {
    if (!key || (source && source.readyState !== EventSource.CLOSED)) return;
    fresh = false;
    const own = source = new EventSource(`${room}.json`);
    beat = Date.now();
    const heard = run => event => { beat = Date.now(); if (own === source) run?.(event); };
    source.addEventListener('open', heard(() => { fresh = false; setState('online'); }));
    source.addEventListener('put', heard(event => receive(event, true)));
    source.addEventListener('patch', heard(event => receive(event, false)));
    source.addEventListener('keep-alive', heard());
    source.addEventListener('cancel', () => { own.close(); if (own === source) { setState('denied'); later(); } });
    source.addEventListener('error', () => {
      if (own !== source) return;
      fresh = false;
      if (source?.readyState === EventSource.CLOSED) diagnose();
      else setState('offline');
    });
  }

  async function flush() {
    if (sending || !key || !fresh || !pending()) return;
    // 離線時改的，如果家人後來又改過同一筆，就以後來的為準，並且說一聲。
    const lost = Object.entries(queue).filter(([id, value]) => stamp(base[id]) > stamp(value));
    if (lost.length) {
      for (const [id] of lost) delete queue[id];
      save(queueKey, queue);
      hooks.change();
      hooks.lost(lost);
      if (!pending()) return;
    }
    sending = true;
    const batch = { ...queue };
    const before = { ...base };
    try {
      const body = {};
      for (const [id, value] of Object.entries(batch)) body[id] = await FamilyVault.sealRecord(key, id, value);
      const response = await fetch(`${room}.json?print=silent`, { method: 'PATCH', body: JSON.stringify(body) });
      if (!response.ok) throw response;
      for (const [id, value] of Object.entries(batch)) {
        if (!key) break;
        // 送出期間若已收到更新的內容，以資料庫的為準。
        if (base[id] === before[id]) base[id] = value;
        if (queue[id] === value) delete queue[id];
      }
      if (key) {
        save(cacheKey, base); save(queueKey, queue); setState('online');
        // 送出的同時家人也改了同一筆：剛才被自己的修改蓋著沒畫出來，現在補畫。
        if (Object.entries(batch).some(([id, value]) => JSON.stringify(base[id]) !== JSON.stringify(value))) hooks.change();
      }
    } catch (error) {
      if (key) { setState([400, 401, 403, 404].includes(error?.status) ? 'denied' : 'offline'); later(); }
    }
    sending = false;
    if (state === 'online' && pending()) flush();
  }

  function put(values) {
    // 比看到的那一版大就好，兩支手機的時鐘差幾分鐘也不會把新的當成舊的。
    const seen = records();
    const stamped = Object.fromEntries(Object.entries(values).map(([id, value]) => [id, { ...value, z: Math.max(Date.now(), stamp(seen[id]) + 1) }]));
    Object.assign(queue, stamped);
    save(queueKey, queue);
    hooks.change();
    flush();
    return stamped;
  }

  async function open(code, nextHooks) {
    if (!url || hooks) return;
    hooks = nextHooks;
    base = load(cacheKey);
    queue = load(queueKey);
    ready = Object.keys(base).length > 0;
    setState('connecting');
    hooks.change();
    const own = hooks;
    const derived = await FamilyVault.deriveRoom(code);
    if (hooks !== own) return;
    key = derived.key;
    room = `${url.replace(/\/+$/, '')}/rooms/${derived.id}`;
    connect();
  }

  function close() {
    source?.close();
    clearTimeout(retry);
    source = null; key = null; hooks = null; base = {}; queue = {}; ready = false; fresh = false; state = 'off';
    for (const name of [cacheKey, queueKey]) localStorage.removeItem(name);
  }

  // 手機睡著再醒來，舊連線可能已經斷了卻沒有通知。資料庫每 30 秒會報一次平安，太久沒收到就重連。
  function wake() {
    if (!key || document.hidden) return;
    if (source && Date.now() - beat > 45000) { source.close(); source = null; }
    connect();
    flush();
  }
  addEventListener('online', wake);
  addEventListener('offline', () => { if (key) setState('offline'); });
  document.addEventListener('visibilitychange', wake);
  setInterval(wake, 30000);

  return {
    open, close, put, records, pending,
    available: Boolean(url),
    get on() { return Boolean(hooks); },
    get state() { return state; },
    get ready() { return ready; }
  };
})();
