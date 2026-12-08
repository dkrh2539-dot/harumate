'use strict';

/* =========================================================
 * 하루메이트 — 할 일 알림 / 가계부 / 영어 하루 10문장
 * 데이터는 이 기기의 브라우저(localStorage)에만 저장됩니다.
 * ========================================================= */

const STORE_KEY = 'harumate.v1';
const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
const SNOOZE_MIN = 10;
const CHECK_EVERY_MS = 15 * 1000;

const CATS = {
  out: ['식비', '카페', '교통', '쇼핑', '공부', '생활', '선물', '고정비', '기타'],
  in: ['용돈', '알바', '장학금', '기타'],
};

/* ---------- 저장소 ---------- */

function defaultState() {
  return {
    tasks: [],          // {id, title, time:'HH:MM', days:[0..6], repeat:분}
    daily: {},          // {'YYYY-MM-DD': {done:{id:true}, next:{id:timestamp|null}}}
    money: [],          // {id, type:'in'|'out', amount, cat, memo, date}
    eng: {},            // {'YYYY-MM-DD': [true,false,...]}
    fixed: [],          // {id, name, amount, day:1~31, kind}
    fixedPaid: {},      // {'YYYY-MM': {고정비id: 가계부 기록 id}}
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? { ...defaultState(), ...JSON.parse(raw) } : defaultState();
  } catch {
    return defaultState();
  }
}

let state = load();

function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}

/* ---------- 날짜 도우미 ---------- */

const pad = (n) => String(n).padStart(2, '0');
const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const won = (n) => n.toLocaleString('ko-KR') + '원';

function atTime(hhmm, base = new Date()) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

function today() {
  const key = dateKey();
  if (!state.daily[key]) {
    state.daily[key] = { done: {}, next: {} };
    // 오래된 하루 기록은 7일치만 남깁니다.
    const keys = Object.keys(state.daily).sort();
    while (keys.length > 7) delete state.daily[keys.shift()];
    save();
  }
  return state.daily[key];
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* =========================================================
 * 1. 할 일 + 알림
 * ========================================================= */

const $ = (sel) => document.querySelector(sel);

function tasksForToday() {
  const dow = new Date().getDay();
  return state.tasks
    .filter((t) => t.days.includes(dow))
    .sort((a, b) => a.time.localeCompare(b.time));
}

function isDone(id) {
  return !!today().done[id];
}

/** 다음 알림 시각. null 이면 오늘은 더 알리지 않음. */
function nextAlarmAt(task) {
  const t = today();
  if (t.done[task.id]) return null;
  if (task.id in t.next) return t.next[task.id];
  return atTime(task.time);
}

/** 시간이 지났는데 아직 안 한 할 일 */
function overdueTasks() {
  const now = Date.now();
  return tasksForToday().filter((t) => !isDone(t.id) && atTime(t.time) <= now);
}

function setDone(id, done) {
  const t = today();
  if (done) t.done[id] = true;
  else delete t.done[id];
  save();
  renderTodo();
}

function renderTodo() {
  const list = tasksForToday();
  const others = state.tasks.filter((t) => !list.includes(t));
  const doneCount = list.filter((t) => isDone(t.id)).length;

  const left = list.length - doneCount;
  $('#todo-progress').textContent = list.length === 0 ? '' : left === 0 ? '다 했어요!' : `${left}개 남았어요`;
  $('#todo-empty').hidden = state.tasks.length > 0;

  const row = (t, off) => {
    const done = isDone(t.id);
    const next = nextAlarmAt(t);
    let info = t.days.length === 7 ? '매일' : t.days.map((d) => DAY_NAMES[d]).join('');
    info += t.repeat ? ` · ${t.repeat}분마다 다시` : '';
    if (!off && !done && next && next > Date.now() && next !== atTime(t.time)) {
      const n = new Date(next);
      info += ` · 다음 알림 ${pad(n.getHours())}:${pad(n.getMinutes())}`;
    }
    const tag = done ? '<span class="tag green">완료</span>'
      : !off && atTime(t.time) <= Date.now() ? '<span class="tag">지남</span>' : '';
    return `
      <li class="${done ? 'done' : ''} ${off ? 'off' : ''}" data-id="${t.id}">
        ${off ? '<span class="check"></span>' :
          `<button class="check ${done ? 'on' : ''}" data-act="toggle" aria-label="완료">${done ? '✓' : ''}</button>`}
        <span class="time">${t.time}</span>
        <div class="grow">
          <div class="title">${esc(t.title)}${tag}</div>
          <div class="sub-info">${off ? '오늘은 쉬는 날 · ' : ''}${info}</div>
        </div>
        <div class="side">
          <button class="icon-btn" data-act="edit" aria-label="수정">✎</button>
          <button class="icon-btn" data-act="del" aria-label="삭제">🗑</button>
        </div>
      </li>`;
  };
  $('#todo-list').innerHTML = list.map((t) => row(t, false)).join('') + others.map((t) => row(t, true)).join('');

  // 놓친 할 일
  const missed = overdueTasks();
  $('#missed-box').hidden = missed.length === 0;
  $('#missed-list').innerHTML = missed
    .map((t) => `<li><span><b>${t.time}</b>&nbsp; ${esc(t.title)}</span>
      <button class="btn small" data-missed="${t.id}">완료</button></li>`)
    .join('');
}

function buildDayPicker(selected) {
  $('#day-picker').innerHTML = [1, 2, 3, 4, 5, 6, 0]
    .map((d) => `<label><input type="checkbox" name="days" value="${d}" ${selected.includes(d) ? 'checked' : ''}><span>${DAY_NAMES[d]}</span></label>`)
    .join('');
}

function resetTodoForm() {
  const f = $('#todo-form');
  f.reset();
  f.id.value = '';
  buildDayPicker([0, 1, 2, 3, 4, 5, 6]);
  $('#todo-form-wrap').open = false;
}

function openEdit(task) {
  const f = $('#todo-form');
  f.id.value = task.id;
  f.title.value = task.title;
  f.time.value = task.time;
  f.repeat.value = String(task.repeat);
  buildDayPicker(task.days);
  $('#todo-form-wrap').open = true;
  f.title.focus();
}

$('#todo-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const days = [...f.querySelectorAll('input[name=days]:checked')].map((i) => Number(i.value));
  if (days.length === 0) {
    alert('요일을 하나 이상 골라 주세요.');
    return;
  }
  const data = { title: f.title.value.trim(), time: f.time.value, days, repeat: Number(f.repeat.value) };
  if (f.id.value) {
    const t = state.tasks.find((x) => x.id === f.id.value);
    Object.assign(t, data);
    delete today().next[t.id]; // 시각이 바뀌었으면 알림 일정도 다시 계산
  } else {
    state.tasks.push({ id: uid(), ...data });
  }
  save();
  resetTodoForm();
  renderTodo();
  checkAlarms();
});

