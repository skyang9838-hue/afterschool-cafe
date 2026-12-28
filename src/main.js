// 방과후 작업실 카페 — 큰 테이블·걷기/달리기/점프·앉기·말 걸기·채팅·미니맵·노트북=작품·하트·같이 보이기
import { enterSound } from './sound.js';
import Phaser from 'phaser';
import { W, WALL_H, LONG_W, TX, buildMap, footBlocks, tablesFor } from './map.js';
import * as net from './net.js';
import { startWho, setPeople, setMe, gotDm } from './who.js';
import { esc, showModal, hideModal, modalOpen, form, bindForm } from './ui.js';

const ZOOM = 1.25;                  // 12/18 사용자: 1.5배는 너무 큼 → 예전(1배)과의 중간
const SPEED = 220, RUN = 1.35;      // 걷기 px/초, 달리기 배수 (Shift · 폰은 조이스틱 끝까지). 12/18 1.7은 너무 빠름
const JUMP_V = 430, GRAV = 1500;    // 점프 (스페이스, 한 번만 — 12/18 더블 점프 뺌)
const SIT = 16;                     // 캐릭터 시트에서 앉은 그림 칸
const CHARS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '18'];  // 손님 캐릭터 (16·17 = 카운터 직원)
const STAFF = '16';
const NPC_CHARS = ['05', '11', '13'];
// NPC 대사 (12/18: 두 마디 + 그 뒤로는 마무리 한 마디만. 멀리 갔다 오면 처음부터). 초안 — 사용자 확인 전
const NPC_LINES = [   // 큰 테이블 NPC 3명
  ['버튼 하나 옮기는 데 벌써 세 시간째예요…', "AI한테 '아까 그거 말고'만 열 번 했어요.", '(다시 타자에 집중한다)'],
  ["애들이 눌러 보더니 '선생님 이거 게임이에요?' 하더라고요.", '배포 버튼 누를 때가 제일 떨려요.', '(화면을 보며 고개를 끄덕인다)'],
  ['저는 우리 반 급식 알려 주는 앱 만드는 중이에요.', '커피 세 잔째… 그래도 돌아가니까 기분 좋네요.', '(커피를 홀짝인다)'],
];
const GUEST_LINES = [   // 소파·2인석 손님 (접속마다 무작위로 붙음)
  ['오늘은 구경만 하러 왔어요.', '노트북마다 다 선생님들 작품이래요. 신기하죠?', '(창밖을 바라본다)'],
  ['저 책장에 클로드 코드 책이 있더라고요.', 'E 누르면 펼쳐져요. 꿀팁이 꽤 있어요.', '(책장을 힐끔 본다)'],
  ['저도 다음엔 하나 올려 보려고요.', '카운터에 가면 올릴 수 있대요.', '(메모를 끄적인다)'],
  ['하트는 두 개뿐이라 아껴 쓰는 중이에요.', '벌써 마음에 드는 게 세 개라 고민이에요.', '(고민에 빠진다)'],
];
// 책장 = 클로드 코드 책 (12/18 사용자: 자주 쓰는 기능·바이브코딩 꿀팁)
const BOOKS = [
  { t: "클로드의 기억 노트 CLAUDE.md", l: ["프로젝트 폴더에 CLAUDE.md를 두면 대화를 시작할 때 자동으로 읽어요.", "/init을 치면 이 폴더에 맞는 기본 초안을 만들어 줘요.", "\"6학년이 쓰니까 글씨는 크게\"처럼 규칙을 적어 두면 편해요.", "\"이거 CLAUDE.md에 추가해 줘\"라고 하면 바로 적어 줘요."] },
  { t: "계획 먼저, 코딩은 나중에", l: ["Shift+Tab을 누르면 계획 모드로 바뀌어요. 여러 번 눌러 맞추면 돼요.", "계획 모드에서는 파일을 읽고 계획만 세워요. 고치지는 않아요.", "계획이 괜찮으면 승인하고, 그다음부터 만들어요.", "큰 기능일수록 계획부터 보면 덜 헤매요."] },
  { t: "잘못 가면 되돌리기", l: ["입력창이 비어 있을 때 Esc를 두 번 누르면 되돌리기 메뉴가 열려요.", "대화만, 코드만, 둘 다 골라서 되돌릴 수 있어요.", "명령어로 바뀐 파일은 안 돌아가요. 잘 된 날은 git 커밋!", "메뉴가 안 열리면 /rewind를 치면 돼요."] },
  { t: "백 마디보다 화면 한 장", l: ["화면 캡처를 복사한 뒤 Windows에서는 Alt+V로 붙여넣어요.", "캡처 파일을 창에 끌어다 놓아도 그림을 볼 수 있어요.", "\"이 버튼이 겹쳐 보여\" + 사진이 말만 하는 것보다 빨라요.", "에러 메시지는 요약하지 말고 통째로 붙여넣어요."] },
  { t: "자주 쓰는 슬래시 명령 네 개", l: ["/clear — 새 주제를 시작할 때 대화를 비워요. 기억 노트는 그대로.", "/compact — 대화가 길어지면 요약해서 자리를 비워요.", "/resume — 지난 대화를 골라서 다시 불러와요.", "/model — 쓸 모델을 바꿔요. Windows에서는 Alt+P로도 돼요."] },
  { t: "한 번에 하나씩", l: ["\"게임 전체 만들어 줘\"보다 \"시작 화면부터\"가 잘 돼요.", "하나 만들면 직접 눌러 보고 다음으로 넘어가요.", "마음에 안 들면 무엇이 어떻게 다른지 구체적으로 말해요.", "큰 일은 /plan으로 계획부터 받아 보세요."] },
  { t: "파일 콕 집기와 바로 실행", l: ["@파일이름을 쓰면 그 파일을 콕 집어 대화에 넣어요.", "맨 앞에 !를 붙이면 명령을 바로 실행하고 결과를 대화에 넣어요.", "방향키 ↑로 아까 보낸 말을 다시 불러와요.", "아주 큰 파일은 일부만 들어갈 수 있어요."] },
  { t: "만든 걸 세상에 내보내기", l: ["\"GitHub에 올리고 GitHub Pages로 배포해 줘\"라고 해 보세요.", "처음 한 번은 GitHub 로그인과 연결이 필요해요.", "주소를 나눠 주기 전에 학생 개인정보가 없는지 봐요.", "비밀번호와 API 키는 공개 저장소에 절대 올리지 않아요."] },
  { t: "알아 두면 좋은 단축키", l: ["Esc 한 번 — 클로드가 하던 일을 멈춰요. 방향이 틀렸을 때!", "Shift+Tab — 모드를 바꿔요 (계획 모드 등).", "↑ — 아까 보낸 말을 다시 불러와요.", "Alt+V — 복사한 화면 캡처를 붙여넣어요 (Windows)."] },
];   // 12/18 클로드 코드 공식 문서와 대조함 (8권 Pages는 이 프로젝트 실제 배포 흐름)
// 책장마다 다른 3권 (12/18 사용자)
const SHELVES = [
  { name: '처음 잘 시작하기', books: [0, 1, 5] },
  { name: '막혔을 때', books: [2, 3, 8] },
  { name: '더 편하게 · 내보내기', books: [4, 6, 7] },
];
const STAFF_LINE = {
  before: '만든 웹앱 주소를 주시면 노트북 하나에 켜 드려요. 하트 투표는 열리면 누를 수 있어요.',
  open: '지금 투표 중이에요! 노트북을 둘러보고 마음에 드는 작품 2개에 하트를 눌러 주세요.',
  closed: '투표가 끝났어요. 와 주셔서 고마워요!',
};
// 벽 액자 (12/18 프로브: 로고 대신 떠올리게 하는 픽셀 그림 + 이름 팻말, E → 한 줄 소개)
const FRAMES = [
  { k: 'frame_claude', x: 464, name: '클로드', who: 'Anthropic', l: '긴 글을 잘 읽고 코딩에 강해요. 이 카페도 클로드 코드로 만들었어요.' },
  { k: 'frame_gpt', x: 1008, name: 'ChatGPT', who: 'OpenAI', l: '가장 많은 사람이 쓰는 대화형 AI예요. 그림·음성도 다뤄요.' },
  { k: 'frame_gemini', x: 1552, name: '제미나이', who: 'Google', l: '구글 문서·지메일·유튜브 같은 구글 서비스와 잘 이어져요.' },
];
const FRAME_Y = 118;
const rnd = a => a[Math.floor(Math.random() * a.length)];
function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const FACE = { down: 1, left: 5, right: 9, up: 13 };
// 12/18 대각선 걷기: 시트 6줄째 = 왼쪽-아래(dl), 7줄째 = 왼쪽-위(ul). 오른쪽은 뒤집어서. 그림이 없는 캐릭터는 옆모습으로
const DIAG_ROW = { dl: 5, ul: 6 };
let SCENE = null;
const hasDiag = c => SCENE?.textures.get('c' + c).frameTotal > 28;
function look(c, d) {   // → [애니 이름, 서 있는 칸, 뒤집기]
  if (/^[du][lr]$/.test(d)) {   // 'up'도 두 글자라 길이로 보면 안 됨
    const flip = d[1] === 'r', base = d[0] + 'l';
    if (hasDiag(c)) return [`${c}-${base}`, DIAG_ROW[base] * 4 + 1, flip];
    d = flip ? 'right' : 'left';
  }
  if (!FACE[d]) d = 'down';
  return [`${c}-${d}`, FACE[d], false];
}
function walk(spr, c, d) { const [k, , f] = look(c, d); spr.setFlipX(f); spr.anims.play(k, true); }
function face(spr, c, d) { const [, fr, f] = look(c, d); spr.anims.stop(); spr.setFlipX(f); spr.setFrame(fr); }
function sitPose(spr) { spr.anims.stop(); spr.setFlipX(false); spr.setFrame(SIT); }
const FONT = 'Galmuri11, Pretendard, sans-serif';   // 12/18 갈무리 (픽셀 글꼴)

