"use client";

import { useEffect, useRef } from "react";
import {
  PAPER,
  rand,
  roundRect,
  drawStar,
  resolveMaruFont,
  spawnConfetti,
  spawnStars,
  renderFloatTexts,
  updateFloatTexts,
  type Particle,
  type FloatText,
} from "@/components/game/canvas";
import { playBlips, useGameAudio } from "@/components/game/audio";
import OkanCorner, {
  useOkanReaction,
  type OkanMood,
} from "@/components/game/OkanCorner";

/* ============================================================
 * わなげゲーム Canvas 本体
 * - 奥のレーンを左右にスライドする棒（高得点）+ 両端の固定棒（10点）
 * - タップした場所めがけて輪が飛ぶ（飛行時間ぶん先読みが必要）
 * - 輪は奥へ飛ぶほど小さく・平らに（紙ジオラマの奥行き表現）
 * - 入った輪は棒に残り、動く棒と一緒にスライドする
 * ============================================================ */

export type RingTossStats = { hits: number; best: number };

type Props = {
  playing: boolean;
  /** 投げられる輪の数 */
  throwsTotal?: number;
  onScoreChange: (score: number) => void;
  onThrowsChange: (throwsLeft: number) => void;
  onEnd: (finalScore: number, stats: RingTossStats) => void;
};

const LANE_Y = 0.36; // 棒レーンのy（高さ比）
const FLY_DUR = 0.55; // 輪の飛行時間（秒）
const RING_COLORS = [
  { main: "#E5372B", deep: "#B3221B" },
  { main: "#2B6CB0", deep: "#1F5288" },
  { main: "#3FA34D", deep: "#2F7E3B" },
  { main: "#F2B705", deep: "#C79403" },
  { main: "#E5372B", deep: "#B3221B" },
];

type Peg = {
  kind: "side" | "center";
  baseX: number; // 固定棒はそのまま、中央棒は振幅の中心
  x: number; // 現在位置（幅比）
  rings: { main: string; deep: string }[];
};

type ThrowRing = {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number; // 0..1
  main: string;
  deep: string;
  // ミス時のバウンド演出
  bounce?: { vx: number; vy: number; life: number };
};

type World = {
  pegs: Peg[];
  flying: ThrowRing | null;
  particles: Particle[];
  floats: FloatText[];
  score: number;
  hits: number;
  best: number;
  thrown: number; // 投げた数
  throwsLeft: number;
  swingT: number; // 中央棒の位相
  swingSpeed: number;
  started: boolean;
  ended: boolean;
  endAt: number;
};

function createWorld(throwsTotal: number): World {
  return {
    pegs: [
      { kind: "side", baseX: 0.16, x: 0.16, rings: [] },
      { kind: "center", baseX: 0.5, x: 0.5, rings: [] },
      { kind: "side", baseX: 0.84, x: 0.84, rings: [] },
    ],
    flying: null,
    particles: [],
    floats: [],
    score: 0,
    hits: 0,
    best: 0,
    thrown: 0,
    throwsLeft: throwsTotal,
    swingT: rand(0, Math.PI * 2),
    swingSpeed: 1.5,
    started: false,
    ended: false,
    endAt: 0,
  };
}

/* ---------- 描画 ---------- */

/** 輪（正面から見た楕円トーラス）。穴は透過。squash: 0=立ち姿 → 1=寝た姿 */
function drawRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  squash: number,
  thickness: number,
  main: string,
) {
  const ry = rx * (0.85 - squash * 0.55);
  ctx.save();
  ctx.translate(x, y);
  // 白フチ（切り紙）
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = thickness + 4;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  // 本体
  ctx.strokeStyle = main;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  // ハイライト
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = thickness * 0.35;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.96, ry * 0.9, 0, Math.PI * 1.05, Math.PI * 1.6);
  ctx.stroke();
  ctx.restore();
}

