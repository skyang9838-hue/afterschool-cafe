// 접속 중인 사람 명단(왼쪽 위) + 개인챗 (12/28 사용자)
// 명단은 Presence(지금 붙어 있는 사람)만 본다. 개인챗은 서버·기기 어디에도 저장 안 함(새로고침하면 사라짐).
// 같은 방송을 모두가 받으므로 글은 받는 사람만 풀 수 있게 잠가서 보낸다 (net.js sealer).
import { esc } from './ui.js';

const $ = id => document.getElementById(id);
const MAX_ROWS = 8;                 // 이보다 많으면 '외 N명' (누르면 다 보기)
const REJOIN = 60000;               // 잠깐 끊겼다 돌아온 사람은 다시 알리지 않음
const box = $('who'), head = $('who-head'), rows = $('who-rows'), dm = $('dm'), dmLog = $('dm-log'), dmIn = $('dm-in');
let me = null, people = new Map(), gone = new Map(), first = true, all = false, open = null, hooks = {}, sentAt = 0;
const threads = new Map();          // id → { nick, char, unread, list: [{ mine, t }] }

const put = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; } };   // 그대로면 안 건드림 (누르는 중에 바뀌면 클릭이 씹힘)
const face = c => `<span class="face" style="background-image:url(assets/chars/${/^\d\d$/.test(c) ? c : '01'}.webp)"></span>`;

// h = { send(to, text) → Promise, notice(html, onclick) }
export function startWho(myInfo, h) {
  me = myInfo; hooks = h; people = new Map(); gone = new Map(); first = true;
  box.classList.remove('hidden'); render();
}
export function setMe(info) { me = info; render(); }

export function setPeople(list) {
  const now = new Map(list.filter(p => p?.id && p.id !== me.id).map(p => [p.id, p]));
  for (const id of people.keys()) if (!now.has(id)) gone.set(id, Date.now());
  if (!first) for (const [id, p] of now) {
    if (!people.has(id) && !(Date.now() - gone.get(id) < REJOIN)) hooks.notice(`<b>${esc(p.nick)}</b> 님이 들어왔어요`);
  }
  if (list.some(p => p?.id === me.id)) first = false;   // 처음 받은 명단에 있던 사람은 '들어왔어요'가 아님
  people = now;
  for (const [id, p] of now) { const t = threads.get(id); if (t) { t.nick = p.nick; t.char = p.char; } }
  render(); if (open) renderDm();
}

function render() {
  const n = people.size + 1, unread = [...threads.values()].reduce((a, t) => a + t.unread, 0);
  put(head, `<i></i>지금 ${n}명${unread ? `<em>${unread}</em>` : ''}`);
  const left = [...threads].filter(([id, t]) => t.unread && !people.has(id)).map(([id, t]) => ({ id, nick: t.nick, char: t.char, off: true }));
  const list = [...left, ...people.values()].sort((a, b) => !!threads.get(b.id)?.unread - !!threads.get(a.id)?.unread);
  const shown = all ? list : list.slice(0, MAX_ROWS - 1), more = list.length - shown.length;
  put(rows, `<div class="who-row me">${face(me.char)}<span class="nm">${esc(me.nick)}</span><small>나</small></div>`
    + shown.map(p => { const u = threads.get(p.id)?.unread; return `<button class="who-row${p.off ? ' off' : ''}" data-id="${esc(p.id)}" title="개인챗">
      ${face(p.char)}<span class="nm">${esc(p.nick)}</span>${u ? `<em>${u}</em>` : '<small>💬</small>'}</button>`; }).join('')
    + (more > 0 ? `<button class="who-more">외 ${more}명</button>` : all && list.length >= MAX_ROWS ? '<button class="who-more">접기</button>' : ''));
}
rows.addEventListener('click', e => {
  if (e.target.closest('.who-more')) { all = !all; return render(); }
  const r = e.target.closest('button.who-row'); if (r) openDm(r.dataset.id);
});
head.addEventListener('click', () => { box.classList.toggle('on'); head.blur(); });   // 폰: 인원수를 누르면 펼침

function thread(id) {
  const p = people.get(id);
  if (!threads.has(id)) threads.set(id, { nick: p?.nick || '손님', char: p?.char, unread: 0, list: [] });
  return threads.get(id);
}
export function openDm(id) {
  open = id; thread(id).unread = 0; dmIn.value = '';
  box.classList.remove('on'); dm.classList.remove('hidden');
  render(); renderDm(); if (!dmIn.disabled) dmIn.focus();
}
function closeDm() { open = null; dmIn.blur(); dm.classList.add('hidden'); }
function renderDm(err = '') {
  const t = thread(open), on = people.has(open);
  $('dm-name').innerHTML = `${face(t.char)}<b>${esc(t.nick)}</b><small>개인챗</small>`;
  dmLog.innerHTML = (t.list.map(m => `<div class="${m.mine ? 'mine' : ''}">${esc(m.t)}</div>`).join('') || '<p>둘만 볼 수 있어요. 새로고침하면 사라져요.</p>')
    + (on ? '' : '<p>지금은 나갔어요.</p>') + (err ? `<p class="err">${esc(err)}</p>` : '');
  dmIn.disabled = !on; dmLog.scrollTop = dmLog.scrollHeight;
}
$('dm-close').onclick = closeDm;
$('dm-form').addEventListener('submit', async e => {
  e.preventDefault();
  const t = dmIn.value.trim().slice(0, 200), id = open;
  if (!t || !id || Date.now() - sentAt < 500) return;
  sentAt = Date.now(); dmIn.value = '';
  try { await hooks.send(id, t); push(id, { mine: true, t }); if (open === id) renderDm(); }
  catch (x) { if (open === id) { dmIn.value = t; renderDm(x.message); } }
});
dmIn.addEventListener('keydown', e => {
  e.stopPropagation();   // 글 쓰는 동안 캐릭터가 움직이지 않게
  if (e.key === 'Escape') closeDm();
  if (e.key === 'Enter' && e.isComposing) e.preventDefault();
});
function push(id, m) { const t = thread(id); t.list.push(m); if (t.list.length > 100) t.list.shift(); return t; }

export function gotDm(id, text) {
  const t = push(id, { t: String(text).slice(0, 200) });
  if (open === id) return renderDm();
  t.unread++; render();
  hooks.notice(`💌 <b>${esc(t.nick)}</b> 님의 개인챗`, () => openDm(id));
}
