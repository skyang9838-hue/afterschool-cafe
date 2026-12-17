// 큰 맵 (12/17 프로브: 화면보다 큰 맵 + 화면이 따라감, 구역 = 카운터·케이크 / 큰 작업 테이블 / 소파 구석)
// 좌표는 발 위치(아래 가운데). 노트북 하나 = 작품 하나, 40자리.
export const W = 1920, H = 1240;
export const WALL_H = 230;

// 그림별 부딪히는 바닥 높이(px). 폭은 그림 폭
const FOOT = { table4: 90, table2: 80, table_round: 70, sofa: 60, counter: 80, cake: 70, bookshelf: 60, plant: 24, chair: 20 };

export function buildMap() {
  const props = [];      // [그림, x, y, 배율?, 깊이?]
  const laptops = [];    // { x, y, side, ty }  ty = 올려진 테이블 y (깊이 기준)
  const lamps = [];      // [x, y, ty]
  const seats = [];      // NPC가 앉을 수 있는 뒤쪽 의자 { x, y, ty }
  const glows = [];
  const P = (k, x, y, s, d) => props.push([k, x, y, s, d]);

  // ── 중앙: 큰 작업 테이블 3×3 (테이블마다 노트북 4 = 36)
  const cols = [800, 1130, 1460], rows = [560, 820, 1080];
  rows.forEach((ty, r) => {
    cols.forEach((tx, c) => {
      P('rug_rect', tx, ty + 24, 1.5, 1);
      P('table4', tx, ty);
      for (const dx of [-50, 50]) {
        P('chair', tx + dx, ty - 70, 0, ty - 70);
        seats.push({ x: tx + dx, y: ty - 62, ty });
        laptops.push({ x: tx + dx, y: ty - 78, side: 'back', ty });
      }
      for (const dx of [-50, 50]) laptops.push({ x: tx + dx, y: ty - 40, side: 'front', ty });
      if ((r + c) % 2 === 0) { lamps.push([tx, ty - 86, ty]); glows.push([tx, ty - 110]); }
      else P('mug', tx + 4, ty - 44, 0, ty + 4);
    });
  });

  // ── 왼쪽 위: 소파 구석 (둥근 테이블 2개 = 2)
  P('rug_round', 300, 520, 1.5, 1);
  P('sofa', 300, 420); P('bookshelf', 100, 330); P('bookshelf', 500, 330); P('plant', 30, 360);
  for (const [tx, ty] of [[210, 600], [390, 600]]) {
    P('table_round', tx, ty);
    laptops.push({ x: tx, y: ty - 44, side: 'front', ty });
    lamps.push([tx + 30, ty - 52, ty]); glows.push([tx + 30, ty - 80]);
  }
  P('rug_round', 300, 860, 1.5, 1); P('sofa', 300, 820); P('plant', 520, 800);

  // ── 왼쪽 아래: 2인 테이블 2개 (= 2)
  for (const [tx, ty] of [[200, 1100], [420, 1100]]) {
    P('table2', tx, ty); P('chair', tx - 70, ty, 0, ty);
    laptops.push({ x: tx, y: ty - 50, side: 'front', ty });
  }

  // ── 오른쪽 위: 카운터·케이크 (직원은 카운터 뒤)
  P('counter', 1620, 340); P('cake', 1820, 340); P('plant', 1430, 360); P('plant', 1900, 380);
  P('bookshelf', 1830, 640); P('plant', 1890, 900);
  glows.push([1620, 260]);

  // ── 가장자리 화분
  for (const [x, y] of [[30, 1235], [640, 1235], [1300, 1235], [1890, 1235], [700, 370]]) P('plant', x, y);

  // 부딪히는 곳
  const block = [[0, 0, W, WALL_H]];
  return { props, laptops, lamps, seats, glows, block, FOOT };
}

export function footBlocks(scene, props) {
  const out = [];
  for (const [k, x, y, s] of props) {
    const fh = FOOT[k]; if (!fh) continue;
    const w = scene.textures.get(k).getSourceImage().width * (s || 1);
    out.push([x - w / 2, y - fh, w, fh]);
  }
  return out;
}
