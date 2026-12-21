// 배경음 (12/22): 로파이 3곡을 돌려 가며 + 카페 소리를 얇게. 입장한 뒤에만 받는다(첫 화면 2MB 규칙).
// 곡·소리는 전부 CC0 — 출처는 docs/음악 출처.md. 소리 크기는 아래 두 숫자로만 고친다.
const MUSIC = 0.5, CAFE = 0.35;
const DUCK = 0.25;      // 작품 화면을 열었을 때 (작품에서 나는 소리를 가리지 않게)
const REST = 5000;      // 곡 사이 쉬기 (카페 소리만)
const SONGS = ['cat', 'bartender', 'florist'];
const url = n => `assets/sound/${n}.mp3`;

let ctx, music, cafe, el, inside = false, cafeLoading = false, timer = 0, at = Math.floor(Math.random() * SONGS.length);
let on = localStorage.getItem('cafe_sound') !== 'off';
const btn = document.getElementById('btn-sound'), modal = document.getElementById('modal');
const want = () => on && inside && !document.hidden;

function setup() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  music = ctx.createGain(); cafe = ctx.createGain();
  music.gain.value = cafe.gain.value = 0;
  music.connect(ctx.destination); cafe.connect(ctx.destination);
  el = new Audio(); el.preload = 'none'; el.src = url(SONGS[at]);
  ctx.createMediaElementSource(el).connect(music);   // 아이폰은 el.volume이 안 먹어서 gain으로
  const next = () => { at = (at + 1) % SONGS.length; el.src = url(SONGS[at]); timer = 0; if (want()) play(); };
  el.onended = () => { timer = setTimeout(next, REST); };
}
async function loadCafe() {
  if (cafeLoading) return; cafeLoading = true;
  try {
    const buf = await ctx.decodeAudioData(await (await fetch(url('cafe'))).arrayBuffer());
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0.1; s.loopEnd = 60.1;   // 앞뒤를 덧대어 둬서 이음매가 안 들림
    s.connect(cafe); s.start(0, 0.1);
  } catch { cafeLoading = false; }   // 못 받으면 음악만
}
function level() {
  const d = !modal.classList.contains('hidden') && modal.querySelector('iframe') ? DUCK : 1;
  music.gain.setTargetAtTime(MUSIC * d, ctx.currentTime, 0.4); cafe.gain.setTargetAtTime(CAFE * d, ctx.currentTime, 0.4);
}
function play() {   // 막히면(아직 아무것도 안 누름) 다음 누름 때 다시 부른다
  if (!ctx) setup();
  ctx.resume().catch(() => {}); loadCafe(); level();
  if (!timer) el.play().catch(() => {});
}
function stop() { if (!ctx) return; el.pause(); ctx.suspend(); }
const sync = () => want() ? play() : stop();

export function enterSound() { inside = true; sync(); }
const wake = () => { if (want() && (!ctx || ctx.state !== 'running' || (el.paused && !timer))) play(); };
addEventListener('pointerup', wake); addEventListener('keydown', wake);
document.addEventListener('visibilitychange', sync);
new MutationObserver(() => ctx && level()).observe(modal, { attributes: true, childList: true, subtree: true });

const paint = () => { btn.textContent = on ? '🔊' : '🔇'; btn.title = btn.ariaLabel = on ? '소리 끄기' : '소리 켜기'; };
btn.onclick = () => { on = !on; localStorage.setItem('cafe_sound', on ? 'on' : 'off'); paint(); sync(); btn.blur(); };   // blur: 스페이스(점프)가 단추를 누르지 않게
paint();
window.__sound = () => ({ on, state: ctx?.state || 'none', song: SONGS[at], paused: el?.paused, t: el?.currentTime, rest: !!timer, m: music?.gain.value, c: cafe?.gain.value, ctx, el, music, cafe });
