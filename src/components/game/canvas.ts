/* ============================================================
 * ゲームCanvas共通ヘルパー
 * ペーパークラフト調（白フチ・ズレ影）の描画部品と乱数ユーティリティ
 * ============================================================ */

/** 紙の白（切り紙のフチ色） */
export const PAPER = "#FFFDF5";

export const rand = (min: number, max: number) => min + Math.random() * (max - min);

export const pick = <T,>(arr: readonly T[]): T =>
  arr[Math.floor(Math.random() * arr.length)];

/** 角丸矩形のパスを作る（fill/strokeは呼び出し側で） */
export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** 5角星を塗る */
export function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/** wrap要素から font-maru の実フォント名を解決（canvasのfont指定用） */
export function resolveMaruFont(wrap: HTMLElement): string {
  const probe = document.createElement("span");
  probe.className = "font-maru";
  probe.style.display = "none";
  wrap.appendChild(probe);
  const family = getComputedStyle(probe).fontFamily || "sans-serif";
  probe.remove();
  return family;
}

/* ---------- 共通パーティクル/浮遊テキスト ---------- */

export type Particle = {
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  color2?: string;
};

export type FloatText = {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
};

/** 紙吹雪を撒く */
export function spawnConfetti(
  particles: Particle[],
  x: number,
  y: number,
  main: string,
  deep: string,
  count = 12,
) {
  for (let i = 0; i < count; i++) {
    const ang = rand(0, Math.PI * 2);
    const sp = rand(70, 190);
    particles.push({
      kind: "confetti",
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 60,
      rot: rand(0, Math.PI * 2),
      vrot: rand(-8, 8),
      life: rand(0.5, 0.9),
      maxLife: 0.9,
      size: rand(4, 9),
      color: i % 3 === 0 ? deep : main,
    });
  }
}

/** 上方向に星を散らす */
export function spawnStars(particles: Particle[], x: number, y: number, count = 5) {
  for (let i = 0; i < count; i++) {
    const ang = rand(-Math.PI, 0);
    const sp = rand(60, 150);
    particles.push({
      kind: "star",
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      rot: rand(0, Math.PI * 2),
      vrot: rand(-6, 6),
      life: rand(0.4, 0.7),
      maxLife: 0.7,
      size: rand(5, 9),
      color: "#F2B705",
    });
  }
}

/** 浮遊テキスト（+10 など）の共通描画 */
export function renderFloatTexts(
  ctx: CanvasRenderingContext2D,
  floats: FloatText[],
  fontFamily: string,
) {
  for (const f of floats) {
    const a = Math.max(0, f.life / f.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `bold ${f.size}px ${fontFamily}`;
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = PAPER;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
}

/** 浮遊テキストの共通更新 */
export function updateFloatTexts(floats: FloatText[], dt: number) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.life -= dt;
    f.y += f.vy * dt;
    if (f.life <= 0) floats.splice(i, 1);
  }
}
