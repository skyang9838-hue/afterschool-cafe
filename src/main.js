// 방과후 작업실 카페 — 첫 판 (큰 맵·걷기·노트북=작품·목록). 서버(Supabase)는 아직 없음.
import Phaser from 'phaser';
import { W, H, WALL_H, buildMap, footBlocks } from './map.js';
import * as net from './net.js';
import { esc, showModal, hideModal, modalOpen, form, bindForm } from './ui.js';

const VIEW_W = 1280, VIEW_H = 800;  // 화면에 보이는 크기 (게임 좌표)
const SPEED = 220;                  // 걷기 px/초
const NEAR = 80;                    // 노트북 서서 보는 자리에서 이만큼 안이면 안내
const CHARS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '18'];  // 손님 캐릭터 (16·17 = 카운터 직원)
const STAFF = '16';

const MAP = buildMap();
// 상태: 나·작품. 노트북 i번 = 작품 목록 i번째 (올린 순서대로 자리가 참)
const S = { me: null, works: [] };
const workAt = i => S.works[i] || null;
const EMOJI = ['❤️', '😭', '😮', '👍'];
function sendEmoji(e) {
  const sc = window.__scene; if (!sc) return;
  sc.myBubble = sc.myBubble || { spr: sc.me, label: sc.name };
  sc.bubble(sc.myBubble, e);
  sc.room.emoji({ id: S.me.id, e });
}

class Cafe extends Phaser.Scene {
  preload() {
    const names = ['table4', 'table2', 'table_round', 'laptop_front', 'laptop_back', 'lamp', 'sofa', 'chair',
      'plant', 'bookshelf', 'mug', 'floor', 'wall_window', 'wall_plain', 'pendant', 'counter', 'cake', 'rug_rect', 'rug_round'];
    names.forEach(n => this.load.image(n, `assets/${n}.png`));
    [...CHARS, STAFF].forEach(c => this.load.spritesheet('c' + c, `assets/chars/${c}.png`, { frameWidth: 64, frameHeight: 102 }));
  }