let MAP = buildMap(2);
// 상태. order = 이번 접속에서 정한 작품 순서(무작위, 사람마다·접속마다 다름). order[k]번째 작품이 자리 k에 앉음
const S = { me: null, works: [], order: [] };
const byId = id => S.works.find(w => w.id === id) || null;
function syncOrder() {   // 있던 작품은 자리 유지, 사라진 건 빼고, 새 작품은 무작위로 뒤에 붙임
  const ids = new Set(S.works.map(w => w.id));
  S.order = S.order.filter(id => ids.has(id));
  S.order.push(...shuffle(S.works.map(w => w.id).filter(id => !S.order.includes(id))));
}
function parseStory(s) {
  if (!s) return {};
  try { const o = JSON.parse(s); if (o && typeof o === 'object') return o; } catch {}
  return { why: s };   // 예전 글 한 칸
}

// ── 키보드: 키 위치(e.code)로 읽는다 → 한글 입력 상태·대문자에서도 됨 (12/18 E가 안 먹던 원인)
const down = new Set();
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
addEventListener('keydown', e => {
  if (typing()) return;
  down.add(e.code);
  const sc = window.__scene; if (!sc || modalOpen()) return;
  if (e.repeat) return;
  if (e.code === 'KeyE') sc.interact();
  else if (e.code === 'Space') { e.preventDefault(); sc.jump(); }
  else if (e.code === 'Enter') { e.preventDefault(); openChat(); }
});
addEventListener('keyup', e => down.delete(e.code));
addEventListener('blur', () => down.clear());
const key = (...c) => c.some(k => down.has(k));

class Cafe extends Phaser.Scene {
  preload() {
    this.load.setCORS('anonymous');
    const names = ['table4', 'table2', 'table_round', 'table_long', 'laptop_front', 'laptop_back', 'lamp', 'sofa', 'chair',
      'plant', 'bookshelf', 'mug', 'floor', 'wall_window', 'wall_plain', 'pendant', 'counter', 'cake', 'rug_rect', 'rug_round'];
    names.forEach(n => this.load.image(n, `assets/${n}.png`));
    FRAMES.forEach(f => this.load.image(f.k, `assets/${f.k}.png`));
    [...CHARS, STAFF].forEach(c => this.load.spritesheet('c' + c, `assets/chars/${c}.webp`, { frameWidth: 64, frameHeight: 102 }));
  }

  create() {
    MAP = buildMap(tablesFor(S.works.length), this.textures.exists('table_long'));
    const { H } = MAP;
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
      if (k === 'table_long') img.setDisplaySize(LONG_W, img.height * LONG_W / img.width);
      else if (s) img.setScale(s);
      img.setDepth(d ?? y);
    }
    for (const f of FRAMES) if (this.textures.exists(f.k)) {
      this.add.image(f.x, FRAME_Y, f.k).setDepth(3);
      this.add.text(f.x, FRAME_Y + this.textures.get(f.k).getSourceImage().height / 2 + 6, f.name, { fontFamily: FONT, fontSize: '13px', color: '#1c0f08',
        backgroundColor: '#d9a35a', padding: { x: 6, y: 2 }, resolution: 2 }).setOrigin(0.5, 0).setDepth(4);
    }
    for (const [x, y, ty] of MAP.lamps) this.add.image(x, y, 'lamp').setOrigin(0.5, 1).setDepth(ty + 3);
    this.block = [...MAP.block, ...footBlocks(this, MAP.props)];

