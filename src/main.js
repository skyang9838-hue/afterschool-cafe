// 방과후 작업실 카페 — 큰 맵·걷기·노트북=작품·목록·하트·같이 보이기
import Phaser from 'phaser';
import { W, H, WALL_H, buildMap, footBlocks } from './map.js';
import * as net from './net.js';
import { esc, showModal, hideModal, modalOpen, form, bindForm } from './ui.js';

const ZOOM = 1.5;                   // 예전 화면(1280×800 맞춤)보다 1.5배 크게 (12/17 사용자)
const SPEED = 220;                  // 걷기 px/초
const NEAR = 80;                    // 노트북 보는 자리에서 이만큼 안이면 안내
const CHARS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '18'];  // 손님 캐릭터 (16·17 = 카운터 직원)
const STAFF = '16';
const rnd = a => a[Math.floor(Math.random() * a.length)];
function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

const MAP = buildMap();
// 상태. order = 이번 접속에서 정한 작품 순서(무작위, 사람마다·접속마다 다름). order[k]번째 작품이 자리 k에 앉음
const S = { me: null, works: [], order: [] };
const byId = id => S.works.find(w => w.id === id) || null;
function syncOrder() {   // 있던 작품은 자리 유지, 사라진 건 빼고, 새 작품은 무작위로 뒤에 붙임
  const ids = new Set(S.works.map(w => w.id));
  S.order = S.order.filter(id => ids.has(id));
  S.order.push(...shuffle(S.works.map(w => w.id).filter(id => !S.order.includes(id))));
}
const EMOJI = ['❤️', '😭', '😮', '👍'];
function sendEmoji(e) {
  const sc = window.__scene; if (!sc) return;
  sc.myBubble = sc.myBubble || { spr: sc.me, label: sc.name };
  sc.bubble(sc.myBubble, e);
  sc.room.emoji({ id: S.me.id, e });
}
function parseStory(s) {
  if (!s) return {};
  try { const o = JSON.parse(s); if (o && typeof o === 'object') return o; } catch {}
  return { why: s };   // 예전 글 한 칸
}

class Cafe extends Phaser.Scene {
  preload() {
    this.load.setCORS('anonymous');
    const names = ['table4', 'table2', 'table_round', 'laptop_front', 'lamp', 'sofa', 'chair',
      'plant', 'bookshelf', 'mug', 'floor', 'wall_window', 'wall_plain', 'pendant', 'counter', 'cake', 'rug_rect', 'rug_round'];
    names.forEach(n => this.load.image(n, `assets/${n}.png`));
    [...CHARS, STAFF].forEach(c => this.load.spritesheet('c' + c, `assets/chars/${c}.png`, { frameWidth: 64, frameHeight: 102 }));
  }

