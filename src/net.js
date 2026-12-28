// 서버 연결 (Supabase). .env.local에 VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY가 없으면 "연습 모드"(이 기기에만 저장).
import { createClient } from '@supabase/supabase-js';

const URL = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const ONLINE = !!(URL && KEY);
const sb = ONLINE ? createClient(URL, KEY) : null;

async function rpc(fn, args = {}) {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}

// ── 연습 모드: localStorage 흉내 (서버 붙기 전 화면 확인용)
const L = {
  get: k => JSON.parse(localStorage.getItem('cafe_' + k) || 'null'),
  set: (k, v) => localStorage.setItem('cafe_' + k, JSON.stringify(v)),
};
const fake = {
  me: () => L.get('me'),
  join: (nick, char) => { const m = { id: 'local', nickname: nick, char, named: false, hearts: [], vote_state: 'before' }; L.set('me', m); return m; },
  claimName: () => { const m = { ...L.get('me'), named: true }; L.set('me', m); return m; },
  updateMe: (nick, char) => { const m = { ...L.get('me'), nickname: nick || L.get('me').nickname, char: char || L.get('me').char }; L.set('me', m); return m; },
  works: () => L.get('works') || [],
  saveWork: w => {
    const list = L.get('works') || [];
    if (w.id) Object.assign(list.find(x => x.id === w.id), w);
    else { if (list.length >= 40) throw new Error('자리가 다 찼어요 (40개)'); list.push({ ...w, id: Date.now(), mine: true }); }
    L.set('works', list); return w.id;
  },
  deleteWork: id => L.set('works', (L.get('works') || []).filter(x => x.id !== id)),
  toggleHeart: () => { throw new Error('연습 모드에서는 하트를 못 눌러요'); },
};

// ── 밖에서 쓰는 것
export async function start() {
  if (!ONLINE) return fake.me();
  const { data } = await sb.auth.getSession();
  if (!data.session) { const r = await sb.auth.signInAnonymously(); if (r.error) throw new Error(r.error.message); }
  return rpc('me');
}
export const join = (nick, char) => ONLINE ? rpc('join_cafe', { p_nick: nick, p_char: char }) : fake.join(nick, char);
// 실명 + 4자리: 처음 하트·올리기 때 한 번
export const claimName = (real, pin) => ONLINE ? rpc('claim_name', { p_real: real, p_pin: pin }) : fake.claimName(real, pin);
export const updateMe = (nick, char) => ONLINE ? rpc('update_me', { p_nick: nick, p_char: char }) : fake.updateMe(nick, char);
export const listWorks = () => ONLINE ? rpc('list_works') : fake.works();
export const saveWork = w => ONLINE
  ? rpc('save_work', { p_id: w.id || null, p_url: w.url, p_title: w.title, p_summary: w.summary, p_story: w.story, p_thumb: w.thumb_url || null })
  : fake.saveWork(w);
export const deleteWork = id => ONLINE ? rpc('delete_work', { p_id: id }) : fake.deleteWork(id);
export const toggleHeart = id => ONLINE ? rpc('toggle_heart', { p_work: id }) : fake.toggleHeart(id);

// ── 개인챗 잠그기: 방송은 모두가 받으므로 받는 사람 열쇠로만 풀리게 (ECDH → AES-GCM). 열쇠는 접속마다 새로, 저장 안 함
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const EC = { name: 'ECDH', namedCurve: 'P-256' };
async function sealer() {
  const pair = await crypto.subtle.generateKey(EC, false, ['deriveKey']);
  const pk = b64(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = async other => crypto.subtle.deriveKey({ name: 'ECDH', public: await crypto.subtle.importKey('raw', unb64(other), EC, false, []) },
    pair.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return {
    pk,
    async seal(to, text) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      return { to, iv: b64(iv), c: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await shared(to), new TextEncoder().encode(text))) };
    },
    async unseal(from, m) { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(m.iv) }, await shared(from), unb64(m.c))); },
  };
}