    this.add.rectangle(0, 0, W, H, 0x0a0614, 0.28).setOrigin(0).setDepth(5000);
    for (const [x, y] of MAP.glows)
      this.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setDepth(5001).setScale(1.5);

    for (const c of [...CHARS, STAFF]) ['down', 'left', 'right', 'up'].forEach((d, r) => {
      if (!this.anims.exists(`${c}-${d}`))
        this.anims.create({ key: `${c}-${d}`, frames: this.anims.generateFrameNumbers('c' + c, { start: r * 4, end: r * 4 + 3 }), frameRate: 8, repeat: -1 });
    });
    SCENE = this;
    for (const c of CHARS) if (hasDiag(c)) Object.entries(DIAG_ROW).forEach(([d, r]) => {
      if (!this.anims.exists(`${c}-${d}`))
        this.anims.create({ key: `${c}-${d}`, frames: this.anims.generateFrameNumbers('c' + c, { start: r * 4, end: r * 4 + 3 }), frameRate: 8, repeat: -1 });
    });
    const label = (t, color = '#fff3dd') => this.add.text(0, 0, t, { fontFamily: FONT, fontSize: '17px', fontStyle: '700', color, stroke: '#1c0f08', strokeThickness: 4, resolution: 2 }).setOrigin(0.5, 1).setDepth(6000);

    // 카운터 직원 + 머리 위 "작품 올리기" 표시 (12/18: 여기서 올림)
    const st = MAP.staff;
    this.staff = { spr: this.add.sprite(st.x, st.y, 'c' + STAFF, 1).setOrigin(0.5, 1).setDepth(st.y), offY: 130 };
    this.upSign = this.add.text(st.x, st.y - 106, '☕ 주문 · 작품 올리기', { fontFamily: FONT, fontSize: '16px', fontStyle: '700', color: '#1c0f08',
      backgroundColor: '#ffcf6b', padding: { x: 8, y: 5 }, resolution: 2 }).setOrigin(0.5, 1).setDepth(7001);
    this.tweens.add({ targets: this.upSign, y: '-=8', yoyo: true, repeat: -1, duration: 600, ease: 'Sine.inOut' });

    this.guests = null; this.tagHidden = null;   // scene.restart 때 옛 것 버림
    // NPC: 첫 테이블 왼쪽에 모여 작업 (노트북 화면 빛, 살짝 들썩)
    this.npcs = MAP.npcs.map((n, i) => {
      const spr = this.add.sprite(n.x, n.y, 'c' + NPC_CHARS[i % NPC_CHARS.length], SIT).setOrigin(0.5, 1).setDepth(n.d);
      this.add.image(n.x, n.ty - 78, 'laptop_back').setOrigin(0.5, 1).setDepth(n.ty + 2);
      this.tweens.add({ targets: spr, y: n.y - 2, yoyo: true, repeat: -1, duration: 260 + i * 70, delay: i * 150, hold: 120 });
      return { spr, lines: NPC_LINES[i % NPC_LINES.length], t: 0, offY: 100, x: n.x, y: n.y };
    });

    this.myChar = CHARS.includes(S.me.char) ? S.me.char : CHARS[0];
    this.pos = { x: TX, y: MAP.H - 90 }; this.z = 0; this.vz = 0; this.jumps = 0; this.sitting = null;
    this.shadow = this.add.ellipse(0, 0, 40, 12, 0x000000, 0.35).setDepth(2).setVisible(false);
    this.me = this.add.sprite(this.pos.x, this.pos.y, 'c' + this.myChar, 1).setOrigin(0.5, 1);
    this.dir = 'up';
    this.name = label(S.me.nickname);
    this.mine = { spr: this.me, offY: 100 };

    // 화면: 창 크기 그대로 꽉 채우고 1.25배로 당겨서 따라감
    const cam = this.cameras.main;
    cam.setBounds(0, 0, W, H).startFollow(this.me, true, 0.15, 0.15);
    const fit = () => { const { width, height } = this.scale; cam.setZoom(Math.max(1, ZOOM * Math.min(width / 1280, height / 800))); };
    fit(); this.scale.on('resize', fit);

    this.seatLayer = [];   // 자리마다 놓은 것들 (다시 그릴 때 지움)
    this.thumbKeys = this.thumbKeys || new Map();
    this.makeCard();
    this.refreshLaptops();
    window.__scene = this;