/** 棒（台座つき）。laneScale で奥行きの縮尺 */
function drawPeg(
  ctx: CanvasRenderingContext2D,
  peg: Peg,
  W: number,
  H: number,
) {
  const x = peg.x * W;
  const y = LANE_Y * H;
  const s = W * (peg.kind === "center" ? 0.052 : 0.046); // 基準サイズ
  const stickH = s * 2.5;
  const stickW = s * 0.34;

  ctx.save();
  ctx.translate(x, y);

  // 台座の落ち影
  ctx.fillStyle = "rgba(0,0,0,0.13)";
  ctx.beginPath();
  ctx.ellipse(s * 0.1, s * 0.36, s * 1.25, s * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // 台座（丸い木の台）
  ctx.fillStyle = "#D9A05B";
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, s * 0.22, s * 1.15, s * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 棒
  ctx.fillStyle = peg.kind === "center" ? "#E5372B" : "#B3844A";
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 3;
  roundRect(ctx, -stickW / 2, -stickH, stickW, stickH + s * 0.1, stickW * 0.4);
  ctx.fill();
  ctx.stroke();

  // 中央棒は先端に玉 + 点数タグ
  if (peg.kind === "center") {
    ctx.fillStyle = "#F2B705";
    ctx.strokeStyle = PAPER;
    ctx.beginPath();
    ctx.arc(0, -stickH, stickW * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 入った輪（下から積む）
  peg.rings.forEach((rc, i) => {
    drawRing(
      ctx,
      0,
      s * 0.12 - i * s * 0.22,
      s * 0.95,
      1,
      Math.max(4, s * 0.28),
      rc.main,
    );
  });

  ctx.restore();
}

/* ---------- 効果音 ---------- */

type SoundKind = "throw" | "hit" | "perfect" | "miss";

function playSound(ac: AudioContext, kind: SoundKind) {
  if (kind === "throw") {
    playBlips(ac, [{ at: 0, from: 320, to: 900, dur: 0.16, type: "sine", vol: 0.45 }]);
  } else if (kind === "hit") {
    // 木の「カコン」
    playBlips(ac, [
      { at: 0, from: 880, to: 520, dur: 0.07, type: "square", vol: 0.55 },
      { at: 0.07, from: 660, to: 440, dur: 0.09, type: "square", vol: 0.4 },
    ]);
  } else if (kind === "perfect") {
    playBlips(ac, [
      { at: 0, from: 660, to: 880, dur: 0.09, type: "triangle", vol: 1 },
      { at: 0.08, from: 880, to: 1320, dur: 0.09, type: "triangle", vol: 0.9 },
      { at: 0.16, from: 1100, to: 1760, dur: 0.14, type: "triangle", vol: 0.9 },
    ]);
  } else {
    playBlips(ac, [{ at: 0, from: 240, to: 90, dur: 0.16, type: "sine", vol: 0.8 }]);
  }
}

/* ---------- オカンのセリフ ---------- */

const OKAN_LINES: Record<OkanMood, string[]> = {
  happy: ["入った入った！", "ええコントロールや！", "うまいなぁ！"],
  great: ["ど真ん中ー！！", "パーフェクトや！", "プロなん！？"],
  miss: ["おしいなぁ！", "先読みやで先読み！", "つぎつぎ！"],
};

/* ============================================================
 * コンポーネント本体
 * ============================================================ */

export default function RingTossGameCanvas({
  playing,
  throwsTotal = 5,
  onScoreChange,
  onThrowsChange,
  onEnd,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const sizeRef = useRef({ W: 0, H: 0 });
  const playingRef = useRef(playing);
  const fontRef = useRef("sans-serif");
  // pointerdown で ensure した AudioContext（着地時の効果音もここから鳴らす）
  const lastAcRef = useRef<AudioContext | null>(null);

  const { ensure: ensureAudio } = useGameAudio();
  const { reaction, show: showOkan } = useOkanReaction(OKAN_LINES);

  const cbRef = useRef({ onScoreChange, onThrowsChange, onEnd });
  useEffect(() => {
    cbRef.current = { onScoreChange, onThrowsChange, onEnd };
  });

  useEffect(() => {
    playingRef.current = playing;
    const w = worldRef.current;
    if (playing && w) w.started = true;
  }, [playing]);

  /* ----- メインループ ----- */
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    fontRef.current = resolveMaruFont(wrap);

    const world = createWorld(throwsTotal);
    worldRef.current = world;

    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = wrap.clientWidth;
      const H = wrap.clientHeight;
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      sizeRef.current = { W, H };
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const resolveLanding = (ring: ThrowRing, now: number) => {
      const { W, H } = sizeRef.current;

      // 一番近い棒を探す
      let hitPeg: Peg | null = null;
      let bestD = Infinity;
      for (const p of world.pegs) {
        const d = Math.abs(p.x * W - ring.tx);
        if (d < bestD) {
          bestD = d;
          hitPeg = p;
        }
      }

      let points = 0;
      let text = "";
      if (hitPeg && hitPeg.kind === "center") {
        if (bestD <= W * 0.032) {
          points = 50;
          text = "ど真ん中！";
        } else if (bestD <= W * 0.065) {
          points = 30;
        }
      } else if (hitPeg && bestD <= W * 0.055) {
        points = 10;
      }

      if (points > 0 && hitPeg) {
        world.hits += 1;
        world.best = Math.max(world.best, points);
        world.score += points;
        cbRef.current.onScoreChange(world.score);
        hitPeg.rings.push({ main: ring.main, deep: ring.deep });

        const px = hitPeg.x * W;
        const py = LANE_Y * H;
        if (points === 50) {
          spawnConfetti(world.particles, px, py, ring.main, ring.deep, 16);
          spawnStars(world.particles, px, py, 6);
        } else {
          spawnStars(world.particles, px, py, 4);
        }
        world.floats.push({
          x: px,
          y: py - H * 0.09,
          vy: -H * 0.09,
          text: text ? `${text} +${points}` : `+${points}`,
          color: points === 50 ? "#B3221B" : "#2F7E3B",
          life: 0.9,
          maxLife: 0.9,
          size: Math.max(15, W * (points === 50 ? 0.06 : 0.05)),
        });
        const acx = lastAcRef.current;
        if (acx) playSound(acx, points === 50 ? "perfect" : "hit");
        showOkan(points === 50 ? "great" : "happy");
        world.flying = null;
      } else {
        // ミス: 輪がはねて転がる
        ring.bounce = { vx: rand(-40, 40), vy: -H * rand(0.25, 0.35), life: 0.7 };
        world.floats.push({
          x: ring.tx,
          y: ring.ty - 16,
          vy: -H * 0.05,
          text: "カラン…",
          color: "rgba(58,46,42,0.55)",
          life: 0.6,
          maxLife: 0.6,
          size: Math.max(12, W * 0.04),
        });
        const acx = lastAcRef.current;
        if (acx) playSound(acx, "miss");
        showOkan("miss");
      }

      // 投げ終わり処理
      world.throwsLeft -= 1;
      cbRef.current.onThrowsChange(world.throwsLeft);
      if (world.throwsLeft <= 0) {
        world.endAt = now + 1100;
      }
      // 投げるたびに棒が少し速くなる
      world.swingSpeed = 1.5 + world.thrown * 0.28;
    };

    const update = (dt: number, now: number) => {
      const { W, H } = sizeRef.current;
      void W;
      void H;

      if (world.started && !world.ended) {
        // 中央棒のスライド
        world.swingT += dt * world.swingSpeed;
        const center = world.pegs[1];
        center.x = center.baseX + Math.sin(world.swingT) * 0.3;

        if (world.endAt > 0 && now >= world.endAt) {
          world.ended = true;
          cbRef.current.onEnd(world.score, { hits: world.hits, best: world.best });
        }
      }

      // 飛行中の輪
      const fl = world.flying;
      if (fl) {
        if (fl.bounce) {
          fl.bounce.life -= dt;
          fl.tx += fl.bounce.vx * dt;
          fl.ty += fl.bounce.vy * dt;
          fl.bounce.vy += 900 * dt;
          if (fl.bounce.life <= 0) world.flying = null;
        } else {
          fl.t += dt / FLY_DUR;
          if (fl.t >= 1) {
            fl.t = 1;
            resolveLanding(fl, now);
          }
        }
      }

      // パーティクル
      const G = 620;
      for (let i = world.particles.length - 1; i >= 0; i--) {
        const p = world.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          world.particles.splice(i, 1);
          continue;
        }
        if (p.kind === "confetti" || p.kind === "star") p.vy += G * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
      }

      updateFloatTexts(world.floats, dt);
    };

    const render = () => {
      const { W, H } = sizeRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 背景: 奥の壁
      ctx.fillStyle = "#F3E6C2";
      ctx.fillRect(0, 0, W, H * 0.44);
      // テントの垂れ幕（緑ストライプ）
      const stW = W / 9;
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#3FA34D" : PAPER;
        ctx.fillRect(i * stW, 0, stW + 1, H * 0.075);
      }
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      ctx.fillRect(0, H * 0.075, W, 4);

      // 床（手前ほど広い縁台 = 奥行き）
      ctx.fillStyle = "#EADCB4";
      ctx.fillRect(0, H * 0.44, W, H * 0.56);
      // 床板の目地（パースの効いた横線）
      ctx.strokeStyle = "rgba(58,46,42,0.12)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const yy = H * (0.5 + i * i * 0.022 + i * 0.03);
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(W, yy);
        ctx.stroke();
      }

      // 棒レーンの長い台
      ctx.fillStyle = "rgba(0,0,0,0.1)";
      ctx.fillRect(W * 0.04, H * (LANE_Y + 0.045), W * 0.92, 8);
      ctx.fillStyle = "#D9A05B";
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 3;
      roundRect(ctx, W * 0.04, H * (LANE_Y + 0.02), W * 0.92, H * 0.035, 8);
      ctx.fill();
      ctx.stroke();

      // 棒
      for (const p of world.pegs) drawPeg(ctx, p, W, H);

      // 手前の投げ位置マーク
      ctx.strokeStyle = "rgba(58,46,42,0.25)";
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(W * 0.2, H * 0.9);
      ctx.lineTo(W * 0.8, H * 0.9);
      ctx.stroke();
      ctx.setLineDash([]);

      // 残りの輪（手前に積んで見せる）。飛行中の1本はスタックから除く
      const inFlight = world.flying && !world.flying.bounce ? 1 : 0;
      const stackN = Math.max(0, world.throwsLeft - inFlight);
      for (let i = 0; i < stackN; i++) {
        const rc = RING_COLORS[(world.thrown + i) % RING_COLORS.length];
        drawRing(
          ctx,
          W * 0.87,
          H * 0.94 - i * H * 0.018,
          W * 0.06,
          1,
          Math.max(5, W * 0.02),
          rc.main,
        );
      }

      // 飛行中の輪
      const fl = world.flying;
      if (fl) {
        let x: number;
        let y: number;
        let scale: number;
        let squash: number;
        if (fl.bounce) {
          x = fl.tx;
          y = fl.ty;
          scale = 0.55;
          squash = 1;
        } else {
          const t = fl.t;
          x = fl.sx + (fl.tx - fl.sx) * t;
          y = fl.sy + (fl.ty - fl.sy) * t - H * 0.22 * Math.sin(Math.PI * t);
          scale = 1 - 0.45 * t;
          squash = Math.min(1, t * 1.15);
        }
        // 飛行中の落ち影（床の上）
        if (!fl.bounce) {
          const shadowY = fl.sy + (LANE_Y * H + H * 0.03 - fl.sy) * fl.t;
          ctx.fillStyle = "rgba(0,0,0,0.1)";
          ctx.beginPath();
          ctx.ellipse(x, shadowY, W * 0.05 * scale, W * 0.016 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        drawRing(ctx, x, y, W * 0.085 * scale, squash, Math.max(5, W * 0.028 * scale), fl.main);
      }

      // パーティクル
      for (const p of world.particles) {
        const a = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (p.kind === "star") {
          drawStar(ctx, 0, 0, p.size, p.color);
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        }
        ctx.restore();
      }

      renderFloatTexts(ctx, world.floats, fontRef.current);
    };

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      update(dt, now);
      render();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [throwsTotal]);

  /* ----- 入力 ----- */

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    const canvas = canvasRef.current;
    if (!world || !canvas || !playingRef.current || world.ended) return;
    if (world.flying || world.throwsLeft <= 0) return; // 飛行中は投げられない

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const { W, H } = sizeRef.current;

    lastAcRef.current = ensureAudio();

    const rc = RING_COLORS[world.thrown % RING_COLORS.length];
    world.thrown += 1;
    world.flying = {
      sx: W * 0.87,
      sy: H * 0.94,
      tx: Math.max(W * 0.06, Math.min(W * 0.94, x)),
      ty: LANE_Y * H + H * 0.015, // 着地は棒レーンの足元
      t: 0,
      main: rc.main,
      deep: rc.deep,
    };
    if (lastAcRef.current) playSound(lastAcRef.current, "throw");
  };

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
        aria-label="わなげゲームのステージ"
      />
      <OkanCorner reaction={reaction} />
    </div>
  );
}