  create() {
    this.add.tileSprite(0, 0, W, H, 'floor').setOrigin(0);
    // 벽: 창문 둘·민벽 하나 반복
    for (let x = 0, i = 0; x < W; i++) {
      const k = i % 3 === 2 ? 'wall_plain' : 'wall_window';
      const img = this.add.image(x, 0, k).setOrigin(0).setDisplaySize(k === 'wall_plain' ? 160 : 192, WALL_H);
      x += img.displayWidth;
    }
    const glow = this.makeGlow();
    for (let x = 160; x < W; x += 320) { this.add.image(x, 0, 'pendant').setOrigin(0.5, 0).setDepth(2000); MAP.glows.push([x, 90]); }

    for (const [k, x, y, s, d] of MAP.props) {
      const img = this.add.image(x, y, k).setOrigin(0.5, 1);
      if (s) img.setScale(s);
      img.setDepth(d ?? y);
    }
    this.laptops = MAP.laptops.map(({ x, y, side, ty }, i) => {
      const img = this.add.image(x, y, side === 'front' ? 'laptop_front' : 'laptop_back').setOrigin(0.5, 1).setDepth(ty + 2)
        .setInteractive({ useHandCursor: true });
      img.on('pointerdown', () => openWork(i));
      img.spot = { x, y: side === 'front' ? ty + 30 : ty - 115 };  // 서서 보는 자리 (뒷모습 노트북은 테이블 뒤쪽에서)
      return img;
    });
    for (const [x, y, ty] of MAP.lamps) this.add.image(x, y, 'lamp').setOrigin(0.5, 1).setDepth(ty + 3);
    this.block = [...MAP.block, ...footBlocks(this, MAP.props)];

    // 밤 조명: 살짝 어둡게 + 램프·조명 둘레 주황빛
    this.add.rectangle(0, 0, W, H, 0x0a0614, 0.28).setOrigin(0).setDepth(5000);
    for (const [x, y] of MAP.glows)
      this.add.image(x, y, glow).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setDepth(5001).setScale(1.5);

    // NPC: 뒤쪽 의자 절반쯤에 앉아 작업 (앞 보고 앉은 프레임 16)
    MAP.seats.forEach((st, i) => {
      if (i % 3 === 1) return;
      const c = CHARS[(i * 7) % CHARS.length];
      this.add.sprite(st.x, st.y, 'c' + c, 16).setOrigin(0.5, 1).setDepth(st.ty - 1);
    });
    // 카운터 직원: 카운터 뒤에 서 있음
    this.add.sprite(1580, 290, 'c' + STAFF, 1).setOrigin(0.5, 1).setDepth(339);

    // 걷기 동작: 캐릭터마다
    for (const c of CHARS) ['down', 'left', 'right', 'up'].forEach((d, r) =>
      this.anims.create({ key: `${c}-${d}`, frames: this.anims.generateFrameNumbers('c' + c, { start: r * 4, end: r * 4 + 3 }), frameRate: 8, repeat: -1 }));
    // 나
    this.myChar = CHARS.includes(S.me.char) ? S.me.char : CHARS[0];
    this.me = this.add.sprite(1130, 1200, 'c' + this.myChar, 1).setOrigin(0.5, 1);
    this.dir = 'up';
    this.name = this.add.text(0, 0, S.me.nickname, { fontFamily: 'Pretendard', fontSize: '18px', fontStyle: '700', color: '#fff3dd', stroke: '#1c0f08', strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(6000);

    // 화면이 나를 따라감 (맵이 화면보다 커지면 효과가 남)
    this.cameras.main.setBounds(0, 0, W, H).startFollow(this.me, true, 0.15, 0.15);
    this.keys = this.input.keyboard.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D,E,SPACE');
    this.input.keyboard.on('keydown', e => { if ((e.key === 'e' || e.key === ' ') && this.near != null && !modalOpen()) openWork(this.near); });
    this.refreshLaptops();
    window.__scene = this;

    // 같이 보이기
    this.others = new Map();
    this.sentAt = 0; this.lastSent = null;
    this.room = net.joinRoom({ ...S.me, x: this.me.x, y: this.me.y }, {
      onState: list => {
        for (const p of list) if (p.id !== S.me.id) this.upsertOther(p);
      },
      onLeave: id => { const o = this.others.get(id); if (o) { o.spr.destroy(); o.label.destroy(); o.bub?.destroy(); this.others.delete(id); } },
      onMove: m => { const o = this.upsertOther(m); o.tx = m.x; o.ty = m.y; o.d = m.d; o.moving = m.m;
        if (Math.hypot(o.spr.x - m.x, o.spr.y - m.y) > 300) o.spr.setPosition(m.x, m.y); },
      onEmoji: e => { const o = this.others.get(e.id); if (o) this.bubble(o, e.e); },
      onJoin: () => { this.lastSent = null; },   // 새로 온 사람에게 내 지금 자리 한 번 보내기
    });
    addEventListener('beforeunload', () => this.room.leave());
    this.input.keyboard.on('keydown', e => { const i = '1234'.indexOf(e.key); if (i >= 0 && !modalOpen()) sendEmoji(EMOJI[i]); });
  }

  upsertOther(p) {
    let o = this.others.get(p.id);
    const ch = CHARS.includes(p.char) ? p.char : CHARS[0];
    if (!o) {
      const spr = this.add.sprite(p.x ?? 1130, p.y ?? 1200, 'c' + ch, 1).setOrigin(0.5, 1);
      const label = this.add.text(0, 0, '', { fontFamily: 'Pretendard', fontSize: '16px', fontStyle: '700', color: '#ffe0b0', stroke: '#1c0f08', strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(6000);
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

  // 작품 있는 노트북은 화면이 켜짐, 빈 자리는 어둡게
  refreshLaptops() {
    this.laptops.forEach((l, i) => { l.base = workAt(i) ? 0xffffff : 0x5a4a44; l.setTint(l.base); });
    this.near = undefined;
  }
  setChar(c) {
    this.myChar = c; this.me.setTexture('c' + c, { down: 1, left: 5, right: 9, up: 13 }[this.dir]);
    this.room?.retrack?.({ id: S.me.id, nick: S.me.nickname, char: c, x: this.me.x, y: this.me.y });
  }

  syncOthers(dt) {
    // 내 위치: 움직이는 동안만 초당 4번, 멈추면 한 번
    const moving = this.me.anims.isPlaying, now = this.time.now;
    const m = { id: S.me.id, nick: S.me.nickname, char: this.myChar, x: Math.round(this.me.x), y: Math.round(this.me.y), d: this.dir, m: moving };
    const changed = !this.lastSent || this.lastSent.m !== moving || (moving && now - this.sentAt > 250);
    if (changed && (moving || !this.lastSent || this.lastSent.x !== m.x || this.lastSent.y !== m.y || this.lastSent.m)) {
      this.room.move(m); this.sentAt = now; this.lastSent = m;
    }
    // 다른 사람: 받은 자리 쪽으로 부드럽게. 가까운 20명만 그림 (느린 기기)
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
    return 'glow';
  }

  blocked(x, y) {
    if (x < 20 || x > W - 20 || y > H - 4) return true;
    return this.block.some(([bx, by, bw, bh]) => x > bx && x < bx + bw && y > by && y < by + bh);
  }

  update(_, dtMs) {
    const dt = dtMs / 1000, k = this.keys;
    if (modalOpen()) { this.me.anims.stop(); return; }   // 창이 떠 있으면 안 걸음 (글 쓰다 WASD가 먹지 않게)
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

    // 가까운 노트북
    let best = null, bd = NEAR;
    this.laptops.forEach((l, i) => { const d = Phaser.Math.Distance.Between(l.spot.x, l.spot.y, this.me.x, this.me.y); if (d < bd) { bd = d; best = i; } });
    if (best !== this.near) {
      this.near = best;
      this.laptops.forEach((l, i) => l.setTint(i === best ? 0xfff0b0 : l.base));
      const tip = document.getElementById('tip');
      tip.classList.toggle('hidden', best == null);
      const how = TOUCH ? '노트북을 눌러요' : '노트북을 누르거나 E';
      if (best != null) tip.textContent = workAt(best) ? `${workAt(best).title} — ${how}` : `빈 자리 — ${how}`;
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


// ── 작품 창
function heartBox(w) {
  const vs = S.me.vote_state, used = (S.me.hearts || []).length, on = (S.me.hearts || []).includes(w.id);
  if (w.mine) return `<div class="note">내 작품이에요 (내 작품엔 하트를 못 눌러요)</div>`;
  if (vs === 'before') return `<div class="note">❤️ 하트는 투표가 열리면 누를 수 있어요</div>`;
  if (vs === 'closed') return `<div class="note">투표가 끝났어요</div>`;
  return `<button class="px heart ${on ? 'on' : ''}" data-act="heart">${on ? '❤️ 하트 누름 · 다시 누르면 빼기' : '🤍 하트 누르기'}</button>
    <span class="note">남은 하트 ${2 - used}/2</span>`;
}
function openWork(i) {
  const w = workAt(i);
  if (!w) {
    const b = showModal(`<h2>빈 자리</h2><p class="note">아직 아무도 안 앉은 노트북이에요.</p><button class="px" data-act="up">여기에 내 작품 올리기</button>`);
    b.querySelector('[data-act=up]').onclick = () => openUpload();
    return;
  }
  const b = showModal(`<h2>${esc(w.title)}</h2><p>${esc(w.summary)}</p>
    <div class="frame"><iframe src="${esc(w.url)}" loading="lazy" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals" referrerpolicy="no-referrer"></iframe></div>
    <div class="row"><a class="px btn" href="${esc(w.url)}" target="_blank" rel="noopener">새 창으로 열기 ↗</a>${heartBox(w)}</div>
    ${w.story ? `<details><summary>만든 이야기</summary><p class="story">${esc(w.story)}</p></details>` : ''}
    ${w.mine ? `<div class="row"><button class="px" data-act="edit">고치기</button><button class="px" data-act="del">내리기</button></div>` : ''}
    <p class="note small">화면이 안 뜨면 그 사이트가 퍼가기를 막은 거예요 — "새 창으로 열기"를 눌러 주세요.</p>`, { wide: true });
  const h = b.querySelector('[data-act=heart]');
  if (h) h.onclick = async () => { try { S.me = await net.toggleHeart(w.id); openWork(i); } catch (e) { alert(e.message); } };
  b.querySelector('[data-act=edit]')?.addEventListener('click', () => openUpload(w));
  b.querySelector('[data-act=del]')?.addEventListener('click', async () => {
    if (!confirm('이 작품을 내릴까요?')) return;
    await net.deleteWork(w.id); await reloadWorks(); hideModal();
  });
}

// ── 작품 올리기·고치기
function openUpload(w = null) {
  const b = showModal(`<h2>${w ? '작품 고치기' : '내 작품 올리기'}</h2>` + form([
    { name: 'url', label: '주소', placeholder: 'https://…', value: w?.url, required: true, inputmode: 'url' },
    { name: 'title', label: '제목', value: w?.title, required: true, max: 40 },
    { name: 'summary', label: '한 줄 소개', value: w?.summary, max: 80 },
    { name: 'story', label: '만든 이야기 (어떤 프롬프트로, 얼마나 걸렸는지)', type: 'textarea', value: w?.story, max: 800 },
  ], w ? '고치기' : '올리기'));
  bindForm(b, async v => {
    v.url = v.url.trim(); if (!/^https?:\/\//i.test(v.url)) v.url = 'https://' + v.url;
    await net.saveWork({ ...v, id: w?.id });
    await reloadWorks();
    showModal(`<h2>${w ? '고쳤어요' : '올렸어요!'}</h2><p>카페 노트북 하나에 내 작품이 켜졌어요. 누가 만들었는지는 마감 때까지 비밀이에요.</p>`);
  });
}

// ── 목록으로 보기 (바쁜 사람·투표만 할 사람용)
function openList() {
  const b = showModal(`<h2>작품 목록 <span class="note">${S.works.length}개</span></h2>
    ${S.works.length ? `<div class="list">${S.works.map((w, i) => `<div class="item" data-i="${i}">
      <div class="thumb">${w.thumb_url ? `<img src="${esc(w.thumb_url)}" alt="">` : esc(w.title)}</div>
      <b>${esc(w.title)}</b>${(S.me.hearts || []).includes(w.id) ? ' ❤️' : ''}${w.mine ? ' <span class="note">· 내 작품</span>' : ''}
      <div class="note">${esc(w.summary)}</div></div>`).join('')}</div>` : '<p class="note">아직 올라온 작품이 없어요. 첫 번째로 올려 보세요!</p>'}`, { wide: true });
  b.querySelectorAll('.item').forEach(el => el.onclick = () => openWork(+el.dataset.i));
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
document.getElementById('btn-upload').onclick = () => openUpload();
document.getElementById('btn-me').onclick = openMe;
document.getElementById('emoji').innerHTML = EMOJI.map((e, i) => `<button class="px" data-e="${i}" title="${i + 1}">${e}</button>`).join('');
document.getElementById('emoji').onclick = ev => { const b = ev.target.closest('[data-e]'); if (b) sendEmoji(EMOJI[+b.dataset.e]); };

// ── 입장 → 게임 시작
function entry() {
  return new Promise(resolve => {
    const b = showModal(`<h1 class="logo">방과후 작업실 카페</h1>
      <p>선생님들이 만든 웹앱이 노트북마다 켜져 있어요. 걸어 다니며 구경하고, 마음에 드는 작품에 하트를 눌러 주세요.</p>` + form([
      { name: 'real', label: '실명 (관리자만 봐요)', required: true, max: 20 },
      { name: 'nick', label: '별명 (머리 위에 보여요)', required: true, max: 12 },
      { name: 'pin', label: '숫자 4자리 (다른 기기로 들어올 때 써요)', type: 'password', inputmode: 'numeric', required: true, max: 4 },
    ], '들어가기') + (net.ONLINE ? '' : '<p class="note small">연습 모드 — 서버에 아직 연결 안 됨. 이 기기에만 저장돼요.</p>'), { closable: false });
    bindForm(b, async v => {
      const char = CHARS[Math.floor(Math.random() * CHARS.length)];   // 처음엔 무작위 (12/17)
      const me = await net.join(v.real, v.nick, v.pin, char);
      hideModal(); resolve(me);
    });
  });
}

(async () => {
  S.me = await net.start();
  if (!S.me) S.me = await entry();
  S.works = await net.listWorks();
  window.__game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', width: VIEW_W, height: VIEW_H, backgroundColor: '#120b07',
    pixelArt: true, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: Cafe,
  });
})().catch(e => showModal(`<h2>잠깐 문제가 생겼어요</h2><p>${esc(e.message)}</p><button class="px" onclick="location.reload()">다시 시도</button>`, { closable: false }));