  create() {
    this.add.tileSprite(0, 0, W, H, 'floor').setOrigin(0);
    for (let x = 0, i = 0; x < W; i++) {
      const k = i % 3 === 2 ? 'wall_plain' : 'wall_window';
      const img = this.add.image(x, 0, k).setOrigin(0).setDisplaySize(k === 'wall_plain' ? 160 : 192, WALL_H);
      x += img.displayWidth;
    }
    this.makeGlow();
    for (let x = 160; x < W; x += 320) { this.add.image(x, 0, 'pendant').setOrigin(0.5, 0).setDepth(2000); MAP.glows.push([x, 90]); }
    for (const [k, x, y, s, d] of MAP.props) {
      const img = this.add.image(x, y, k).setOrigin(0.5, 1);
      if (s) img.setScale(s);
      img.setDepth(d ?? y);
    }
    for (const [x, y, ty] of MAP.lamps) this.add.image(x, y, 'lamp').setOrigin(0.5, 1).setDepth(ty + 3);
    this.block = [...MAP.block, ...footBlocks(this, MAP.props)];

    this.add.rectangle(0, 0, W, H, 0x0a0614, 0.28).setOrigin(0).setDepth(5000);
    for (const [x, y] of MAP.glows)
      this.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setDepth(5001).setScale(1.5);
    this.add.sprite(1580, 290, 'c' + STAFF, 1).setOrigin(0.5, 1).setDepth(339);   // 카운터 직원

    for (const c of CHARS) ['down', 'left', 'right', 'up'].forEach((d, r) =>
      this.anims.create({ key: `${c}-${d}`, frames: this.anims.generateFrameNumbers('c' + c, { start: r * 4, end: r * 4 + 3 }), frameRate: 8, repeat: -1 }));
    this.myChar = CHARS.includes(S.me.char) ? S.me.char : CHARS[0];
    this.me = this.add.sprite(1130, 1200, 'c' + this.myChar, 1).setOrigin(0.5, 1);
    this.dir = 'up';
    this.name = this.add.text(0, 0, S.me.nickname, { fontFamily: 'Pretendard', fontSize: '18px', fontStyle: '700', color: '#fff3dd', stroke: '#1c0f08', strokeThickness: 4, resolution: 2 }).setOrigin(0.5, 1).setDepth(6000);

    // 화면: 창 크기 그대로 꽉 채우고(검은 여백 없음) 1.5배로 당겨서 따라감
    const cam = this.cameras.main;
    cam.setBounds(0, 0, W, H).startFollow(this.me, true, 0.15, 0.15);
    const fit = () => { const { width, height } = this.scale; cam.setZoom(Math.max(1, ZOOM * Math.min(width / 1280, height / 800))); };
    fit(); this.scale.on('resize', fit);

    this.keys = this.input.keyboard.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D,E,SPACE');
    this.input.keyboard.on('keydown', e => { if ((e.key === 'e' || e.key === ' ') && this.near != null && !modalOpen()) openWork(this.slotWork(this.near)?.id); });

    this.seatLayer = [];   // 자리마다 놓은 것들 (다시 그릴 때 지움)
    this.thumbKeys = new Map();
    this.makeCard();
    this.refreshLaptops();
    window.__scene = this;

    // 같이 보이기
    this.others = new Map();
    this.joinNet();
    addEventListener('beforeunload', () => this.room.leave());
    this.input.keyboard.on('keydown', e => { const i = '1234'.indexOf(e.key); if (i >= 0 && !modalOpen()) sendEmoji(EMOJI[i]); });
  }

  joinNet() {   // 처음 + 실명 넣다가 다른 기기의 나로 합쳐졌을 때 (id가 바뀜)
    this.sentAt = 0; this.lastSent = null;
    this.room = net.joinRoom({ ...S.me, x: this.me.x, y: this.me.y }, {
      onState: list => { for (const p of list) if (p.id !== S.me.id) this.upsertOther(p); },
      onLeave: id => { const o = this.others.get(id); if (o) { o.spr.destroy(); o.label.destroy(); o.bub?.destroy(); this.others.delete(id); } },
      onMove: m => { const o = this.upsertOther(m); o.tx = m.x; o.ty = m.y; o.d = m.d; o.moving = m.m;
        if (Math.hypot(o.spr.x - m.x, o.spr.y - m.y) > 300) o.spr.setPosition(m.x, m.y); },
      onEmoji: e => { const o = this.others.get(e.id); if (o) this.bubble(o, e.e); },
      onJoin: () => { this.lastSent = null; },
    });
  }

  slotWork(k) { return byId(S.order[k]); }

  // 가까이 가면: 머리 위 제목 팻말(맵 안) + 화면 아래 썸네일 카드(HTML)
  makeCard() {
    this.sign = this.add.text(0, 0, '', { fontFamily: 'Pretendard', fontSize: '15px', fontStyle: '700', color: '#fff3dd',
      backgroundColor: '#3a2416', padding: { x: 8, y: 4 }, resolution: 2 }).setOrigin(0.5, 1).setDepth(7000).setVisible(false);
  }
  showCard(k) {
    const w = k == null ? null : this.slotWork(k), card = document.getElementById('peek');
    if (!w) { this.sign.setVisible(false); card.classList.add('hidden'); return; }
    const s = MAP.slots[k];
    this.sign.setText(w.title.length > 20 ? w.title.slice(0, 19) + '…' : w.title)
      .setPosition(s.x, s.seat ? s.seat.y - 104 : s.y - 48).setVisible(true);
    card.innerHTML = `${w.thumb_url ? `<img src="${esc(w.thumb_url)}" alt="">` : ''}<b>${esc(w.title)}</b>${w.summary ? `<span>${esc(w.summary)}</span>` : ''}`;
    card.classList.remove('hidden');
  }