$('#todo-cancel').addEventListener('click', resetTodoForm);

$('#todo-list').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const id = btn.closest('li').dataset.id;
  const task = state.tasks.find((t) => t.id === id);
  if (btn.dataset.act === 'toggle') setDone(id, !isDone(id));
  if (btn.dataset.act === 'edit') openEdit(task);
  if (btn.dataset.act === 'del' && confirm(`'${task.title}'을(를) 삭제할까요?`)) {
    state.tasks = state.tasks.filter((t) => t.id !== id);
    save();
    renderTodo();
  }
});

$('#missed-list').addEventListener('click', (e) => {
  const id = e.target.dataset.missed;
  if (id) setDone(id, true);
});

/* ---------- 알림 ---------- */

let alarmQueue = [];
let showingId = null;

function checkAlarms() {
  const now = Date.now();
  const t = today();
  for (const task of tasksForToday()) {
    const at = nextAlarmAt(task);
    if (at === null || at > now) continue;
    if (showingId === task.id || alarmQueue.includes(task.id)) continue;
    // 이번 알림을 처리했으니 다음 알림 시각을 정해 둡니다.
    t.next[task.id] = task.repeat ? now + task.repeat * 60000 : null;
    save();
    alarmQueue.push(task.id);
    systemNotify(task);
  }
  showNextAlarm();
  renderTodo();
}

function showNextAlarm() {
  if (showingId || alarmQueue.length === 0) return;
  showingId = alarmQueue.shift();
  const task = state.tasks.find((x) => x.id === showingId);
  if (!task) { showingId = null; return showNextAlarm(); }
  $('#alarm-time').textContent = task.time;
  $('#alarm-title').textContent = task.title;
  $('#alarm-sub').textContent = task.repeat
    ? `완료하기 전까지 ${task.repeat}분마다 다시 알려 드려요`
    : '오늘 할 일이에요';
  $('#alarm').hidden = false;
  beep();
}

function closeAlarm() {
  $('#alarm').hidden = true;
  showingId = null;
  showNextAlarm();
}

$('#alarm-done').addEventListener('click', () => {
  setDone(showingId, true);
  closeAlarm();
});

$('#alarm-snooze').addEventListener('click', () => {
  today().next[showingId] = Date.now() + SNOOZE_MIN * 60000;
  save();
  closeAlarm();
  renderTodo();
});