    // 같이 보이기
    this.others = new Map();
    this.joinNet();
    if (!this.unloadHooked) { this.unloadHooked = true; addEventListener('beforeunload', () => window.__scene?.room?.leave()); }
    this.events.once('shutdown', () => this.room?.leave());
    this.mmAt = 0;
    this.time.addEvent({ delay: 260, loop: true, callback: () => {   // 작품 노트북 위로 반짝이가 올라감
      if (!this.sparkSpots?.length) return;
      const [x, y, ty] = rnd(this.sparkSpots);
      const t = this.add.text(x + (Math.random() * 30 - 15), y, '✦', { fontSize: '20px', color: '#ffe08a' }).setOrigin(0.5).setDepth(ty + 4);
      this.tweens.add({ targets: t, y: y - 34, alpha: 0, scale: 0.5, duration: 1100, onComplete: () => t.destroy() });
    } });
  }

  joinNet() {   // 처음 + 실명 넣다가 다른 기기의 나로 합쳐졌을 때 (id가 바뀜)
    this.sentAt = 0; this.lastSent = null;
    startWho({ id: S.me.id, nick: S.me.nickname, char: this.myChar }, { send: (to, t) => this.room.dm(to, t), notice: chatNotice });
    this.room = net.joinRoom({ ...S.me, x: this.pos.x, y: this.pos.y }, {
      onState: list => { setPeople(list); for (const p of list) if (p.id !== S.me.id) this.upsertOther(p); },
      onLeave: id => { const o = this.others.get(id); if (o) { o.spr.destroy(); o.label.destroy(); o.bub?.destroy(); o.lap?.destroy(); this.others.delete(id); } },
      onMove: m => { const o = this.upsertOther(m); o.tx = m.x; o.ty = m.y; o.d = m.d; o.moving = m.m; o.run = m.r; o.seat = m.s || null;
        if (Math.hypot(o.spr.x - m.x, o.spr.y - m.y) > 300) o.spr.setPosition(m.x, m.y); },
      onJump: j => { const o = this.others.get(j.id); if (o && o.z <= 0) o.vz = JUMP_V; },
      onChat: c => { const o = this.others.get(c.id); if (o) this.bubble(o, c.t); chatLog(c.nick, c.t); },
      onJoin: () => { this.lastSent = null; },
      onDm: gotDm,
    });
  }

  slotWork(k) { return byId(S.order[k]); }

  // 가까이 가면: 머리 위 제목 팻말(맵 안) + 화면 아래 썸네일 카드(HTML)
  makeCard() {
    this.sign = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: '#fff3dd',
      backgroundColor: '#3a2416', padding: { x: 8, y: 4 }, resolution: 2 }).setOrigin(0.5, 1).setDepth(7000).setVisible(false);
  }
  showCard(w, x, y) {
    const card = document.getElementById('peek');
    if (this.tagHidden) { this.tagHidden.setVisible(true); this.tagHidden = null; }
    if (w?._tag) { w._tag.setVisible(false); this.tagHidden = w._tag; y = w._tag.y; }
    if (!w) { this.sign.setVisible(false); card.classList.add('hidden'); return; }
    this.sign.setText(w.title.length > 20 ? w.title.slice(0, 19) + '…' : w.title).setPosition(x, y).setVisible(true);
    card.innerHTML = `${w.thumb_url ? `<img src="${esc(w.thumb_url)}" alt="">` : ''}<b>${esc(w.title)}</b>${w.summary ? `<span>${esc(w.summary)}</span>` : ''}`;
    card.classList.remove('hidden');
  }

  // 작품 수만큼만 노트북 + 말 걸기·앉기 지점 목록
  refreshLaptops() {
    if (tablesFor(S.works.length) !== MAP.tables) { this.scene.restart(); return; }   // 작품이 차서 테이블이 늘거나 줆
    this.tagHidden = null;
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
    this.inter = [];   // E로 할 수 있는 것: { kind, x, y, r, ... }
    this.sparkSpots = [];
    MAP.slots.forEach((s, k) => {
      const w = this.slotWork(k); if (!w) return;
      const lap = add(this.add.image(s.x, s.y, 'laptop_front').setOrigin(0.5, 1).setDepth(s.ty + 2).setInteractive({ useHandCursor: true }));
      lap.on('pointerdown', () => openWork(w.id));
      add(this.add.image(s.x, s.y - 28, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(0.32).setAlpha(0.55).setDepth(5002));
      const key = this.thumbKeys.get(w.thumb_url);
      if (key && this.textures.exists(key)) add(this.add.image(s.x, s.y - 28.5, key).setDisplaySize(26, 15).setDepth(s.ty + 3));
      // 12/18: 제출한 작품이 티 나게 — 바닥 빛 원 + 짧은 제목 팻말(앞 6글자, 가까이 가면 전체 팻말로 바뀜)
      const ring = add(this.add.ellipse(s.x, s.y + 4, 92, 30, 0xffc060, 0.3).setDepth(s.ty + 1).setBlendMode(Phaser.BlendModes.ADD));
      this.tweens.add({ targets: ring, alpha: { from: 0.35, to: 0.75 }, scaleX: { from: 0.9, to: 1.1 }, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.inOut' });
      add(this.add.image(s.x, s.ty + 18, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(0.55, 0.25).setAlpha(0.45).setDepth(5002));
      const short = w.title.length > 6 ? w.title.slice(0, 6) + '…' : w.title;
      w._tag = add(this.add.text(s.x, s.y - 44, short, { fontFamily: FONT, fontSize: '13px', color: '#ffe8b8', backgroundColor: '#2a1608d0',
        padding: { x: 5, y: 3 }, resolution: 2 }).setOrigin(0.5, 1).setDepth(6990));
      this.sparkSpots.push([s.x, s.y - 30, s.ty]);
      if (!s.seat) this.inter.push({ kind: 'work', w, x: s.x, y: s.ty + 30, r: 70, sx: s.x, sy: s.y - 40 });
      else s.work = w;
    });
    MAP.slots.forEach((s, k) => { if (s.seat && !this.slotWork(k)) s.work = null; });
    for (const seat of MAP.seats) {
      const w = seat.slot?.work || null;
      this.inter.push({ kind: 'seat', seat, w, x: seat.sx, y: seat.sy, r: 55, sx: seat.x, sy: seat.y - 104 });
    }
    // 소파·2인석 장식 손님 (빈자리 몇 개만)
    if (!this.guests) {   // 소파·2인석 손님 = 말 거는 NPC (한 번만 정함)
      const pool = shuffle(GUEST_LINES);
      this.guests = MAP.seats.filter(s => !s.slot).filter((_, i) => i % 3 === 1).map((s, i) => {
        s.deco = true;
        return { spr: this.add.sprite(s.x, s.y, 'c' + rnd(CHARS), SIT).setOrigin(0.5, 1).setDepth(s.d), lines: pool[i % pool.length], t: 0, offY: 100, x: s.x, y: s.sy };
      });
    }
    this.inter = this.inter.filter(it => !(it.kind === 'seat' && it.seat.deco));
    [...this.npcs, ...this.guests].forEach(n => this.inter.push({ kind: 'npc', n, x: n.x, y: n.y, r: 100 }));
    MAP.props.filter(p => p[0] === 'bookshelf').forEach(([, x, y], i) => this.inter.push({ kind: 'book', b: i, x, y: y + 30, r: 90 }));
    FRAMES.forEach((f, i) => { if (this.textures.exists(f.k)) this.inter.push({ kind: 'frame', i, x: f.x, y: WALL_H + 30, r: 80 }); });
    this.inter.push({ kind: 'staff', x: MAP.staff.x, y: MAP.counter.y + 30, r: 110 });   // 카운터 앞에서 주문
    this.near = undefined; this.showCard(null);
  }

  // ── 할 일 (E · 폰은 안내 띠를 누름)
  interact() {
    const it = this.near; if (!it || modalOpen()) return;
    if (it.kind === 'work') openWork(it.w.id);
    else if (it.kind === 'seat') { this.sit(it.seat); if (it.w) openWork(it.w.id); }
    else if (it.kind === 'npc') { const n = it.n; this.bubble(n, n.lines[Math.min(n.t, 2)], 4000); n.t++; }
    else if (it.kind === 'book') openBook(it.b, 0);
    else if (it.kind === 'staff') openStaff();
    else if (it.kind === 'frame') openFrame(it.i);
  }
  sit(seat) {
    this.sitting = seat; this.z = 0; this.vz = 0;
    sitPose(this.me);
    this.myLap?.destroy(); this.myLap = null;
    if (seat.slot && !seat.slot.work) this.myLap = this.openLap(seat.x, seat.slot.y, seat.slot.ty);   // 12/18: 앉으면 노트북이 펴짐
    this.sendMove(true);
  }
  openLap(x, y, ty) {
    const lap = this.add.image(x, y, 'laptop_back').setOrigin(0.5, 1).setDepth(ty + 2).setScale(1, 0.1);   // 내가 보는 노트북 = 남에겐 뒷면
    this.tweens.add({ targets: lap, scaleY: 1, duration: 280, ease: 'Back.out' });
    return lap;
  }
  stand() {
    const s = this.sitting; this.sitting = null;
    this.myLap?.destroy(); this.myLap = null;
    this.pos.x = s.sx; this.pos.y = s.sy;
    this.sendMove(true);
  }
  jump() {
    if (this.sitting) this.stand();
    if (this.z > 0) return;
    this.vz = JUMP_V;
    this.room.jump({ id: S.me.id });
  }
  say(t) { this.bubble(this.mine, t); this.room.chat({ id: S.me.id, nick: S.me.nickname, t }); chatLog(S.me.nickname, t, true); }

  setChar(c) {
    this.myChar = c; this.me.setTexture('c' + c); if (!this.sitting) face(this.me, c, this.dir); else sitPose(this.me);
    setMe({ id: S.me.id, nick: S.me.nickname, char: c });
    this.room?.retrack?.({ id: S.me.id, nick: S.me.nickname, char: c, x: this.pos.x, y: this.pos.y });
  }

  sendMove(force) {
    const now = this.time.now, moving = this.me.anims.isPlaying, s = this.sitting;
    const m = { id: S.me.id, nick: S.me.nickname, char: this.myChar, x: Math.round(this.pos.x), y: Math.round(this.pos.y), d: this.dir, m: moving,
      r: this.running ? 1 : 0, s: s ? [s.x, s.y, s.d, s.slot && !s.slot.work ? s.slot.y : 0, s.slot ? s.slot.ty : 0] : 0 };
    const L = this.lastSent;
    const changed = force || !L || L.m !== moving || (moving && now - this.sentAt > 250) || (!moving && (L.x !== m.x || L.y !== m.y));
    if (changed) { this.room.move(m); this.sentAt = now; this.lastSent = m; }
  }

  syncOthers(dt) {
    this.sendMove(false);
    const near = [...this.others.values()].sort((a, b) =>
      Math.hypot(a.tx - this.pos.x, a.ty - this.pos.y) - Math.hypot(b.tx - this.pos.x, b.ty - this.pos.y));
    near.forEach((o, i) => {
      const vis = i < 20; o.spr.setVisible(vis); o.label.setVisible(vis); o.bub?.setVisible(vis);
      o.z = o.z || 0;
      if (o.z > 0 || o.vz) { o.vz -= GRAV * dt; o.z += o.vz * dt; if (o.z <= 0) { o.z = 0; o.vz = 0; o.jumps = 0; } }
      const sk = o.seat ? o.seat.join() : '';
      if (sk !== o.seatKey) {   // 남이 앉거나 일어남 → 그 사람 노트북도 펴고 접음
        o.seatKey = sk; o.lap?.destroy(); o.lap = null;
        if (o.seat?.[3]) o.lap = this.openLap(o.seat[0], o.seat[3], o.seat[4]);
      }
      if (o.seat) {
        o.fx = o.seat[0]; o.fy = o.seat[1];
        sitPose(o.spr); o.spr.setPosition(o.fx, o.fy); o.spr.setDepth(o.seat[2]);
      } else {
        o.fx = o.fx ?? o.spr.x; o.fy = o.fy ?? o.spr.y;
        const dx = o.tx - o.fx, dy = o.ty - o.fy, dist = Math.hypot(dx, dy);
        const step = Math.min(dist, Math.max(SPEED * (o.run ? RUN : 1) * 1.15, dist * 4) * dt);
        if (dist > 1) { o.fx += dx / dist * step; o.fy += dy / dist * step; }
        if (dist > 3 || o.moving) { walk(o.spr, o.char, o.d); o.spr.anims.timeScale = o.run ? 1.6 : 1; }
        else face(o.spr, o.char, o.d);
        o.spr.setPosition(o.fx, o.fy - o.z).setDepth(o.fy);
      }
      o.label.setPosition(o.spr.x, o.spr.y - 104);
    });
  }

  makeGlow() {
    if (this.textures.exists('glow')) return;
    const c = this.textures.createCanvas('glow', 256, 256), g = c.getContext();
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, 'rgba(255,170,80,0.9)'); grd.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256); c.refresh();
  }

  blocked(x, y) {
    if (x < 20 || x > W - 20 || y > MAP.H - 4) return true;
    return this.block.some(([bx, by, bw, bh]) => x > bx && x < bx + bw && y > by && y < by + bh);
  }

  upsertOther(p) {
    let o = this.others.get(p.id);
    const ch = CHARS.includes(p.char) ? p.char : CHARS[0];
    if (!o) {
      const spr = this.add.sprite(p.x ?? TX, p.y ?? MAP.H - 90, 'c' + ch, 1).setOrigin(0.5, 1);
      const label = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '16px', fontStyle: '700', color: '#ffe0b0', stroke: '#1c0f08', strokeThickness: 4, resolution: 2 }).setOrigin(0.5, 1).setDepth(6000);
      o = { spr, label, tx: spr.x, ty: spr.y, d: 'down', moving: false, char: ch, z: 0, vz: 0, offY: 100 };
      this.others.set(p.id, o);
    }
    if (p.nick) o.label.setText(p.nick);
    if (p.char && ch !== o.char) { o.char = ch; o.spr.setTexture('c' + ch, 1); }
    return o;
  }

  // 말풍선 (채팅·NPC 대사). o = { spr, bub? }
  bubble(o, t, ms = 5000) {
    o.bub?.destroy();
    const b = this.add.text(0, 0, t, { fontFamily: FONT, fontSize: '15px', color: '#2a1608', backgroundColor: '#fff3dd',
      padding: { x: 9, y: 6 }, wordWrap: { width: 230, useAdvancedWrap: true }, align: 'center', resolution: 2 }).setOrigin(0.5, 1).setDepth(7002);
    o.bub = b;
    this.tweens.add({ targets: b, alpha: { from: 1, to: 0 }, delay: ms, duration: 400, onComplete: () => { b.destroy(); if (o.bub === b) o.bub = null; } });
  }
  placeBubble(o) { if (o.bub) o.bub.setPosition(o.spr.x, o.spr.y - (o.offY + 24)); }

  update(_, dtMs) {
    const dt = Math.min(dtMs, 50) / 1000;
    const busy = modalOpen() || typing();
    let vx = 0, vy = 0, power = 1;
    if (!busy) {
      vx = key('ArrowRight', 'KeyD') - key('ArrowLeft', 'KeyA');
      vy = key('ArrowDown', 'KeyS') - key('ArrowUp', 'KeyW');
      if (!vx && !vy && stick.active) { vx = stick.x; vy = stick.y; power = Math.min(1, Math.hypot(vx, vy)); }
    }
    const len = Math.hypot(vx, vy);
    this.running = !busy && (key('ShiftLeft', 'ShiftRight') || (stick.active && power > 0.95));
    if (len > 0.15 && this.sitting) this.stand();
    if (len > 0.15) {
      vx /= len; vy /= len;
      const step = SPEED * (this.running ? RUN : 1) * power * dt;
      const nx = this.pos.x + vx * step, ny = this.pos.y + vy * step;
      if (!this.blocked(nx, ny)) { this.pos.x = nx; this.pos.y = ny; }
      else if (!this.blocked(nx, this.pos.y)) this.pos.x = nx;
      else if (!this.blocked(this.pos.x, ny)) this.pos.y = ny;
      const ax = Math.abs(vx), ay = Math.abs(vy);
      this.dir = ax > 0.38 && ay > 0.38 ? (vy > 0 ? 'd' : 'u') + (vx > 0 ? 'r' : 'l')   // 대각선 (22.5°~67.5°)
        : ax > ay ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'down' : 'up');
      walk(this.me, this.myChar, this.dir);
      this.me.anims.timeScale = this.running ? 1.6 : 1;
    } else if (!this.sitting) {
      face(this.me, this.myChar, this.dir);
    }
    // 점프
    if (this.z > 0 || this.vz) { this.vz -= GRAV * dt; this.z += this.vz * dt; if (this.z <= 0) { this.z = 0; this.vz = 0; this.jumps = 0; } }
    if (this.sitting) this.me.setPosition(this.sitting.x, this.sitting.y).setDepth(this.sitting.d);
    else this.me.setPosition(this.pos.x, this.pos.y - this.z).setDepth(this.pos.y);
    this.shadow.setPosition(this.pos.x, this.pos.y - 2).setVisible(this.z > 2 && !this.sitting).setScale(1 - Math.min(0.5, this.z / 300));
    this.syncOthers(dt);
    this.name.setPosition(this.me.x, this.me.y - 104).setText(S.me.nickname);
    [this.mine, this.staff, ...this.npcs, ...this.guests, ...this.others.values()].forEach(o => this.placeBubble(o));
    for (const n of [...this.npcs, ...this.guests]) if (n.t && Math.hypot(n.x - this.pos.x, n.y - this.pos.y) > 320) n.t = 0;   // 멀리 갔다 오면 처음부터

    // 가장 가까운 할 일 → 안내 띠 (+ 작품이면 썸네일 카드)
    let best = null, bs = 1;
    const fx = this.sitting ? this.sitting.sx : this.pos.x, fy = this.sitting ? this.sitting.sy : this.pos.y;
    for (const it of this.inter) { const sc = Math.hypot(it.x - fx, it.y - fy) / it.r; if (sc < bs) { bs = sc; best = it; } }
    if (this.sitting) best = null;
    if (best !== this.near) {
      this.near = best;
      this.showCard(best?.w || null, best?.sx, best?.sy);
      const tip = document.getElementById('tip');
      tip.classList.toggle('hidden', !best);
      if (best) {
        const what = { work: '작품 보기', seat: best.w ? '앉아서 작품 보기' : '앉기', npc: '말 걸기', staff: '주문판 (작품 올리기·고치기)', book: '책 펼치기', frame: '액자 보기' }[best.kind];
        tip.textContent = TOUCH ? `눌러서 ${what}` : `E  ${what}`;
      }
    }
    if (this.time.now - this.mmAt > 120) { this.mmAt = this.time.now; drawMinimap(this); }
  }
}

