// 맵 (12/18 딥프로브: 큰 테이블 2개부터, 작품이 차면 같은 테이블이 하나씩 늘어남)
// 좌표는 발 위치(아래 가운데). 자리(slot) 하나 = 작품 하나. 작품이 올라온 만큼만 노트북이 놓인다.
// 큰 테이블 하나 = 12자리(뒤쪽 의자 6 + 앞쪽 6). 첫 테이블 왼쪽 3칸은 NPC들이 모여 작업 → 작품은 그 옆부터.
export const WALL_H = 230;
export const W = 1640;
export const TX = 880;                 // 큰 테이블 가운데 x
const TY0 = 520, TGAP = 250;           // 첫 테이블 y, 테이블 사이
const COLS = [-240, -144, -48, 48, 144, 240];   // 자리 6칸 (테이블 가운데 기준)
export const LONG_W = 576;             // 긴 테이블 폭 (4인 테이블 3개 길이)

// 그림별 부딪히는 바닥 높이(px). 폭은 그림 폭
const FOOT = { table_long: 90, table4: 90, table2: 80, table_round: 70, sofa: 60, counter: 80, cake: 70, bookshelf: 60, plant: 24, chair: 20 };

export const NPC_COLS = 3;             // 첫 테이블 NPC 칸 수
export function tablesFor(nWorks) {    // 작품 수 → 필요한 큰 테이블 수 (최소 2)
  let t = 1, cap = (6 - NPC_COLS) * 2;
  while (cap < nWorks) { t++; cap += 12; }
  return Math.max(2, t);
}

export function buildMap(nTables = 2, hasLong = false) {
  const H = Math.max(1100, TY0 + (nTables - 1) * TGAP + 300);
  const props = [];      // [그림, x, y, 배율?, 깊이?]
  const main = [], front = [];   // 작품 자리 { x, y(노트북 발), ty, seat? }
  const seats = [];      // 앉을 수 있는 곳 { x, y(앉은 발), d(깊이), sx, sy(서는 곳), slot? }
  const npcs = [];       // { x, y, d, ty }
  const lamps = [], glows = [];
  const P = (k, x, y, s, d) => props.push([k, x, y, s, d]);

  // ── 가운데: 큰 테이블 nTables개
  for (let t = 0; t < nTables; t++) {
    const ty = TY0 + t * TGAP;
    for (const dx of [-192, 0, 192]) P('rug_rect', TX + dx, ty + 24, 1.5, 1);
    if (hasLong) P('table_long', TX, ty);
    else for (const dx of [-192, 0, 192]) P('table4', TX + dx, ty);
    COLS.forEach((dx, c) => {
      const x = TX + dx;
      P('chair', x, ty - 70, 0, ty - 70);
      if (t === 0 && c < NPC_COLS) { npcs.push({ x, y: ty - 62, d: ty - 1, ty }); return; }
      const slot = { x, y: ty - 78, ty, seat: { x, y: ty - 62 } };
      main.push(slot);
      front.push({ x, y: ty - 40, ty });
      seats.push({ x, y: ty - 62, d: ty - 1, sx: x, sy: ty - 104, slot });
    });
    lamps.push([TX - 192, ty - 86, ty], [TX + 192, ty - 86, ty]);
    glows.push([TX - 192, ty - 110], [TX + 192, ty - 110]);
  }

  // ── 왼쪽 위: 소파 구석
  P('rug_round', 300, 520, 1.5, 1);
  P('sofa', 300, 420); P('bookshelf', 100, 330); P('bookshelf', 500, 330); P('plant', 30, 360);
  for (const dx of [-45, 45]) seats.push({ x: 300 + dx, y: 410, d: 421, sx: 300 + dx, sy: 470 });
  for (const [tx, ty] of [[210, 620], [390, 620]]) {
    P('table_round', tx, ty);
    lamps.push([tx + 30, ty - 52, ty]); glows.push([tx + 30, ty - 80]);
  }
  P('rug_round', 300, 860, 1.5, 1); P('sofa', 300, 820); P('plant', 520, 800);
  for (const dx of [-45, 45]) seats.push({ x: 300 + dx, y: 810, d: 821, sx: 300 + dx, sy: 870 });

  // ── 왼쪽 아래: 2인 테이블 2개 (의자에 앉을 수 있음)
  for (const [tx, ty] of [[200, 1040], [420, 1040]]) {
    P('table2', tx, ty); P('chair', tx - 70, ty, 0, ty);
    seats.push({ x: tx - 70, y: ty + 8, d: ty + 1, sx: tx - 70, sy: ty + 50 });
  }

  // ── 오른쪽 위: 카운터·케이크 (직원은 카운터 뒤, 여기서 작품 올리기)
  const counter = { x: 1370, y: 340 };   // 12/18: 앞판 낮은 새 카운터(300px), 머신은 오른쪽 끝
  P('counter', counter.x, counter.y); P('cake', 1580, 340); P('plant', 1620, 380);
  P('bookshelf', 1560, 640); P('plant', 1610, 900);
  glows.push([counter.x, 260]);

  // ── 가장자리 화분
  for (const [x, y] of [[30, H - 5], [640, H - 5], [1180, H - 5], [1610, H - 5]]) P('plant', x, y);

  const staff = { x: counter.x - 40, y: counter.y - 55 };   // 12/18: 카운터 뒤(빈 상판 쪽)에 선 직원 — 가슴 위만 보임
  const block = [[0, 0, W, WALL_H]];
  // 작품 순서: NPC 바로 옆부터. 테이블마다 앞쪽(지나가며 보기 쉬움) → 뒤쪽 의자 자리(앉으면 열림) → 다음 테이블
  const slots = [];
  for (let t = 0; t < nTables; t++) {
    const ty = TY0 + t * TGAP;
    slots.push(...front.filter(s => s.ty === ty), ...main.filter(s => s.ty === ty));
  }
  return { W, H, props, slots, seats, npcs, counter, staff, lamps, glows, block, FOOT, tables: nTables };
}

export function footBlocks(scene, props) {
  const out = [];
  for (const [k, x, y, s] of props) {
    const fh = FOOT[k]; if (!fh || !scene.textures.exists(k)) continue;
    const w = k === 'table_long' ? LONG_W : scene.textures.get(k).getSourceImage().width * (s || 1);
    out.push([x - w / 2, y - fh, w, fh]);
  }
  return out;
}