let audioCtx;
function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach((delay) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime + delay);
      g.gain.exponentialRampToValueAtTime(0.3, audioCtx.currentTime + delay + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + delay + 0.25);
      o.connect(g).connect(audioCtx.destination);
      o.start(audioCtx.currentTime + delay);
      o.stop(audioCtx.currentTime + delay + 0.3);
    });
  } catch { /* 소리를 낼 수 없는 환경이면 화면 알림만 */ }
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}

let swReg = null;
function systemNotify(task) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const body = task.repeat ? `완료할 때까지 ${task.repeat}분마다 알려 드려요` : '할 시간이에요';
  if (swReg) swReg.showNotification(`⏰ ${task.title}`, { body, tag: task.id, renotify: true });
  else new Notification(`⏰ ${task.title}`, { body, tag: task.id });
}

function updateNotifyBanner() {
  const supported = 'Notification' in window;
  $('#notify-banner').hidden = !supported || Notification.permission !== 'default';
}

$('#btn-notify').addEventListener('click', async () => {
  // 브라우저가 소리를 낼 수 있도록 사용자 동작 안에서 오디오도 깨워 둡니다.
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  await Notification.requestPermission();
  updateNotifyBanner();
});

// 첫 터치 때 오디오를 깨워 두어야 이후 알림음이 납니다 (iOS).
document.addEventListener('touchend', () => {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
}, { once: true });

/* =========================================================
 * 2. 가계부
 * ========================================================= */

let viewMonth = dateKey().slice(0, 7); // 'YYYY-MM'

function shiftMonth(delta) {
  const [y, m] = viewMonth.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  viewMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  renderMoney();
}

function fillCats() {
  const type = $('#money-form').type.value;
  $('#cat-select').innerHTML = CATS[type].map((c) => `<option>${c}</option>`).join('');
}

function renderMoney() {
  const [y, m] = viewMonth.split('-');
  $('#month-label').textContent = `${y}년 ${Number(m)}월`;

  const items = state.money
    .filter((x) => x.date.startsWith(viewMonth))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  const sumIn = items.filter((x) => x.type === 'in').reduce((s, x) => s + x.amount, 0);
  const sumOut = items.filter((x) => x.type === 'out').reduce((s, x) => s + x.amount, 0);
  const bal = sumIn - sumOut;
  $('#sum-in').textContent = `+${won(sumIn)}`;
  $('#sum-out').textContent = `-${won(sumOut)}`;
  $('#sum-bal').textContent = (bal < 0 ? '-' : '') + won(Math.abs(bal));
  $('#sum-bal').className = `big ${bal < 0 ? 'out' : ''}`;

  // 이번 달이면: 아직 안 나간 고정비를 빼고 진짜 쓸 수 있는 돈
  const fixedLeft = fixedSummary(viewMonth).left;
  const isThisMonth = viewMonth === dateKey().slice(0, 7);
  $('#fixed-hint').hidden = !isThisMonth || fixedLeft === 0;
  $('#hint-fixed').textContent = won(fixedLeft);
  $('#hint-real').textContent = (bal - fixedLeft < 0 ? '-' : '') + won(Math.abs(bal - fixedLeft));

  renderFixed();

  const byCat = {};
  items.filter((x) => x.type === 'out').forEach((x) => { byCat[x.cat] = (byCat[x.cat] || 0) + x.amount; });
  $('#cat-list').innerHTML = Object.entries(byCat)
    .sort((a, b) => b[1] - a[1])
    .map(([cat, v]) => `<li><div class="row between"><span>${esc(cat)}</span><span>${won(v)}</span></div>
      <div class="bar"><i style="width:${Math.round((v / sumOut) * 100)}%"></i></div></li>`)
    .join('');
  $('#cat-card').hidden = Object.keys(byCat).length === 0;
  $('#cat-total').textContent = `합계 ${won(sumOut)}`;

  // 이번 달 내역: 카테고리별로 묶기 (지출 큰 순 → 수입)
  $('#money-empty').hidden = items.length > 0;
  const groups = {};
  for (const x of items) {
    const key = `${x.type}|${x.cat}`;
    (groups[key] = groups[key] || { type: x.type, cat: x.cat, total: 0, list: [] });
    groups[key].total += x.amount;
    groups[key].list.push(x);
  }
  $('#money-groups').innerHTML = Object.values(groups)
    .sort((a, b) => (a.type === b.type ? b.total - a.total : a.type === 'out' ? -1 : 1))
    .map((g) => `<div class="group">
      <div class="group-head">
        <span class="title">${esc(g.cat)}<span class="tag ${g.type === 'in' ? 'green' : ''}">${g.type === 'in' ? '수입' : `${g.list.length}건`}</span></span>
        <span class="amount ${g.type}">${g.type === 'in' ? '+' : '-'}${won(g.total)}</span>
      </div>
      <ul class="list">${g.list.map(moneyRow).join('')}</ul>
    </div>`)
    .join('');

  renderCoffee();
  renderGift();
}

