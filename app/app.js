'use strict';

/* =========================================================
 * 하루메이트 — 할 일 알림 / 가계부 / 영어 5문장
 * 데이터는 이 기기의 브라우저(localStorage)에만 저장됩니다.
 * ========================================================= */

const STORE_KEY = 'harumate.v1';
const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
const SNOOZE_MIN = 10;
const CHECK_EVERY_MS = 15 * 1000;

const CATS = {
  out: ['식비', '카페', '교통', '쇼핑', '공부', '생활', '기타'],
  in: ['용돈', '알바', '장학금', '기타'],
};

/* ---------- 저장소 ---------- */

function defaultState() {
  return {
    tasks: [],          // {id, title, time:'HH:MM', days:[0..6], repeat:분}
    daily: {},          // {'YYYY-MM-DD': {done:{id:true}, next:{id:timestamp|null}}}
    money: [],          // {id, type:'in'|'out', amount, cat, memo, date}
    eng: {},            // {'YYYY-MM-DD': [true,false,...]}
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

  $('#todo-progress').textContent = `${doneCount} / ${list.length}`;
  $('#todo-empty').hidden = state.tasks.length > 0;

  const row = (t, off) => {
    const done = isDone(t.id);
    const next = nextAlarmAt(t);
    let info = `${t.time} · ${t.days.length === 7 ? '매일' : t.days.map((d) => DAY_NAMES[d]).join('')}`;
    info += t.repeat ? ` · ${t.repeat}분마다 다시` : '';
    if (!off && !done && next && next > Date.now() && next !== atTime(t.time)) {
      const n = new Date(next);
      info += ` · 다음 알림 ${pad(n.getHours())}:${pad(n.getMinutes())}`;
    }
    return `
      <li class="${done ? 'done' : ''} ${off ? 'off' : ''}" data-id="${t.id}">
        ${off ? '<span class="check"></span>' :
          `<button class="check ${done ? 'on' : ''}" data-act="toggle" aria-label="완료">${done ? '✓' : ''}</button>`}
        <div class="grow">
          <div class="title">${esc(t.title)}</div>
          <div class="sub">${off ? '오늘은 쉬는 날 · ' : ''}${info}</div>
        </div>
        <button class="icon-btn" data-act="edit" aria-label="수정">✎</button>
        <button class="icon-btn" data-act="del" aria-label="삭제">🗑</button>
      </li>`;
  };
  $('#todo-list').innerHTML = list.map((t) => row(t, false)).join('') + others.map((t) => row(t, true)).join('');

  // 놓친 할 일
  const missed = overdueTasks();
  $('#missed-box').hidden = missed.length === 0;
  $('#missed-list').innerHTML = missed
    .map((t) => `<li><span><b>${t.time}</b> ${esc(t.title)}</span>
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
  $('#alarm-title').textContent = task.title;
  $('#alarm-sub').textContent = task.repeat
    ? `완료하기 전까지 ${task.repeat}분마다 다시 알려 드려요.`
    : `${task.time} 할 일`;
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
  $('#sum-in').textContent = won(sumIn);
  $('#sum-out').textContent = won(sumOut);
  $('#sum-bal').textContent = won(sumIn - sumOut);

  const byCat = {};
  items.filter((x) => x.type === 'out').forEach((x) => { byCat[x.cat] = (byCat[x.cat] || 0) + x.amount; });
  $('#cat-list').innerHTML = Object.entries(byCat)
    .sort((a, b) => b[1] - a[1])
    .map(([cat, v]) => `<li><div class="row between"><span>${esc(cat)}</span><span>${won(v)}</span></div>
      <div class="bar"><i style="width:${Math.round((v / sumOut) * 100)}%"></i></div></li>`)
    .join('');

  $('#money-empty').hidden = items.length > 0;
  $('#money-list').innerHTML = items
    .map((x) => `<li data-id="${x.id}">
      <div class="grow">
        <div class="title">${esc(x.cat)}${x.memo ? ` · ${esc(x.memo)}` : ''}</div>
        <div class="sub">${x.date.slice(5).replace('-', '/')}</div>
      </div>
      <strong class="${x.type}">${x.type === 'in' ? '+' : '-'}${won(x.amount)}</strong>
      <button class="icon-btn" data-del="${x.id}" aria-label="삭제">🗑</button>
    </li>`)
    .join('');
}

$('#money-form').addEventListener('change', (e) => {
  if (e.target.name === 'type') fillCats();
});

$('#money-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const amount = Math.round(Number(f.amount.value));
  if (!(amount > 0)) return;
  state.money.push({
    id: uid(), type: f.type.value, amount, cat: f.cat.value, memo: f.memo.value.trim(), date: f.date.value,
  });
  save();
  viewMonth = f.date.value.slice(0, 7);
  f.amount.value = '';
  f.memo.value = '';
  renderMoney();
});

$('#money-list').addEventListener('click', (e) => {
  const id = e.target.dataset.del;
  if (!id || !confirm('이 기록을 삭제할까요?')) return;
  state.money = state.money.filter((x) => x.id !== id);
  save();
  renderMoney();
});

$('#month-prev').addEventListener('click', () => shiftMonth(-1));
$('#month-next').addEventListener('click', () => shiftMonth(1));

/* =========================================================
 * 3. 영어 5문장
 * ========================================================= */

function todaysSentences() {
  // 날짜가 바뀌면 다음 5문장으로 넘어갑니다. 끝까지 가면 처음부터 다시.
  const dayNum = Math.floor(atTime('12:00') / 86400000);
  const sets = Math.floor(SENTENCES.length / 5);
  const start = (dayNum % sets) * 5;
  return SENTENCES.slice(start, start + 5);
}

function renderEng() {
  const key = dateKey();
  const learned = state.eng[key] || [false, false, false, false, false];
  const list = todaysSentences();
  $('#eng-progress').textContent = `${learned.filter(Boolean).length} / 5`;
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
    state.eng = { [key]: state.eng[key] || [false, false, false, false, false] }; // 오늘 것만 보관
    state.eng[key][i] = !state.eng[key][i];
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
fillCats();
resetTodoForm();
updateNotifyBanner();
renderTodo();
renderMoney();
renderEng();
refreshAll();

setInterval(refreshAll, CHECK_EVERY_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAll(); });