// ── 미니맵 (오른쪽 위): 나 + 테이블·카운터·소파 모양
const mm = document.getElementById('minimap'), mctx = mm.getContext('2d');
function drawMinimap(sc) {
  const s = mm.width / W; mm.height = Math.round(MAP.H * s);
  mctx.fillStyle = '#4a3020'; mctx.fillRect(0, 0, mm.width, mm.height);
  mctx.fillStyle = '#1c0f08'; mctx.fillRect(0, 0, mm.width, WALL_H * s);
  mctx.fillStyle = '#d89a5c';
  for (const [k, x, y, sc2] of MAP.props) {
    const sz = { table_long: [LONG_W, 90], table4: [192, 90], table2: [96, 80], table_round: [96, 70], sofa: [200, 60], counter: [300, 80] }[k];
    if (!sz) continue;
    if (k === 'counter') mctx.fillStyle = '#d9a35a';
    mctx.fillRect((x - sz[0] / 2) * s, (y - sz[1]) * s, sz[0] * s, sz[1] * s);
    mctx.fillStyle = '#d89a5c';
  }
  mctx.fillStyle = '#ffcf6b'; mctx.font = 'bold 9px sans-serif'; mctx.fillText('📮', MAP.staff.x * s - 6, MAP.staff.y * s - 4);
  const x = sc.sitting ? sc.sitting.x : sc.pos.x, y = sc.sitting ? sc.sitting.y : sc.pos.y;
  mctx.fillStyle = '#7dff9a'; mctx.beginPath(); mctx.arc(x * s, y * s, 4, 0, 7); mctx.fill();
  mctx.strokeStyle = '#1c0f08'; mctx.lineWidth = 1.5; mctx.stroke();
}

