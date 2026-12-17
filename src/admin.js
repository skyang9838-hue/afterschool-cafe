// 관리자 화면: 비밀번호로 함수 호출. 5초마다 새로 읽음.
import { createClient } from '@supabase/supabase-js';
import { esc } from './ui.js';

const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const $ = id => document.getElementById(id);
let PW = sessionStorage.getItem('cafe_admin') || '';
const NAME = { before: '열기 전 (하트 잠김)', open: '투표 중', closed: '마감됨' };

async function call(fn, args = {}) {
  const { data, error } = await sb.rpc(fn, { p_pw: PW, ...args });
  if (error) throw new Error(error.message);
  return data;
}

async function load() {
  const d = await call('admin_state');
  $('state').textContent = NAME[d.vote_state];
  document.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === d.vote_state));
  $('rank').innerHTML = d.ranking.map((r, i) => `<tr><td>${i + 1}</td><td class="n">${r.hearts}</td>
    <td><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a>${r.hidden ? ' <span class="note">(숨김)</span>' : ''}</td>
    <td>${r.real_name ? esc(r.real_name) : '<span class="err">실명 없음</span>'} <span class="note">${esc(r.nickname)}</span></td>
    <td class="note">${(r.voters || []).map(v => esc(v.real_name)).join(', ')}</td></tr>`).join('') || '<tr><td colspan="5" class="note">아직 작품이 없어요</td></tr>';
  $('pcount').textContent = `${d.players.length}명 (실명 넣은 사람)` + (d.guests ? ` · 이름 없이 구경만 ${d.guests}명` : '');
  $('players').innerHTML = d.players.map(p => `<tr><td>${esc(p.real_name)}</td><td>${esc(p.nickname)}</td><td>${p.works}</td>
    <td>${p.locked ? '<b class="err">잠김</b> ' : ''}<button data-reset="${p.id}" data-name="${esc(p.real_name)}">4자리 초기화</button></td></tr>`).join('');
  $('upd').textContent = '· ' + new Date().toLocaleTimeString('ko-KR');
}

$('f-login').onsubmit = async e => {
  e.preventDefault(); PW = $('pw').value;
  try { await load(); sessionStorage.setItem('cafe_admin', PW); show(); }
  catch (x) { $('e-login').textContent = x.message; }
};
function show() {
  $('login').classList.add('hidden'); $('main').classList.remove('hidden');
  setInterval(() => load().catch(() => {}), 5000);
}
document.querySelectorAll('[data-s]').forEach(b => b.onclick = async () => {
  if (b.dataset.s === 'closed' && !confirm('투표를 마감할까요? 하트·올리기가 멈춰요.')) return;
  await call('admin_set_vote', { p_state: b.dataset.s }); load();
});
$('players').onclick = async e => {
  const b = e.target.closest('[data-reset]'); if (!b) return;
  const pin = prompt(`${b.dataset.name} 선생님의 새 숫자 4자리`);
  if (!pin) return;
  try { await call('admin_reset_pin', { p_player: b.dataset.reset, p_pin: pin }); alert('바꿨어요. 새 4자리를 알려 주세요.'); load(); }
  catch (x) { alert(x.message); }
};
$('f-pw').onsubmit = async e => {
  e.preventDefault();
  try { await call('admin_set_password', { p_new: $('newpw').value }); PW = $('newpw').value; sessionStorage.setItem('cafe_admin', PW); $('e-pw').textContent = '바꿨어요'; $('newpw').value = ''; }
  catch (x) { $('e-pw').textContent = x.message; }
};
if (PW) load().then(show).catch(() => { PW = ''; sessionStorage.removeItem('cafe_admin'); });