// ── 같이 보이기 (Realtime). 위치는 DB에 안 남김: Presence(누가 있나) + Broadcast(움직임·이모티콘)
// h = { onState(list), onMove(msg), onJump(msg), onChat(msg), onLeave(id), onDm(id, text) }. 채팅은 저장 안 함 (12/18)
export function joinRoom(me, h) {
  if (!ONLINE) return { move() {}, jump() {}, chat() {}, async dm() { throw new Error('연습 모드에서는 못 보내요'); }, retrack() {}, leave() {} };
  const ch = sb.channel(import.meta.env.VITE_ROOM || 'cafe', { config: { presence: { key: me.id }, broadcast: { self: false } } });
  let info = { id: me.id, nick: me.nickname, char: me.char, x: me.x, y: me.y }, on = false;
  const box = sealer().catch(() => null);
  const track = async () => { const b = await box; return ch.track(b ? { ...info, pk: b.pk } : info); };
  const metas = id => ch.presenceState()[id] || [];   // 한 사람이 탭·기기를 여럿 열면 여럿
  ch.on('presence', { event: 'sync' }, () => h.onState(Object.values(ch.presenceState()).map(a => a[0])))
    .on('presence', { event: 'leave' }, ({ key }) => h.onLeave(key))
    .on('presence', { event: 'join' }, ({ key }) => { if (key !== me.id) h.onJoin?.(key); })
    .on('broadcast', { event: 'mv' }, ({ payload }) => h.onMove(payload))
    .on('broadcast', { event: 'jp' }, ({ payload }) => h.onJump(payload))
    .on('broadcast', { event: 'ch' }, ({ payload }) => h.onChat(payload))
    .on('broadcast', { event: 'dm' }, async ({ payload: p }) => {
      const b = await box, m = b && p.m?.find(x => x.to === b.pk);
      if (!m || !metas(p.id).some(x => x.pk === p.pk)) return;   // 나에게 온 게 아니거나, 그 사람 열쇠가 아님
      try { h.onDm?.(p.id, await b.unseal(p.pk, m)); } catch { /* 못 푸는 글은 버림 */ }
    })
    .subscribe(st => { on = st === 'SUBSCRIBED'; if (on) track(); });
  return {
    move: m => ch.send({ type: 'broadcast', event: 'mv', payload: m }),
    jump: j => ch.send({ type: 'broadcast', event: 'jp', payload: j }),
    chat: c => ch.send({ type: 'broadcast', event: 'ch', payload: { ...c, t: String(c.t).slice(0, 60) } }),
    async dm(to, text) {
      const b = await box, keys = metas(to).map(x => x.pk).filter(Boolean);
      if (!b || !keys.length) throw new Error('지금은 보낼 수 없어요. 상대가 새로고침하면 될 수도 있어요.');
      const m = await Promise.all(keys.map(k => b.seal(k, String(text).slice(0, 200))));
      if (!on || await ch.send({ type: 'broadcast', event: 'dm', payload: { id: me.id, pk: b.pk, m } }) !== 'ok') throw new Error('못 보냈어요. 다시 눌러 주세요.');
    },
    retrack: p => { info = p; return track(); },   // 별명·캐릭터 바뀌었을 때
    leave: () => sb.removeChannel(ch),
  };
}

// ── 썸네일: 그림(blob)을 thumbs 통의 내 폴더에 올리고 공개 주소를 돌려줌. 연습 모드는 data URL
export async function uploadThumb(blob) {
  if (!ONLINE) return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
  const { data: { user } } = await sb.auth.getUser();
  const path = `${user.id}/${Date.now()}.webp`;
  const { error } = await sb.storage.from('thumbs').upload(path, blob, { contentType: blob.type || 'image/webp', upsert: false });
  if (error) throw new Error(error.message);
  return sb.storage.from('thumbs').getPublicUrl(path).data.publicUrl;
}