function moneyRow(x) {
  return `<li data-id="${x.id}">
    <div class="grow">
      <div class="item-memo">${x.memo ? esc(x.memo) : '<span class="muted-inline">메모 없음</span>'}</div>
      <div class="sub-info">${x.date.slice(5).replace('-', '/')} (${DAY_NAMES[new Date(`${x.date}T00:00`).getDay()]})</div>
    </div>
    <span class="amount ${x.type}">${x.type === 'in' ? '+' : '-'}${won(x.amount)}</span>
    <div class="side">
      <button class="icon-btn" data-edit="${x.id}" aria-label="수정">✎</button>
      <button class="icon-btn" data-del="${x.id}" aria-label="삭제">🗑</button>
    </div>
  </li>`;
}

/* ---------- 기록 수정 ---------- */

function startMoneyEdit(id) {
  const x = state.money.find((m) => m.id === id);
  if (!x) return;
  const f = $('#money-form');
  // 다른 하위 탭에 있었다면 내역 탭으로
  document.querySelector('.seg-tabs [data-sub=log]').click();
  f.id.value = x.id;
  f.querySelector(`input[name=type][value=${x.type}]`).checked = true;
  fillCats();
  if (![...f.cat.options].some((o) => o.value === x.cat)) f.cat.add(new Option(x.cat, x.cat));
  f.cat.value = x.cat;
  f.amount.value = x.amount;
  f.memo.value = x.memo || '';
  f.date.value = x.date;
  $('#money-form-title').textContent = '기록 수정하기';
  $('#money-edit-tag').hidden = false;
  $('#money-submit').textContent = '수정 완료';
  $('#money-cancel').hidden = false;
  f.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function endMoneyEdit() {
  const f = $('#money-form');
  f.id.value = '';
  f.amount.value = '';
  f.memo.value = '';
  f.date.value = dateKey();
  $('#money-form-title').textContent = '기록하기';
  $('#money-edit-tag').hidden = true;
  $('#money-submit').textContent = '추가';
  $('#money-cancel').hidden = true;
}

$('#money-cancel').addEventListener('click', endMoneyEdit);

$('#money-form').addEventListener('change', (e) => {
  if (e.target.name === 'type') fillCats();
});

$('#money-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const amount = Math.round(Number(f.amount.value));
  if (!(amount > 0)) return;
  const data = { type: f.type.value, amount, cat: f.cat.value, memo: f.memo.value.trim(), date: f.date.value };
  const editing = f.id.value && state.money.find((x) => x.id === f.id.value);
  if (editing) Object.assign(editing, data); // id는 그대로라서 고정비 연결도 유지됩니다
  else state.money.push({ id: uid(), ...data });
  save();
  viewMonth = f.date.value.slice(0, 7);
  endMoneyEdit();
  renderMoney();
});

function onMoneyListClick(e) {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.edit) return startMoneyEdit(btn.dataset.edit);
  const id = btn.dataset.del;
  if (!id || !confirm('이 기록을 삭제할까요?')) return;
  if ($('#money-form').id.value === id) endMoneyEdit();
  state.money = state.money.filter((x) => x.id !== id);
  // 고정비 "냈어요"로 생긴 기록이면 그 표시도 함께 풀어 줍니다.
  for (const paid of Object.values(state.fixedPaid)) {
    for (const [fid, mid] of Object.entries(paid)) if (mid === id) delete paid[fid];
  }
  save();
  renderMoney();
}

$('#money-groups').addEventListener('click', onMoneyListClick);
$('#coffee-list').addEventListener('click', onMoneyListClick);
$('#gift-list').addEventListener('click', onMoneyListClick);

/* ---------- 선물 (가계부의 '선물' 지출을 모아 봅니다) ---------- */

const GIFT_CAT = '선물';
const OCCASION_ICONS = { 생일: '🎂', 기념일: '💝', 명절: '🧧', 감사: '🙏', 축하: '🎉', 그냥: '🎁' };
const isGift = (x) => x.type === 'out' && x.cat === GIFT_CAT;
// 선물 탭에서 적은 기록은 x.to(받는 사람)가 있고, 가계부에서 직접 적은 건 메모를 대신 씁니다.
const giftPerson = (x) => x.to || x.memo || '이름 없음';