// ── 채팅 (12/18: 머리 위 말풍선 + 왼쪽 아래 창, 저장 안 함, 60자·1초에 한 번)
const chatBox = document.getElementById('chat'), chatIn = document.getElementById('chat-in'), chatLines = document.getElementById('chat-log');
let chatAt = 0;
function openChat() { chatBox.classList.add('on'); chatIn.focus(); }
function closeChat() { chatIn.value = ''; chatIn.blur(); chatBox.classList.remove('on'); }
chatIn.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') closeChat();
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  const t = chatIn.value.trim().slice(0, 60);
  if (t && Date.now() - chatAt > 1000) { chatAt = Date.now(); window.__scene?.say(t); }
  closeChat();
});
function chatLog(nick, t, mine) { chatLine(`<b${mine ? ' class="me"' : ''}>${esc(nick)}</b> ${esc(t)}`); }
function chatNotice(html, onclick) {   // 들어왔어요·개인챗 알림. html은 who.js가 esc 해서 줌
  const d = chatLine(html); d.classList.add('sys');
  if (onclick) { d.classList.add('go'); d.onclick = onclick; }
}
function chatLine(html) {
  const d = document.createElement('div');
  d.innerHTML = html;
  chatLines.append(d);
  while (chatLines.children.length > 6) chatLines.firstChild.remove();
  setTimeout(() => d.classList.add('old'), 20000);
  return d;
}