  // 작품 수만큼만 노트북. 빈 의자엔 장식 손님(커피)
  refreshLaptops() {
    this.seatLayer.forEach(o => o.destroy()); this.seatLayer = [];
    syncOrder();
    // 썸네일 불러오기 (처음 보는 것만)
    const need = S.works.filter(w => w.thumb_url && !this.thumbKeys.has(w.thumb_url));
    need.forEach(w => {
      const key = 'th' + this.thumbKeys.size;
      this.thumbKeys.set(w.thumb_url, key);
      if (w.thumb_url.startsWith('data:')) this.textures.addBase64(key, w.thumb_url);
      else this.load.image(key, w.thumb_url);
    });
    if (need.length) { this.load.once('complete', () => this.refreshLaptops()); this.load.start(); }

    const add = o => { this.seatLayer.push(o); return o; };
    this.laptops = [];
    MAP.slots.forEach((s, k) => {
      const w = this.slotWork(k);
      if (w) {
        if (s.seat) add(this.add.sprite(s.seat.x, s.seat.y, 'c' + rnd(CHARS), 16).setOrigin(0.5, 1).setDepth(s.ty - 1));  // 무작위 손님 (누가 만들었는지 숨김)
        const lap = add(this.add.image(s.x, s.y, 'laptop_front').setOrigin(0.5, 1).setDepth(s.ty + 2).setInteractive({ useHandCursor: true }));
        lap.on('pointerdown', () => openWork(w.id));
        // 화면 빛 + 화면 속 썸네일
        add(this.add.image(s.x, s.y - 28, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(0.32).setAlpha(0.55).setDepth(5002));
        const key = this.thumbKeys.get(w.thumb_url);
        if (key && this.textures.exists(key)) add(this.add.image(s.x, s.y - 28.5, key).setDisplaySize(26, 15).setDepth(s.ty + 3));
        lap.spot = { x: s.x, y: s.ty + 30 };
        lap.k = k;
        this.laptops.push(lap);
      } else if (s.seat && k % 3 === 1) {
        add(this.add.sprite(s.seat.x, s.seat.y, 'c' + rnd(CHARS), 16).setOrigin(0.5, 1).setDepth(s.ty - 1));   // 장식 손님
        add(this.add.image(s.x, s.ty - 52, 'mug').setOrigin(0.5, 1).setDepth(s.ty + 4));
      }
    });
    this.near = undefined; this.showCard(null);
  }

  upsertOther(p) {
    let o = this.others.get(p.id);
    const ch = CHARS.includes(p.char) ? p.char : CHARS[0];
    if (!o) {
      const spr = this.add.sprite(p.x ?? 1130, p.y ?? 1200, 'c' + ch, 1).setOrigin(0.5, 1);
      const label = this.add.text(0, 0, '', { fontFamily: 'Pretendard', fontSize: '16px', fontStyle: '700', color: '#ffe0b0', stroke: '#1c0f08', strokeThickness: 4, resolution: 2 }).setOrigin(0.5, 1).setDepth(6000);
      o = { spr, label, tx: spr.x, ty: spr.y, d: 'down', moving: false, char: ch };
      this.others.set(p.id, o);
    }
    if (p.nick) o.label.setText(p.nick);
    if (p.char && ch !== o.char) { o.char = ch; o.spr.setTexture('c' + ch, 1); }
    return o;
  }

  bubble(o, e) {
    o.bub?.destroy();
    o.bub = this.add.text(0, 0, e, { fontSize: '34px' }).setOrigin(0.5, 1).setDepth(6001);
    this.tweens.add({ targets: o.bub, alpha: { from: 1, to: 0 }, delay: 1800, duration: 500, onComplete: () => { o.bub?.destroy(); o.bub = null; } });
  }

  setChar(c) {
    this.myChar = c; this.me.setTexture('c' + c, { down: 1, left: 5, right: 9, up: 13 }[this.dir]);
    this.room?.retrack?.({ id: S.me.id, nick: S.me.nickname, char: c, x: this.me.x, y: this.me.y });
  }

  syncOthers(dt) {
    const moving = this.me.anims.isPlaying, now = this.time.now;
    const m = { id: S.me.id, nick: S.me.nickname, char: this.myChar, x: Math.round(this.me.x), y: Math.round(this.me.y), d: this.dir, m: moving };
    const changed = !this.lastSent || this.lastSent.m !== moving || (moving && now - this.sentAt > 250);
    if (changed && (moving || !this.lastSent || this.lastSent.x !== m.x || this.lastSent.y !== m.y || this.lastSent.m)) {
      this.room.move(m); this.sentAt = now; this.lastSent = m;
    }
    const near = [...this.others.values()].sort((a, b) =>
      Math.hypot(a.spr.x - this.me.x, a.spr.y - this.me.y) - Math.hypot(b.spr.x - this.me.x, b.spr.y - this.me.y));
    near.forEach((o, i) => {
      const vis = i < 20; o.spr.setVisible(vis); o.label.setVisible(vis); o.bub?.setVisible(vis);
      const dx = o.tx - o.spr.x, dy = o.ty - o.spr.y, dist = Math.hypot(dx, dy);
      const step = Math.min(dist, SPEED * 1.15 * dt);
      if (dist > 1) o.spr.setPosition(o.spr.x + dx / dist * step, o.spr.y + dy / dist * step);
      if (dist > 3 || o.moving) o.spr.anims.play(`${o.char}-${o.d}`, true);
      else { o.spr.anims.stop(); o.spr.setFrame({ down: 1, left: 5, right: 9, up: 13 }[o.d] ?? 1); }
      o.spr.setDepth(o.spr.y);
      o.label.setPosition(o.spr.x, o.spr.y - 104);
      o.bub?.setPosition(o.spr.x, o.spr.y - 124);
    });
  }

  makeGlow() {
    const c = this.textures.createCanvas('glow', 256, 256), g = c.getContext();
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, 'rgba(255,170,80,0.9)'); grd.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256); c.refresh();
  }

  blocked(x, y) {
    if (x < 20 || x > W - 20 || y > H - 4) return true;
    return this.block.some(([bx, by, bw, bh]) => x > bx && x < bx + bw && y > by && y < by + bh);
  }

  update(_, dtMs) {
    const dt = dtMs / 1000, k = this.keys;
    if (modalOpen()) { this.me.anims.stop(); return; }
    let vx = (k.RIGHT.isDown || k.D.isDown) - (k.LEFT.isDown || k.A.isDown);
    let vy = (k.DOWN.isDown || k.S.isDown) - (k.UP.isDown || k.W.isDown);
    let power = 1;
    if (!vx && !vy && stick.active) { vx = stick.x; vy = stick.y; power = Math.min(1, Math.hypot(vx, vy)); }
    const len = Math.hypot(vx, vy);
    if (len > 0.15) {
      vx /= len; vy /= len;
      const step = SPEED * power * dt;
      const nx = this.me.x + vx * step, ny = this.me.y + vy * step;
      if (!this.blocked(nx, ny)) this.me.setPosition(nx, ny);
      else if (!this.blocked(nx, this.me.y)) this.me.x = nx;
      else if (!this.blocked(this.me.x, ny)) this.me.y = ny;
      this.dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'down' : 'up');
      this.me.anims.play(`${this.myChar}-${this.dir}`, true);
    } else {
      this.me.anims.stop();
      this.me.setFrame({ down: 1, left: 5, right: 9, up: 13 }[this.dir]);
    }
    this.me.setDepth(this.me.y);
    this.syncOthers(dt);
    this.name.setPosition(this.me.x, this.me.y - 104).setText(S.me.nickname);
    this.myBubble?.bub?.setPosition(this.me.x, this.me.y - 124);

    // 가까운 노트북 → 썸네일 카드
    let best = null, bd = NEAR;
    this.laptops.forEach(l => { const d = Phaser.Math.Distance.Between(l.spot.x, l.spot.y, this.me.x, this.me.y); if (d < bd) { bd = d; best = l.k; } });
    if (best !== this.near) {
      this.near = best;
      this.laptops.forEach(l => l.setTint(l.k === best ? 0xfff0b0 : 0xffffff));
      this.showCard(best);
      const tip = document.getElementById('tip');
      tip.classList.toggle('hidden', best == null);
      if (best != null) tip.textContent = TOUCH ? '노트북을 눌러 보기' : '노트북을 누르거나 E로 보기';
    }
  }
}