function renderGift() {
  const all = state.money.filter(isGift);
  const month = all.filter((x) => x.date.startsWith(viewMonth))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const year = viewMonth.slice(0, 4);
  const yearTotal = all.filter((x) => x.date.startsWith(year)).reduce((s, x) => s + x.amount, 0);
  const total = month.reduce((s, x) => s + x.amount, 0);

  const people = {};
  for (const x of all) {
    const p = giftPerson(x);
    people[p] = people[p] || { total: 0, count: 0, last: '' };
    people[p].total += x.amount;
    people[p].count += 1;
    if (x.date > people[p].last) people[p].last = x.date;
  }

  $('#gift-total').textContent = won(total);
  $('#gift-count').textContent = month.length ? `${month.length}번` : '';
  $('#gift-year').textContent = won(yearTotal);
  $('#gift-people').textContent = `${Object.keys(people).length}명`;
  $('#gift-people-list').innerHTML = Object.keys(people).map((p) => `<option value="${esc(p)}">`).join('');

  $('#gift-empty').hidden = all.length > 0;
  $('#gift-people-sum').innerHTML = Object.entries(people)
    .sort((a, b) => b[1].total - a[1].total)
    .map(([p, v]) => `<li>
      <div class="grow">
        <div class="title">${esc(p)}</div>
        <div class="sub-info">${v.count}번 · 마지막 ${v.last.slice(2).replace(/-/g, '.')}</div>
      </div>
      <span class="amount">${won(v.total)}</span>
    </li>`)
    .join('');

  $('#gift-month-empty').hidden = month.length > 0;
  $('#gift-list').innerHTML = month.map(moneyRow).join('');
}

$('#gift-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const amount = Math.round(Number(f.amount.value));
  if (!(amount > 0)) return;
  const to = f.to.value.trim();
  const occasion = f.occasion.value;
  const item = f.item.value.trim();
  state.money.push({
    id: uid(), type: 'out', amount, cat: GIFT_CAT, date: f.date.value,
    to, occasion, item,
    memo: `${OCCASION_ICONS[occasion] || '🎁'} ${to} · ${occasion}${item ? ` · ${item}` : ''}`,
  });
  save();
  viewMonth = f.date.value.slice(0, 7);
  f.reset();
  f.date.value = dateKey();
  renderMoney();
});

/* ---------- 커피 (가계부의 '카페' 지출을 모아 봅니다) ---------- */

const COFFEE_CAT = '카페';
const isCoffee = (x) => x.type === 'out' && x.cat === COFFEE_CAT;

function prevMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function renderCoffee() {
  const mine = state.money.filter(isCoffee);
  const month = mine.filter((x) => x.date.startsWith(viewMonth))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const total = month.reduce((s, x) => s + x.amount, 0);
  const lastTotal = mine.filter((x) => x.date.startsWith(prevMonth(viewMonth))).reduce((s, x) => s + x.amount, 0);
  const todayCups = mine.filter((x) => x.date === dateKey()).length;

  $('#coffee-total').textContent = won(total);
  $('#coffee-cups').textContent = `${month.length}잔`;
  $('#coffee-avg').textContent = month.length ? won(Math.round(total / month.length)) : '-';
  $('#coffee-today').textContent = viewMonth === dateKey().slice(0, 7) ? `오늘 ${todayCups}잔` : '';

  const diff = total - lastTotal;
  $('#coffee-compare').textContent = lastTotal === 0
    ? '지난달 커피 기록이 없어요'
    : diff > 0 ? `지난달보다 ${won(diff)} 더 썼어요`
    : diff < 0 ? `지난달보다 ${won(-diff)} 아꼈어요 👏` : '지난달과 똑같아요';

  // 자주 마신 메뉴 4개를 한 번에 기록 버튼으로
  const freq = {};
  for (const x of mine) {
    if (!x.memo) continue;
    const k = `${x.memo}|${x.amount}`;
    freq[k] = (freq[k] || 0) + 1;
  }
  const top = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 4);
  $('#coffee-quick').innerHTML = top.length
    ? top.map(([k]) => {
      const [memo, amount] = k.split('|');
      return `<button class="chip-btn" data-memo="${esc(memo)}" data-amount="${amount}">☕ ${esc(memo)}<small>${won(Number(amount))}</small></button>`;
    }).join('')
    : '<p class="muted">한 번 기록하면 자주 마시는 메뉴가 여기 버튼으로 생겨요</p>';

  $('#coffee-empty').hidden = month.length > 0;
  $('#coffee-list').innerHTML = month.map(moneyRow).join('');
}

