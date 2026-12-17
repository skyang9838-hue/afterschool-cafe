// 방과후 작업실 카페 — 첫 판 (큰 맵·걷기·노트북=작품·목록). 서버(Supabase)는 아직 없음.
import Phaser from 'phaser';
import { W, H, WALL_H, buildMap, footBlocks } from './map.js';

const VIEW_W = 1280, VIEW_H = 800;  // 화면에 보이는 크기 (게임 좌표)
const SPEED = 220;                  // 걷기 px/초
const NEAR = 80;                    // 노트북 서서 보는 자리에서 이만큼 안이면 안내
const CHARS = ['01', '02', '04', '05', '06', '07', '08', '10', '11', '12', '13', '14', '15'];  // 손님 캐릭터 (16 = 카운터 직원)
const STAFF = '16';

const MAP = buildMap();
// 가짜 작품 (Supabase 붙이기 전)
const WORKS = MAP.laptops.map((_, i) => ({ id: i + 1, title: `작품 ${i + 1}`, desc: '한 줄 소개가 여기에 들어가요', url: '' }));

class Cafe extends Phaser.Scene {
  preload() {
    const names = ['table4', 'table2', 'table_round', 'laptop_front', 'laptop_back', 'lamp', 'sofa', 'chair',
      'plant', 'bookshelf', 'mug', 'floor', 'wall_window', 'wall_plain', 'pendant', 'counter', 'cake', 'rug_rect', 'rug_round'];
    names.forEach(n => this.load.image(n, `assets/${n}.png`));
    // 내 캐릭터: 처음엔 무작위 (12/17 프로브)
    this.myChar = CHARS[Math.floor(Math.random() * CHARS.length)];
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
      img.on('pointerdown', () => this.openWork(i));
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

    // 나
    const key = 'c' + this.myChar;
    ['down', 'left', 'right', 'up'].forEach((d, r) =>
      this.anims.create({ key: d, frames: this.anims.generateFrameNumbers(key, { start: r * 4, end: r * 4 + 3 }), frameRate: 8, repeat: -1 }));
    this.me = this.add.sprite(1130, 1200, key, 1).setOrigin(0.5, 1);
    this.dir = 'up';
    this.name = this.add.text(0, 0, '나', { fontFamily: 'Pretendard', fontSize: '18px', fontStyle: '700', color: '#fff3dd', stroke: '#1c0f08', strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(6000);

    // 화면이 나를 따라감 (맵이 화면보다 커지면 효과가 남)
    this.cameras.main.setBounds(0, 0, W, H).startFollow(this.me, true, 0.15, 0.15);
    this.keys = this.input.keyboard.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D,E,SPACE');
    this.input.keyboard.on('keydown', e => { if ((e.key === 'e' || e.key === ' ') && this.near != null) this.openWork(this.near); });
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
      this.me.anims.play(this.dir, true);
    } else {
      this.me.anims.stop();
      this.me.setFrame({ down: 1, left: 5, right: 9, up: 13 }[this.dir]);
    }
    this.me.setDepth(this.me.y);
    this.name.setPosition(this.me.x, this.me.y - 104);

    // 가까운 노트북
    let best = null, bd = NEAR;
    this.laptops.forEach((l, i) => { const d = Phaser.Math.Distance.Between(l.spot.x, l.spot.y, this.me.x, this.me.y); if (d < bd) { bd = d; best = i; } });
    if (best !== this.near) {
      this.near = best;
      this.laptops.forEach((l, i) => l.setTint(i === best ? 0xfff0b0 : 0xffffff));
      const tip = document.getElementById('tip');
      tip.classList.toggle('hidden', best == null);
      if (best != null) tip.textContent = `${WORKS[best].title} — ${TOUCH ? '노트북을 눌러요' : '노트북을 누르거나 E'}`;
    }
  }

  openWork(i) {
    const w = WORKS[i];
    showModal(`<h2>${w.title}</h2><p>${w.desc}</p><div class="thumb" style="height:300px">작품 화면 (올라오면 여기에 실제 작품이 떠요)</div>
      <p style="margin-top:14px">❤️ 하트는 투표가 열리면 누를 수 있어요 · 남은 하트 2/2</p>`);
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

function showModal(html) {
  const m = document.getElementById('modal');
  m.querySelector('.body').innerHTML = html;
  m.classList.remove('hidden');
}
document.querySelector('#modal .close').onclick = () => document.getElementById('modal').classList.add('hidden');
document.getElementById('modal').onclick = e => { if (e.target.id === 'modal') e.target.classList.add('hidden'); };
document.getElementById('btn-list').onclick = () => showModal(`<h2>작품 목록</h2><div class="list">${WORKS.map(w =>
  `<div class="item"><div class="thumb">썸네일</div><b>${w.title}</b><div style="font-size:13px;color:#c9a882">${w.desc}</div></div>`).join('')}</div>`);
document.getElementById('btn-upload').onclick = () => showModal(`<h2>내 작품 올리기</h2><p>주소·제목·한 줄 소개·만든 이야기를 넣는 곳 (다음 단계에서 붙여요)</p>`);

window.__game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: VIEW_W, height: VIEW_H, backgroundColor: '#120b07',
  pixelArt: true, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: Cafe,
});