// 폰: 왼쪽 아래 고정 조이스틱 (터치 기기에서만 보임)
const TOUCH = matchMedia('(pointer: coarse)').matches;
const stick = { active: false, x: 0, y: 0 };
if (TOUCH) {
  const base = document.getElementById('stick'), knob = base.querySelector('.knob');
  base.classList.remove('hidden');
  const R = 50;
  let id = null;
  const move = t => {
    const b = base.getBoundingClientRect();
    let dx = t.clientX - (b.left + b.width / 2), dy = t.clientY - (b.top + b.height / 2);
    const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    stick.x = dx / R; stick.y = dy / R; stick.active = true;
  };
  base.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; id = t.identifier; move(t); }, { passive: false });
  window.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === id) { e.preventDefault(); move(t); } }, { passive: false });
  const end = e => { for (const t of e.changedTouches) if (t.identifier === id) { id = null; stick.active = false; stick.x = stick.y = 0; knob.style.transform = ''; } };
  window.addEventListener('touchend', end); window.addEventListener('touchcancel', end);
}

// ── 작품 창 (←→로 다음 작품: 이번 접속의 무작위 순서대로)
function heartBox(w) {
  const vs = S.me.vote_state, used = (S.me.hearts || []).length, on = (S.me.hearts || []).includes(w.id);
  if (w.mine) return `<div class="note">내 작품이에요 (내 작품엔 하트를 못 눌러요)</div>`;
  if (vs === 'before') return `<div class="note">❤️ 하트는 투표가 열리면 누를 수 있어요</div>`;
  if (vs === 'closed') return `<div class="note">투표가 끝났어요</div>`;
  return `<button class="px heart ${on ? 'on' : ''}" data-act="heart">${on ? '❤️ 하트 누름 · 다시 누르면 빼기' : '🤍 하트 누르기'}</button>
    <span class="note">남은 하트 ${2 - used}/2</span>`;
}
const STORY_Q = [
  ['why', '왜 만들었나요', '어떤 불편·교실 장면에서 시작했는지'],
  ['tools', '도구 · 걸린 시간', '예: Claude로 저녁 2시간'],
  ['tips', '만들며 얻은 노하우 · 꿀팁', '막혔던 곳과 푼 방법, 다른 선생님께 알려 주고 싶은 것'],
];
function openWork(id) {
  const w = byId(id); if (!w) return;
  const pos = S.order.indexOf(id), n = S.order.length;
  const go = d => openWork(S.order[(pos + d + n) % n]);
  const st = parseStory(w.story);
  const story = STORY_Q.filter(([k]) => st[k]).map(([k, q]) => `<h4>${q}</h4><p class="story">${esc(st[k])}</p>`).join('');
  const b = showModal(`<div class="wtop"><h2>${esc(w.title)}</h2>${n > 1 ? `<span class="nav"><button class="px" data-act="prev" aria-label="이전">←</button><span class="note">${pos + 1}/${n}</span><button class="px" data-act="next" aria-label="다음">→</button></span>` : ''}</div>
    ${w.summary ? `<p>${esc(w.summary)}</p>` : ''}
    <div class="wbody">
      <div class="wmain">
        <div class="frame"><iframe src="${esc(w.url)}" loading="lazy" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals" referrerpolicy="no-referrer"></iframe></div>
        <div class="row"><a class="px btn" href="${esc(w.url)}" target="_blank" rel="noopener">새 창으로 열기 ↗</a>${heartBox(w)}</div>
        ${w.mine ? `<div class="row"><button class="px" data-act="edit">고치기</button><button class="px" data-act="del">내리기</button></div>` : ''}
        <p class="note small">화면이 안 뜨면 그 사이트가 퍼가기를 막은 거예요 — "새 창으로 열기"를 눌러 주세요.</p>
      </div>
      <aside class="wstory"><h3>만든 이야기</h3>${story || '<p class="note">아직 이야기가 없어요.</p>'}</aside>
    </div>`, { wide: true });
  const h = b.querySelector('[data-act=heart]');
  if (h) h.onclick = () => needName('하트를 누르려면').then(async () => { try { S.me = await net.toggleHeart(w.id); } catch (e) { alert(e.message); } openWork(id); });
  b.querySelector('[data-act=prev]')?.addEventListener('click', () => go(-1));
  b.querySelector('[data-act=next]')?.addEventListener('click', () => go(1));
  b.querySelector('[data-act=edit]')?.addEventListener('click', () => openUpload(w));
  b.querySelector('[data-act=del]')?.addEventListener('click', async () => {
    if (!confirm('이 작품을 내릴까요?')) return;
    await net.deleteWork(w.id); await reloadWorks(); hideModal();
  });
  navKeys = n > 1 ? go : null;
}
let navKeys = null;
document.addEventListener('keydown', e => {
  if (!navKeys || !modalOpen() || !document.querySelector('#modal .wbody')) return;
  if (e.target.closest?.('input,textarea')) return;
  if (e.key === 'ArrowLeft') navKeys(-1); else if (e.key === 'ArrowRight') navKeys(1);
});