function addCoffee(memo, amount) {
  state.money.push({ id: uid(), type: 'out', amount, cat: COFFEE_CAT, memo, date: dateKey() });
  save();
  viewMonth = dateKey().slice(0, 7);
  renderMoney();
}

$('#coffee-quick').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-memo]');
  if (b) addCoffee(b.dataset.memo, Number(b.dataset.amount));
});

$('#coffee-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const amount = Math.round(Number(f.amount.value));
  if (!(amount > 0)) return;
  addCoffee(f.menu.value.trim(), amount);
  f.reset();
});

$('#month-prev').addEventListener('click', () => shiftMonth(-1));
$('#month-next').addEventListener('click', () => shiftMonth(1));

// 내역 / 고정비 전환
document.querySelectorAll('.seg-tabs button').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.seg-tabs button').forEach((x) => x.classList.toggle('on', x === b));
    $('#sub-log').hidden = b.dataset.sub !== 'log';
    $('#sub-fixed').hidden = b.dataset.sub !== 'fixed';
    $('#sub-coffee').hidden = b.dataset.sub !== 'coffee';
    $('#sub-gift').hidden = b.dataset.sub !== 'gift';
  });
});

/* ---------- 고정비 ---------- */

// 고정비 카테고리 (이 순서대로 묶어서 보여 줍니다)
const FIXED_KINDS = ['주거', '차량', '보험', '회비', '저축', '기타'];
// 예전 버전에서 쓰던 종류(통신·구독·교통)도 아이콘을 남겨 둬서 기존 기록이 그대로 보이게 합니다.
const FIXED_ICONS = {
  주거: '🏠', 차량: '🚗', 보험: '🛡', 회비: '🧾', 저축: '🐷', 기타: '📌',
  통신: '📱', 구독: '🎬', 교통: '🚌',
};

function fillFixedKinds(extra) {
  const kinds = extra && !FIXED_KINDS.includes(extra) ? [...FIXED_KINDS, extra] : FIXED_KINDS;
  $('#fixed-kind').innerHTML = kinds.map((k) => `<option value="${k}">${FIXED_ICONS[k] || '📌'} ${k}</option>`).join('');
}

function daysInMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** 결제일이 31일인데 그 달이 30일까지면 마지막 날로 */
function payDate(item, ym) {
  return `${ym}-${pad(Math.min(item.day, daysInMonth(ym)))}`;
}

function paidMap(ym) {
  return state.fixedPaid[ym] || {};
}

function fixedSummary(ym) {
  const paid = paidMap(ym);
  const total = state.fixed.reduce((s, x) => s + x.amount, 0);
  const done = state.fixed.filter((x) => paid[x.id]).reduce((s, x) => s + x.amount, 0);
  return { total, done, left: total - done };
}

function setFixedPaid(item, ym, on) {
  const paid = (state.fixedPaid[ym] = state.fixedPaid[ym] || {});
  if (on && !paid[item.id]) {
    // 냈다고 표시하면 가계부 내역에도 지출로 자동 기록
    const mid = uid();
    state.money.push({ id: mid, type: 'out', amount: item.amount, cat: '고정비', memo: item.name, date: payDate(item, ym) });
    paid[item.id] = mid;
  } else if (!on && paid[item.id]) {
    state.money = state.money.filter((x) => x.id !== paid[item.id]);
    delete paid[item.id];
  }
  save();
  renderMoney();
}

