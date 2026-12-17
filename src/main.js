// 방과후 작업실 카페 — 첫 판 (맵·걷기·노트북=작품·목록). 서버(Supabase)는 아직 없음.
import Phaser from 'phaser';

const W = 1280, H = 800;          // 게임 좌표 (2배 해상도 그림, 타일 64)
const SPEED = 200;                // 걷기 px/초
const NEAR = 80;                  // 노트북이 놓인 테이블 앞 가장자리에서 이만큼 안이면 안내

// 자리 배치: [그림, x, y(발 위치)]. 노트북은 작품 칸.
const PROPS = [
  ['rug_round', 250, 400, 1.3], ['rug_rect', 640, 560, 2.2],
  ['bookshelf', 110, 300], ['plant', 30, 330], ['sofa', 260, 360],
  ['counter', 980, 330], ['cake', 1180, 330], ['plant', 1250, 360],
  ['table4', 640, 560], ['chair', 540, 470], ['chair', 740, 470],
  ['table2', 200, 640], ['chair', 110, 640],
  ['table_round', 1060, 600], ['chair', 970, 610], ['chair', 1150, 610],
  ['plant', 40, 790], ['plant', 1240, 790], ['bookshelf', 420, 300],
];
const LAPTOPS = [  // [x, y, 앞/뒤, 올려진 테이블 y]  — 앞 = 화면이 우리 쪽. 테이블보다 위에 그림
  [590, 482, 'back', 560], [690, 482, 'back', 560], [590, 520, 'front', 560], [690, 520, 'front', 560],
  [200, 590, 'front', 640], [1060, 556, 'front', 600],
];
const LAMPS = [[640, 470, 560], [1100, 548, 600]];
// 부딪히는 곳 (x, y, w, h)
const BLOCK = [[0, 0, W, 230], [544, 470, 192, 90], [152, 560, 96, 80], [1012, 520, 96, 80],
  [40, 210, 140, 90], [350, 210, 140, 90], [180, 300, 160, 60], [850, 250, 430, 80]];

// 가짜 작품 (Supabase 붙이기 전)
const WORKS = LAPTOPS.map((_, i) => ({ id: i + 1, title: `작품 ${i + 1}`, desc: '한 줄 소개가 여기에 들어가요', url: '' }));

class Cafe extends Phaser.Scene {
  preload() {
    const names = ['table4', 'table2', 'table_round', 'laptop_front', 'laptop_back', 'lamp', 'sofa', 'chair',
      'plant', 'bookshelf', 'mug', 'floor', 'wall_window', 'wall_plain', 'pendant', 'counter', 'cake', 'rug_rect', 'rug_round'];
    names.forEach(n => this.load.image(n, `assets/${n}.png`));
    this.load.spritesheet('char1', 'assets/char1.png', { frameWidth: 64, frameHeight: 102 });
  }

  create() {
    // 바닥: 128px 타일 반복
    this.add.tileSprite(0, 0, W, H, 'floor').setOrigin(0);
    // 벽: 창문·민벽 번갈아
    for (let x = 0, i = 0; x < W; i++) {
      const k = i % 3 === 2 ? 'wall_plain' : 'wall_window';
      const img = this.add.image(x, 0, k).setOrigin(0).setDisplaySize(k === 'wall_plain' ? 160 : 192, 230);
      x += img.displayWidth;
    }
    for (let x = 160; x < W; x += 320) this.add.image(x, 0, 'pendant').setOrigin(0.5, 0).setDepth(2000);

    for (const [k, x, y, s] of PROPS) {
      const img = this.add.image(x, y, k).setOrigin(0.5, 1);
      if (s) img.setScale(s);
      img.setDepth(k.startsWith('rug') ? 1 : y);
    }
    this.laptops = LAPTOPS.map(([x, y, side, ty], i) => {
      const img = this.add.image(x, y, side === 'front' ? 'laptop_front' : 'laptop_back').setOrigin(0.5, 1).setDepth(ty + 2)
        .setInteractive({ useHandCursor: true });
      img.on('pointerdown', (p, lx, ly, e) => { e.stopPropagation(); this.openWork(i); });
      img.spot = { x, y: side === 'front' ? ty + 30 : ty - 115 };  // 서서 보는 자리 (뒷모습 노트북은 테이블 뒤쪽에서)
      return img;
    });
    for (const [x, y, ty] of LAMPS) this.add.image(x, y, 'lamp').setOrigin(0.5, 1).setDepth(ty + 3);
    this.add.image(735, 515, 'mug').setOrigin(0.5, 1).setDepth(563);

    // 밤 조명: 화면을 살짝 어둡게 + 램프 둘레 주황빛
    this.add.rectangle(0, 0, W, H, 0x0a0614, 0.28).setOrigin(0).setDepth(5000);
    const glow = this.makeGlow();
    for (const [x, y] of [...LAMPS, [160, 60], [480, 60], [800, 60], [1120, 60]])
      this.add.image(x, y - 30, glow).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55).setDepth(5001).setScale(1.4);

    // 앉아서 작업하는 NPC
    this.add.sprite(110, 640, 'char1', 18).setOrigin(0.5, 1).setDepth(640);

    // 나
    ['down', 'left', 'right', 'up'].forEach((d, r) =>
      this.anims.create({ key: d, frames: this.anims.generateFrameNumbers('char1', { start: r * 4, end: r * 4 + 3 }), frameRate: 8, repeat: -1 }));
    this.me = this.add.sprite(640, 740, 'char1', 1).setOrigin(0.5, 1);
    this.dir = 'down';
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
    return BLOCK.some(([bx, by, bw, bh]) => x > bx && x < bx + bw && y > by && y < by + bh);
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
  type: Phaser.AUTO, parent: 'game', width: W, height: H, backgroundColor: '#120b07',
  pixelArt: true, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: Cafe,
});