// 폰: 왼쪽 아래 고정 조이스틱 + 오른쪽 아래 점프·채팅 단추 (터치 기기에서만 보임)
const TOUCH = matchMedia('(pointer: coarse)').matches;
const stick = { active: false, x: 0, y: 0 };
if (TOUCH) {
  const base = document.getElementById('stick'), knob = base.querySelector('.knob');
  base.classList.remove('hidden');
  document.getElementById('touch-btns').classList.remove('hidden');
  document.getElementById('btn-jump').addEventListener('touchstart', e => { e.preventDefault(); if (!modalOpen()) window.__scene?.jump(); }, { passive: false });
  document.getElementById('btn-chat').onclick = openChat;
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
document.getElementById('tip').onclick = () => window.__scene?.interact();

// ── 책장: 클로드 코드 책 한 권 펼치기 (12/18). 12/22: 스페이스·→·오른쪽 절반 = 다음, ←·왼쪽 절반 = 앞. 마지막 권에서 넘기면 닫힘
let turnBook = null;   // 펼친 책 넘기기 (+1 / -1)
function openBook(shelf, i) {
  const sh = SHELVES[shelf % SHELVES.length], n = sh.books.length, last = i === n - 1;
  const bk = BOOKS[sh.books[i]];
  const b = showModal(`<div class="book"><div class="book-n">📚 책장 ${shelf % SHELVES.length + 1} · ${esc(sh.name)} · ${i + 1}/${n}</div>
    <h2>${esc(bk.t)}</h2><ul>${bk.l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <div class="row"><button class="px" data-d="-1" ${i ? '' : 'disabled'}>◀ 앞 권</button><button class="px" data-d="1">${last ? '책 닫기' : '다음 권 ▶'}</button></div>
    <p class="note">${TOUCH ? '책 오른쪽을 누르면 다음, 왼쪽은 앞 권' : '스페이스·→ 다음 · ← 앞 권 · ESC 닫기'}</p></div>`, { close: () => { turnBook = null; } });
  turnBook = d => { if (d > 0 && last) hideModal(); else if (i + d >= 0) openBook(shelf, i + d); };
  b.querySelector('.book').onclick = e => {
    const bt = e.target.closest('button');
    if (bt) return turnBook(+bt.dataset.d);
    if (String(getSelection())) return;   // 글을 끌어 고르는 중이면 안 넘김
    const r = e.currentTarget.getBoundingClientRect();
    turnBook(e.clientX > r.left + r.width / 2 ? 1 : -1);
  };
}
document.addEventListener('keydown', e => {
  const d = { Space: 1, ArrowRight: 1, ArrowLeft: -1 }[e.code];
  if (!turnBook || !d) return;
  e.preventDefault(); e.stopPropagation();   // 책을 닫은 스페이스로 점프까지 하지 않게
  if (!e.repeat) turnBook(d);
});

// ── 카운터 = 주문판 (12/18 프로브: 직원은 커피머신 뒤, E → 메뉴에서 고르기)
const MENU = [
  ['up', '☕', '작품 올리기', '웹앱 주소를 주시면 노트북 하나에 켜 드려요'],
  ['edit', '✏️', '내 작품 고치기', '주소·제목·이야기·썸네일 바꾸기, 내리기'],
  ['list', '📋', '작품 목록', '올라온 작품을 한눈에'],
  ['help', '❔', '안내', '조작법 · 하트 규칙'],
];
function openStaff() {
  const closed = S.me.vote_state === 'closed';
  const b = showModal(`<div class="menu-board"><div class="mb-head">MENU <span>방과후 작업실 카페</span></div>
    <p class="mb-say">“${esc(STAFF_LINE[S.me.vote_state] || STAFF_LINE.before)}”</p>
    <div class="mb-items">${MENU.map(([k, ic, t, d]) => `<button class="mb-item" data-a="${k}" ${closed && k !== 'list' && k !== 'help' ? 'disabled' : ''}>
      <span class="mb-ic">${ic}</span><span class="mb-t">${t}</span><span class="mb-dot"></span><span class="mb-d">${d}</span></button>`).join('')}</div>
    ${closed ? '<p class="note">마감돼서 올리기·고치기는 닫혔어요.</p>' : ''}</div>`);
  const on = (k, f) => { const el = b.querySelector(`[data-a=${k}]`); if (el && !el.disabled) el.onclick = f; };
  on('up', () => needName('작품을 올리려면').then(() => openUpload()));
  on('edit', openMine);
  on('list', openList);
  on('help', openHelp);
}
function openMine() {
  const mine = S.works.filter(w => w.mine);
  if (mine.length === 1) return openUpload(mine[0]);
  if (!mine.length) {
    const b = showModal(`<h2>✏️ 내 작품 고치기</h2><p>이 기기로 올린 작품이 없어요.</p>
      ${S.me.named ? '<p class="note">다른 기기로 올렸다면 그 기기에서 고쳐 주세요.</p>'
        : `<p class="note">다른 기기로 올렸다면, 그때 넣은 실명과 숫자 4자리를 넣으면 여기서도 고칠 수 있어요.</p>
           <div class="row"><button class="px" data-a="claim">실명 넣기</button></div>`}`);
    const c = b.querySelector('[data-a=claim]');
    if (c) c.onclick = () => needName('내 작품을 불러오려면').then(() => { if (S.works.some(w => w.mine)) openMine(); else hideModal(); });
    return;
  }
  const b = showModal(`<h2>✏️ 어느 작품을 고칠까요?</h2><div class="list">${mine.map(w => `<div class="item" data-id="${w.id}">
    <div class="thumb">${w.thumb_url ? `<img src="${esc(w.thumb_url)}" alt="">` : esc(w.title)}</div><b>${esc(w.title)}</b></div>`).join('')}</div>`, { wide: true });
  b.querySelectorAll('.item').forEach(el => el.onclick = () => openUpload(byId(+el.dataset.id)));
}
function openFrame(i) {
  const f = FRAMES[i];
  showModal(`<h2>🖼️ ${esc(f.name)} <span class="note">${esc(f.who)}</span></h2><img class="frame-big" src="assets/${f.k}.png" alt=""><p>${esc(f.l)}</p>`);
}
function openHelp() {
  showModal(`<h2>❔ 안내</h2>
    <h4>움직이기</h4><p>방향키·WASD로 걷고, Shift를 누르면 달려요. 스페이스는 점프. 폰은 왼쪽 아래 조이스틱(끝까지 밀면 달리기).</p>
    <h4>E 키 (폰은 화면 아래 안내 띠)</h4><p>노트북 앞에서 작품 보기 · 의자에서 앉기 · 손님에게 말 걸기 · 책장에서 책 펼치기 · 액자 보기 · 카운터 주문판.</p>
    <h4>채팅</h4><p>Enter를 누르고 쓰면 머리 위 말풍선으로 보여요. 저장되지 않아요.</p>
    <h4>하트</h4><p>투표가 열리면 마음에 드는 작품 2개에 하트를 눌러요. 내 작품엔 못 눌러요. 하트 수와 만든 사람은 마감 때까지 비밀이에요.</p>
    <h4>작품 고치기</h4><p>올린 기기에서 카운터 → ✏️ 내 작품 고치기. 다른 기기라면 그때 넣은 실명과 숫자 4자리로 불러와요.</p>`);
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
    `<h3>캐릭터</h3><div class="chars">${CHARS.map(c => `<button class="ch ${c === S.me.char ? 'on' : ''}" data-c="${c}" style="background-image:url(assets/chars/${c}.webp)"></button>`).join('')}</div>`);
  bindForm(b, async v => { S.me = await net.updateMe(v.nick, null); setMe({ id: S.me.id, nick: S.me.nickname, char: S.me.char }); window.__scene?.room?.retrack?.({ id: S.me.id, nick: S.me.nickname, char: S.me.char, x: window.__scene.pos.x, y: window.__scene.pos.y }); hideModal(); });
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
        if (sc) { sc.room.leave(); sc.others.forEach(o => { o.spr.destroy(); o.label.destroy(); }); sc.others.clear(); sc.joinNet(); sc.setChar(S.me.char); }
        await reloadWorks();
      }
      hideModal(); resolve();
    });
  });
}