function renderFixed() {
  const ym = viewMonth;
  const paid = paidMap(ym);
  const { total, done, left } = fixedSummary(ym);
  const todayStr = dateKey();

  $('#fixed-total').textContent = won(total);
  $('#fixed-count').textContent = state.fixed.length ? `${state.fixed.length}개` : '';
  $('#fixed-bar').style.width = total ? `${Math.round((done / total) * 100)}%` : '0%';
  $('#fixed-paid').textContent = `낸 돈 ${won(done)}`;
  $('#fixed-left').textContent = `${won(left)} 남음`;
  $('#fixed-empty').hidden = state.fixed.length > 0;

  // 카테고리별로 묶기: 정해 둔 순서 → 예전 종류는 뒤에
  const groups = {};
  for (const x of state.fixed) (groups[x.kind] = groups[x.kind] || []).push(x);
  const order = (k) => (FIXED_KINDS.includes(k) ? FIXED_KINDS.indexOf(k) : 100);
  $('#fixed-list').innerHTML = Object.keys(groups)
    .sort((a, b) => order(a) - order(b) || a.localeCompare(b))
    .map((kind) => {
      const list = groups[kind].sort((a, b) => a.day - b.day);
      const sum = list.reduce((s, x) => s + x.amount, 0);
      const paidCount = list.filter((x) => paid[x.id]).length;
      return `<div class="group">
        <div class="group-head">
          <span class="title">${FIXED_ICONS[kind] || '📌'} ${esc(kind)}<span class="tag ${paidCount === list.length ? 'green' : ''}">${paidCount}/${list.length}</span></span>
          <span class="amount">${won(sum)}</span>
        </div>
        <ul class="list">${list.map(fixedRow).join('')}</ul>
      </div>`;
    })
    .join('');

  function fixedRow(x) {
      const isPaid = !!paid[x.id];
      const due = payDate(x, ym);
      let tag = '';
      if (isPaid) tag = '<span class="tag green">냈어요</span>';
      else if (due < todayStr) tag = '<span class="tag">지났어요</span>';
      else if (ym === todayStr.slice(0, 7)) {
        const dday = Math.round((new Date(due) - new Date(todayStr)) / 86400000);
        tag = `<span class="tag yellow">${dday === 0 ? '오늘' : `D-${dday}`}</span>`;
      }
      return `<li class="${isPaid ? 'done' : ''}" data-id="${x.id}">
        <button class="check ${isPaid ? 'on' : ''}" data-act="paid" aria-label="냈어요">${isPaid ? '✓' : ''}</button>
        <div class="grow">
          <div class="title">${esc(x.name)}${tag}</div>
          <div class="sub-info">매달 ${x.day}일</div>
        </div>
        <div class="side">
          <span class="amount">${won(x.amount)}</span>
          <div>
            <button class="icon-btn" data-act="edit" aria-label="수정">✎</button>
            <button class="icon-btn" data-act="del" aria-label="삭제">🗑</button>
          </div>
        </div>
      </li>`;
  }
}

function resetFixedForm() {
  const f = $('#fixed-form');
  f.reset();
  f.id.value = '';
  fillFixedKinds();
  f.day.value = String(new Date().getDate());
  $('#fixed-form-wrap').open = false;
}

$('#fixed-day').innerHTML = Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${i + 1}일</option>`).join('');

$('#fixed-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const amount = Math.round(Number(f.amount.value));
  if (!(amount > 0)) return;
  const data = { name: f.name.value.trim(), amount, day: Number(f.day.value), kind: f.kind.value };
  if (f.id.value) Object.assign(state.fixed.find((x) => x.id === f.id.value), data);
  else state.fixed.push({ id: uid(), ...data });
  save();
  resetFixedForm();
  renderMoney();
});

$('#fixed-cancel').addEventListener('click', resetFixedForm);

$('#fixed-list').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const item = state.fixed.find((x) => x.id === btn.closest('li').dataset.id);
  if (btn.dataset.act === 'paid') setFixedPaid(item, viewMonth, !paidMap(viewMonth)[item.id]);
  if (btn.dataset.act === 'edit') {
    const f = $('#fixed-form');
    f.id.value = item.id;
    f.name.value = item.name;
    f.amount.value = item.amount;
    f.day.value = String(item.day);
    fillFixedKinds(item.kind); // 예전 종류(통신 등)도 그대로 고를 수 있게
    f.kind.value = item.kind;
    $('#fixed-form-wrap').open = true;
    f.name.focus();
  }
  if (btn.dataset.act === 'del' && confirm(`'${item.name}' 고정비를 삭제할까요?\n이미 가계부에 기록된 지출은 그대로 남아요.`)) {
    state.fixed = state.fixed.filter((x) => x.id !== item.id);
    for (const paid of Object.values(state.fixedPaid)) delete paid[item.id];
    save();
    renderMoney();
  }
});

/* =========================================================
 * 3. 영어 하루 10문장
 * ========================================================= */

const PER_DAY = 10;

function todaysSentences() {
  // 날짜가 바뀌면 다음 10문장으로 넘어갑니다. 끝까지 가면 처음부터 다시.
  const dayNum = Math.floor(atTime('12:00') / 86400000);
  const sets = Math.floor(SENTENCES.length / PER_DAY);
  const start = (dayNum % sets) * PER_DAY;
  return SENTENCES.slice(start, start + PER_DAY);
}

/** 오늘 뜻을 확인한 문장 표시. 예전(5문장) 기록이 있으면 길이를 10으로 늘려 씁니다. */
function learnedToday() {
  const saved = state.eng[dateKey()] || [];
  return Array.from({ length: PER_DAY }, (_, i) => !!saved[i]);
}

function renderEng() {
  const learned = learnedToday();
  const list = todaysSentences();
  $('#eng-progress').textContent = `${learned.filter(Boolean).length} / ${PER_DAY}`;
  $('#eng-list').innerHTML = list
    .map(([en, ko], i) => `<li data-i="${i}">
      <div class="grow">
        <div class="en" data-act="reveal">${esc(en)}</div>
        <div class="ko ${learned[i] ? '' : 'hidden'}">${esc(ko)}</div>
      </div>
      <button class="icon-btn" data-act="speak" aria-label="발음 듣기">🔊</button>
    </li>`)
    .join('');
}

$('#eng-list').addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const i = Number(el.closest('li').dataset.i);
  const [en] = todaysSentences()[i];
  if (el.dataset.act === 'speak' && 'speechSynthesis' in window) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(en);
    u.lang = 'en-US';
    u.rate = 0.9;
    speechSynthesis.speak(u);
  }
  if (el.dataset.act === 'reveal') {
    const key = dateKey();
    const learned = learnedToday();
    learned[i] = !learned[i];
    state.eng = { [key]: learned }; // 오늘 것만 보관
    save();
    renderEng();
  }
});

/* =========================================================
 * 탭 / 시작
 * ========================================================= */

document.querySelectorAll('.tabbar button').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.tabbar button').forEach((x) => x.classList.toggle('active', x === b));
    document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s.id === `tab-${b.dataset.tab}`));
    $('#page-title').textContent = $(`#tab-${b.dataset.tab}`).dataset.title;
    window.scrollTo(0, 0);
  });
});