// ── 썸네일 만들기: 그림을 480×300(위쪽 기준 잘라 채움) webp로
async function toThumb(blob) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas'); c.width = 480; c.height = 300;
  const s = Math.max(480 / bmp.width, 300 / bmp.height);
  c.getContext('2d').drawImage(bmp, (480 - bmp.width * s) / 2, 0, bmp.width * s, bmp.height * s);
  return await new Promise(r => c.toBlob(r, 'image/webp', 0.82));
}
async function autoThumb(url) {   // 주소로 자동 캡처 (thum.io). 실패하면 null
  try {
    const r = await fetch(`https://image.thum.io/get/width/960/crop/600/noanimate/${url}`);
    if (!r.ok) return null;
    return await net.uploadThumb(await toThumb(await r.blob()));
  } catch { return null; }
}

// ── 작품 올리기·고치기
function openUpload(w = null) {
  const st = parseStory(w?.story);
  const b = showModal(`<h2>${w ? '작품 고치기' : '내 작품 올리기'}</h2>` + form([
    { name: 'url', label: '주소', placeholder: 'https://…', value: w?.url, required: true, inputmode: 'url' },
    { name: 'title', label: '제목', value: w?.title, required: true, max: 40 },
    { name: 'summary', label: '한 줄 소개', value: w?.summary, max: 80 },
    ...STORY_Q.map(([k, q, ph]) => ({ name: k, label: `만든 이야기 — ${q}`, type: 'textarea', placeholder: ph, value: st[k], max: 800 })),
  ], w ? '고치기' : '올리기'));
  // 썸네일 칸 (폼 버튼 앞에 끼움)
  const thumbHtml = `<label>썸네일 그림 <span class="note small">(비워 두면 주소로 자동 캡처해요. 로그인 필요한 앱은 화면 캡처를 넣어 주세요)</span>
    ${w?.thumb_url ? `<img class="thumbnow" src="${esc(w.thumb_url)}" alt="지금 썸네일">` : ''}
    <input name="thumb" type="file" accept="image/*"></label>`;
  b.querySelector('form.f .err').insertAdjacentHTML('beforebegin', thumbHtml);
  const fileIn = b.querySelector('input[name=thumb]');
  bindForm(b, async v => {
    v.url = v.url.trim(); if (!/^https?:\/\//i.test(v.url)) v.url = 'https://' + v.url;
    const btn = b.querySelector('form.f button[type=submit]');
    let thumb = null;
    if (fileIn.files[0]) { btn.textContent = '그림 올리는 중…'; thumb = await net.uploadThumb(await toThumb(fileIn.files[0])); }
    else if (!w || !w.thumb_url || w.url !== v.url) { btn.textContent = '썸네일 찍는 중… (몇 초)'; thumb = await autoThumb(v.url); }
    const story = JSON.stringify(Object.fromEntries(STORY_Q.map(([k]) => [k, (v[k] || '').trim()]).filter(([, x]) => x)));
    await net.saveWork({ id: w?.id, url: v.url, title: v.title, summary: v.summary, story, thumb_url: thumb });
    await reloadWorks();
    showModal(`<h2>${w ? '고쳤어요' : '올렸어요!'}</h2><p>카페 노트북 하나에 내 작품이 켜졌어요. 누가 만들었는지는 마감 때까지 비밀이에요.</p>${thumb ? '' : '<p class="note">썸네일을 못 찍었어요. "고치기"에서 화면 캡처를 넣을 수 있어요.</p>'}`);
  });
}

// ── 목록: 썸네일 카드 격자 (무작위 순서) → 누르면 작품 창
function openList() {
  const ws = S.order.map(byId).filter(Boolean);
  const b = showModal(`<h2>작품 목록 <span class="note">${ws.length}개 · 순서는 들어올 때마다 섞여요</span></h2>
    ${ws.length ? `<div class="list">${ws.map(w => `<div class="item" data-id="${w.id}">
      <div class="thumb">${w.thumb_url ? `<img src="${esc(w.thumb_url)}" alt="" loading="lazy">` : esc(w.title)}</div>
      <b>${esc(w.title)}</b>${(S.me.hearts || []).includes(w.id) ? ' ❤️' : ''}${w.mine ? ' <span class="note">· 내 작품</span>' : ''}
      <div class="note">${esc(w.summary)}</div></div>`).join('')}</div>` : '<p class="note">아직 올라온 작품이 없어요. 첫 번째로 올려 보세요!</p>'}`, { wide: true });
  b.querySelectorAll('.item').forEach(el => el.onclick = () => openWork(+el.dataset.id));
}

// ── 내 캐릭터·별명 바꾸기
function openMe() {
  const b = showModal(`<h2>나</h2>` + form([{ name: 'nick', label: '별명 (머리 위에 보여요)', value: S.me.nickname, max: 12 }], '별명 바꾸기') +
    `<h3>캐릭터</h3><div class="chars">${CHARS.map(c => `<button class="ch ${c === S.me.char ? 'on' : ''}" data-c="${c}" style="background-image:url(assets/chars/${c}.png)"></button>`).join('')}</div>`);
  bindForm(b, async v => { S.me = await net.updateMe(v.nick, null); window.__scene?.room?.retrack?.({ id: S.me.id, nick: S.me.nickname, char: S.me.char, x: window.__scene.me.x, y: window.__scene.me.y }); hideModal(); });
  b.querySelectorAll('.ch').forEach(el => el.onclick = async () => {
    S.me = await net.updateMe(null, el.dataset.c); window.__scene?.setChar(el.dataset.c);
    b.querySelectorAll('.ch').forEach(x => x.classList.toggle('on', x === el));
  });
}

async function reloadWorks() {
  S.works = await net.listWorks();
  window.__scene?.refreshLaptops();
}

document.getElementById('btn-list').onclick = openList;
document.getElementById('btn-upload').onclick = () => needName('작품을 올리려면').then(() => openUpload());
document.getElementById('btn-me').onclick = openMe;
document.getElementById('emoji').innerHTML = EMOJI.map((e, i) => `<button class="px" data-e="${i}" title="${i + 1}">${e}</button>`).join('');
document.getElementById('emoji').onclick = ev => { const b = ev.target.closest('[data-e]'); if (b) sendEmoji(EMOJI[+b.dataset.e]); };

// ── 실명 + 숫자 4자리: 처음 하트·올리기 때 한 번만 (12/17 사용자: 입장은 이름 없이 바로)
function needName(why) {
  if (S.me.named) return Promise.resolve();
  return new Promise(resolve => {
    const b = showModal(`<h2>실명을 알려 주세요</h2>
      <p>${esc(why)} 한 번만 필요해요. 실명은 관리자만 보고, 다른 사람에게는 별명만 보여요.</p>` + form([
      { name: 'real', label: '실명', required: true, max: 20 },
      { name: 'pin', label: '숫자 4자리 (다른 기기에서 같은 이름으로 들어올 때 써요)', type: 'password', inputmode: 'numeric', required: true, max: 4 },
    ], '확인'));
    bindForm(b, async v => {
      const old = S.me.id;
      S.me = await net.claimName(v.real, v.pin);
      if (S.me.id !== old) {   // 다른 기기에서 쓰던 나로 합쳐짐 → 별명·캐릭터·같이 보이기 다시
        const sc = window.__scene;
        if (sc) { sc.room.leave(); sc.joinNet(); sc.setChar(S.me.char); }
        await reloadWorks();
      }
      hideModal(); resolve();
    });
  });
}

// ── 입장 → 게임 시작 (이름 없이 바로. 별명은 무작위 "손님 NN", '나'에서 바꿈)
function entry() {
  return net.join(`손님 ${10 + Math.floor(Math.random() * 90)}`, rnd(CHARS));   // 캐릭터도 처음엔 무작위
}
(async () => {
  S.me = await net.start();
  if (!S.me) S.me = await entry();
  S.works = await net.listWorks();
  window.__game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', backgroundColor: '#120b07',
    pixelArt: true, scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    scene: Cafe,
  });
})().catch(e => showModal(`<h2>잠깐 문제가 생겼어요</h2><p>${esc(e.message)}</p><button class="px" onclick="location.reload()">다시 시도</button>`, { closable: false }));