// ── 입장 = 게임 타이틀 화면 (12/18 프로브: 시안 그림 배경 · 큰 간판 · 캐릭터 고르기 · 키보드 모양 조작법)
function entry() {
  return new Promise(resolve => {
    document.body.classList.add('titling');
    let ci = Math.floor(Math.random() * CHARS.length);
    const el = document.createElement('div');
    el.id = 'title';
    el.style.background = 'linear-gradient(#0b0610b8,#120b07e0), url(assets/title.webp) center/cover';   // 상대 주소 (Pages 하위 주소)
    const keys = TOUCH
      ? [['🕹️', '조이스틱 = 걷기 (끝까지 = 달리기)'], ['점프', '점프 단추'], ['👆', '안내 띠를 누르면 보기·앉기·말 걸기'], ['💬', '채팅']]
      : [['W A S D', '걷기'], ['Shift', '달리기'], ['Space', '점프'], ['E', '보기 · 앉기 · 말 걸기'], ['Enter', '채팅']];
    el.innerHTML = `<div class="t-card">
      <h1 class="t-logo">방과후 작업실 카페</h1>
      <p class="t-sub">선생님들이 만든 웹앱 구경하고, 마음에 드는 작품에 ❤️</p>
      <div class="t-pick">
        <button class="px t-arrow" data-d="-1" aria-label="이전 캐릭터">◀</button>
        <div class="t-walker"></div>
        <button class="px t-arrow" data-d="1" aria-label="다음 캐릭터">▶</button>
      </div>
      <form class="t-form">
        <label for="t-nick">내 별명</label>
        <input id="t-nick" maxlength="12" required autocomplete="off">
        <div class="t-err"></div>
        <button class="px t-go" type="submit">입장하기 ▶</button>
      </form>
      ${net.ONLINE ? '' : '<p class="note">연습 모드 — 서버에 연결 안 됨. 이 기기에만 저장돼요.</p>'}
    </div>
    <div class="t-keys">${keys.map(([k, d]) => `<div><span class="kbd">${esc(k)}</span><span>${esc(d)}</span></div>`).join('')}</div>`;
    document.body.append(el);
    const walker = el.querySelector('.t-walker'), nick = el.querySelector('#t-nick');
    const show = () => walker.style.backgroundImage = `url(assets/chars/${CHARS[ci]}.webp)`;
    show();
    el.querySelectorAll('.t-arrow').forEach(b => b.onclick = () => { ci = (ci + +b.dataset.d + CHARS.length) % CHARS.length; show(); });
    nick.value = `손님 ${10 + Math.floor(Math.random() * 90)}`;
    if (!TOUCH) { nick.focus(); nick.select(); }   // 폰은 자판이 바로 올라와 화면을 가려서 안 함
    nick.addEventListener('keydown', e => {   // 별명 칸에서 ←→는 글자 이동이라 캐릭터는 단추로만
      e.stopPropagation();
    });
    el.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const go = el.querySelector('.t-go'), err = el.querySelector('.t-err');
      if (!nick.value.trim()) { err.textContent = '별명을 넣어 주세요'; return; }
      go.disabled = true; go.textContent = '들어가는 중…';
      try {
        const me = await net.join(nick.value.trim(), CHARS[ci]);
        el.remove(); document.body.classList.remove('titling'); resolve(me);
      } catch (x) { err.textContent = x.message; go.disabled = false; go.textContent = '입장하기 ▶'; }
    };
  });
}

(async () => {
  S.me = await net.start();
  if (!S.me) S.me = await entry();
  enterSound();
  S.works = await net.listWorks();
  await Promise.race([document.fonts.load('16px Galmuri11'), new Promise(r => setTimeout(r, 2500))]).catch(() => {});   // 캔버스 글자가 옛 글꼴로 굳지 않게
  window.__game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', backgroundColor: '#120b07',
    pixelArt: true, scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    scene: Cafe,
  });
})().catch(e => showModal(`<h2>잠깐 문제가 생겼어요</h2><p>${esc(e.message)}</p><button class="px" onclick="location.reload()">다시 시도</button>`, { closable: false }));