let lastDay = dateKey();
function refreshAll() {
  const d = new Date();
  $('#today-label').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${DAY_NAMES[d.getDay()]}요일`;
  if (dateKey() !== lastDay) { // 자정이 지나면 하루 상태 초기화
    lastDay = dateKey();
    renderEng();
  }
  checkAlarms();
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').then((r) => { swReg = r; }).catch(() => {});
}

$('#money-form').date.value = dateKey();
$('#gift-form').date.value = dateKey();
fillCats();
resetTodoForm();
resetFixedForm();
updateNotifyBanner();
renderTodo();
renderMoney();
renderEng();
refreshAll();

setInterval(refreshAll, CHECK_EVERY_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAll(); });

/* ---------- 기록 백업·복원 (사이트 주소가 바뀌어도 옮길 수 있게) ---------- */

(function backupRestore() {
  const text = document.getElementById('backup-text');
  const msg = document.getElementById('backup-msg');
  if (!text) return;
  const say = (t) => { msg.textContent = t; };

  document.getElementById('backup-copy').addEventListener('click', async () => {
    const has = (s) => (s.tasks || []).length + (s.money || []).length + (s.fixed || []).length > 0;
    if (!has(state)) {
      text.value = '';
      say('이 화면에는 저장된 기록이 없어요. 기록이 보이는 주소(또는 홈 화면 앱)에서 백업 코드 복사를 눌러 주세요.');
      return;
    }
    const code = JSON.stringify(state);
    text.value = code;
    try {
      await navigator.clipboard.writeText(code);
      say('복사했어요. 새 주소의 이 칸에 붙여넣고 복원을 누르세요.');
    } catch {
      text.focus();
      text.select();
      say('자동 복사가 안 돼요. 아래 칸의 글자를 길게 눌러 전체 선택 후 복사해 주세요.');
    }
  });

  document.getElementById('backup-restore').addEventListener('click', () => {
    let data;
    try {
      data = JSON.parse(text.value.trim());
    } catch {
      say('백업 코드가 올바르지 않아요. 전체를 빠짐없이 붙여넣었는지 확인해 주세요.');
      return;
    }
    const keys = Object.keys(defaultState());
    if (!data || typeof data !== 'object' || !keys.some((k) => k in data)) {
      say('하루메이트 백업 코드가 아니에요.');
      return;
    }
    if (!((data.tasks || []).length + (data.money || []).length + (data.fixed || []).length)) {
      say('이 백업 코드는 비어 있어요(할 일·가계부 0건). 기록이 보이는 화면에서 다시 복사해 주세요.');
      return;
    }
    const n = (data.tasks || []).length;
    const m = (data.money || []).length;
    if (!confirm(`할 일 ${n}개, 가계부 ${m}건으로 지금 기록을 바꿀까요?\n이 기기의 현재 기록은 덮어써져요.`)) return;
    const clean = defaultState();
    keys.forEach((k) => { if (k in data) clean[k] = data[k]; });
    localStorage.setItem(STORE_KEY, JSON.stringify(clean));
    location.reload();
  });
})();
