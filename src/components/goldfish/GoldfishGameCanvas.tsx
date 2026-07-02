"use client";

import { useEffect, useRef } from "react";
import {
  PAPER,
  rand,
  roundRect,
  resolveMaruFont,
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
 * 金魚すくいゲーム Canvas 本体
 * - 上から見た水槽。金魚がふらふら泳ぎ、ポイ（ポインタ追従）でタップすくい
 * - ポイは紙なので、すくうたびに破れていく（ミスでも少し破れる）
 * - ポイ3枚。全部破れるか60秒で終了。黒デメキンは速いが高得点
 * - すくった金魚は右上のお椀へ飛んでいく
 * ============================================================ */

export type GoldfishStats = { caught: number; scoops: number };

type Props = {
  playing: boolean;
  /** 制限時間（秒） */
  duration?: number;
  onScoreChange: (score: number) => void;
  onTimeChange: (secondsLeft: number) => void;
  /** ポイ残数の変化（破れた瞬間に呼ばれる） */
  onPoiChange: (poisLeft: number) => void;
  onEnd: (finalScore: number, stats: GoldfishStats) => void;
};

/* ---------- 金魚の定義 ---------- */

type FishKind = "red" | "yellow" | "black";

const FISH_CONF: Record<
  FishKind,
  {
    points: number;
    size: number; // 体の半径（幅比）
    speed: number; // 通常速度（幅比/秒）
    cost: number; // すくった時のポイ消耗
    count: number; // 水槽内の匹数
    main: string;
    deep: string;
  }
> = {
  red: { points: 10, size: 0.052, speed: 0.09, cost: 20, count: 6, main: "#E5372B", deep: "#B3221B" },
  yellow: { points: 20, size: 0.048, speed: 0.13, cost: 26, main: "#F2B705", deep: "#C79403", count: 3 },
  black: { points: 50, size: 0.05, speed: 0.185, cost: 36, count: 1, main: "#3A2E2A", deep: "#241C19" },
};

const MISS_COST = 10; // 空振りでもポイは少し破れる
const POI_MAX = 100;

type Fish = {
  kind: FishKind;
  x: number; // px
  y: number;
  ang: number;
  targetAng: number;
  turnT: number;
  wigglePhase: number;
  fleeing: boolean;
};

type Tear = { dx: number; dy: number; ang: number; len: number };

type FlyFish = {
  kind: FishKind;
  sx: number;
  sy: number;
  t: number; // 0..1
};

type World = {
  fish: Fish[];
  respawns: { kind: FishKind; at: number }[];
  particles: Particle[];
  floats: FloatText[];
  flyers: FlyFish[];
  score: number;
  caught: number;
  bowlCount: number;
  scoops: number;
  poisLeft: number;
  poiDur: number;
  poiTears: Tear[];
  poiBrokenUntil: number; // この時刻までポイ張り替え中（すくえない）
  scoopAnimT: number;
  pointer: { x: number; y: number };
  started: boolean;
  startAt: number;
  lastSec: number;
  ended: boolean;
  endAt: number; // ポイ全滅時の終了予約（演出待ち）
};

function makeFish(kind: FishKind, W: number, H: number, atEdge: boolean): Fish {
  const m = W * 0.12;
  return {
    kind,
    x: atEdge ? (Math.random() < 0.5 ? m : W - m) : rand(m, W - m),
    y: atEdge ? rand(H * 0.2, H * 0.8) : rand(H * 0.16, H * 0.84),
    ang: rand(0, Math.PI * 2),
    targetAng: rand(0, Math.PI * 2),
    turnT: rand(0.4, 1.2),
    wigglePhase: rand(0, Math.PI * 2),
    fleeing: false,
  };
}

function createWorld(W: number, H: number): World {
  const fish: Fish[] = [];
  (Object.keys(FISH_CONF) as FishKind[]).forEach((kind) => {
    for (let i = 0; i < FISH_CONF[kind].count; i++) {
      fish.push(makeFish(kind, W || 300, H || 400, false));
    }
  });
  return {
    fish,
    respawns: [],
    particles: [],
    floats: [],
    flyers: [],
    score: 0,
    caught: 0,
    bowlCount: 0,
    scoops: 0,
    poisLeft: 3,
    poiDur: POI_MAX,
    poiTears: [],
    poiBrokenUntil: 0,
    scoopAnimT: 0,
    pointer: { x: (W || 300) / 2, y: (H || 400) * 0.7 },
    started: false,
    startAt: 0,
    lastSec: -1,
    ended: false,
    endAt: 0,
  };
}

const angDiff = (a: number, b: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/* ---------- 描画 ---------- */

/** 金魚（上から見た切り紙風） */
function drawFish(
  ctx: CanvasRenderingContext2D,
  f: Fish,
  W: number,
  now: number,
  alpha = 1,
) {
  const conf = FISH_CONF[f.kind];
  const r = conf.size * W;
  const wig = Math.sin(now / 90 + f.wigglePhase) * (f.fleeing ? 0.5 : 0.3);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(f.x, f.y);
  ctx.rotate(f.ang);

  // 水底への落ち影（深さの表現）
  ctx.fillStyle = "rgba(31,82,136,0.25)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.15, r * 0.55, r * 1.15, r * 0.75, 0, 0, Math.PI * 2);
  ctx.fill();

  // 尾びれ（左右にゆらゆら）
  ctx.save();
  ctx.translate(-r * 0.85, 0);
  ctx.rotate(wig);
  ctx.fillStyle = conf.main;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = Math.max(1.5, r * 0.12);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-r * 1.1, -r * 0.85, -r * 1.35, -r * 0.35);
  ctx.quadraticCurveTo(-r * 0.85, 0, -r * 1.35, r * 0.35);
  ctx.quadraticCurveTo(-r * 1.1, r * 0.85, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 胴体
  ctx.fillStyle = conf.main;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.05, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 胸びれ
  ctx.fillStyle = conf.deep;
  ctx.beginPath();
  ctx.ellipse(r * 0.1, -r * 0.62, r * 0.3, r * 0.16, -0.5, 0, Math.PI * 2);
  ctx.ellipse(r * 0.1, r * 0.62, r * 0.3, r * 0.16, 0.5, 0, Math.PI * 2);
  ctx.fill();

  // 目（デメキンは大きく飛び出す）
  const eyeR = f.kind === "black" ? r * 0.24 : r * 0.13;
  const eyeY = f.kind === "black" ? r * 0.5 : r * 0.34;
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.arc(r * 0.55, -eyeY, eyeR, 0, Math.PI * 2);
  ctx.arc(r * 0.55, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#241C19";
  ctx.beginPath();
  ctx.arc(r * 0.6, -eyeY, eyeR * 0.5, 0, Math.PI * 2);
  ctx.arc(r * 0.6, eyeY, eyeR * 0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** ポイ（柄つきの紙すくい） */
function drawPoi(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  R: number,
  dur: number,
  tears: Tear[],
  broken: boolean,
  scoopScale: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scoopScale, scoopScale);

  // 落ち影
  ctx.fillStyle = "rgba(31,82,136,0.28)";
  ctx.beginPath();
  ctx.ellipse(R * 0.12, R * 0.18, R * 1.02, R * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();

  // 柄（右下へ）
  ctx.strokeStyle = "#E5372B";
  ctx.lineWidth = R * 0.22;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(R * 0.8, R * 0.8);
  ctx.lineTo(R * 1.75, R * 1.75);
  ctx.stroke();
  ctx.strokeStyle = "#B3221B";
  ctx.lineWidth = R * 0.09;
  ctx.beginPath();
  ctx.moveTo(R * 0.9, R * 0.9);
  ctx.lineTo(R * 1.7, R * 1.7);
  ctx.stroke();

  // 紙の膜（破れていないときだけ）
  if (!broken) {
    ctx.fillStyle = PAPER;
    ctx.globalAlpha = 0.42 + 0.5 * (dur / POI_MAX);
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // 破れ目（水色が透ける切れ込み）
    for (const t of tears) {
      ctx.save();
      ctx.translate(t.dx * R, t.dy * R);
      ctx.rotate(t.ang);
      ctx.fillStyle = "#8FCAE4";
      ctx.beginPath();
      ctx.moveTo(-t.len * R, 0);
      ctx.lineTo(-t.len * R * 0.3, -t.len * R * 0.28);
      ctx.lineTo(t.len * R * 0.4, -t.len * R * 0.1);
      ctx.lineTo(t.len * R, 0);
      ctx.lineTo(t.len * R * 0.2, t.len * R * 0.3);
      ctx.lineTo(-t.len * R * 0.4, t.len * R * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // 枠（赤いリング・白フチ）
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = R * 0.3;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#E5372B";
  ctx.lineWidth = R * 0.18;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/* ---------- 効果音 ---------- */

type SoundKind = "catch" | "great" | "splash" | "rip";

function playSound(ac: AudioContext, kind: SoundKind) {
  if (kind === "catch") {
    playBlips(ac, [
      { at: 0, from: 520, to: 1040, dur: 0.09, type: "triangle", vol: 1 },
      { at: 0.06, from: 780, to: 1560, dur: 0.09, type: "triangle", vol: 0.8 },
    ]);
  } else if (kind === "great") {
    playBlips(ac, [
      { at: 0, from: 520, to: 1040, dur: 0.08, type: "triangle", vol: 1 },
      { at: 0.07, from: 660, to: 1320, dur: 0.08, type: "triangle", vol: 0.9 },
      { at: 0.14, from: 880, to: 1760, dur: 0.12, type: "triangle", vol: 0.9 },
    ]);
  } else if (kind === "splash") {
    // 空振り: 「ちゃぽん」
    playBlips(ac, [
      { at: 0, from: 300, to: 90, dur: 0.12, type: "sine", vol: 0.9 },
      { at: 0.05, from: 700, to: 300, dur: 0.08, type: "sine", vol: 0.35 },
    ]);
  } else {
    // ポイが破れる: 「ビリッ」
    playBlips(ac, [
      { at: 0, from: 340, to: 60, dur: 0.22, type: "sawtooth", vol: 0.7 },
      { at: 0.02, from: 520, to: 120, dur: 0.16, type: "square", vol: 0.25 },
    ]);
  }
}

/* ---------- オカンのセリフ ---------- */

const OKAN_LINES: Record<OkanMood, string[]> = {
  happy: ["うまいうまい！", "ええ手つきや！", "その調子や！"],
  great: ["大物やー！！", "デメキンすごい！", "名人ちゃう！？"],
  miss: ["あぁ〜ポイが！", "そーっとやで！", "落ちついていこ！"],
};

/* ============================================================
 * コンポーネント本体
 * ============================================================ */

export default function GoldfishGameCanvas({
  playing,
  duration = 60,
  onScoreChange,
  onTimeChange,
  onPoiChange,
  onEnd,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const sizeRef = useRef({ W: 0, H: 0 });
  const playingRef = useRef(playing);
  const fontRef = useRef("sans-serif");

  const { ensure: ensureAudio } = useGameAudio();
  const { reaction, show: showOkan } = useOkanReaction(OKAN_LINES);

  const cbRef = useRef({ onScoreChange, onTimeChange, onPoiChange, onEnd });
  useEffect(() => {
    cbRef.current = { onScoreChange, onTimeChange, onPoiChange, onEnd };
  });

  useEffect(() => {
    playingRef.current = playing;
    const w = worldRef.current;
    if (playing && w && !w.started) {
      w.started = true;
      w.startAt = performance.now();
      w.lastSec = -1;
    }
  }, [playing]);

  /* ----- メインループ ----- */
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    fontRef.current = resolveMaruFont(wrap);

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

    const world = createWorld(sizeRef.current.W, sizeRef.current.H);
    worldRef.current = world;

    const bowlPos = () => {
      const { W, H } = sizeRef.current;
      return { x: W * 0.85, y: H * 0.1 };
    };

    const finish = () => {
      if (world.ended) return;
      world.ended = true;
      cbRef.current.onEnd(world.score, {
        caught: world.caught,
        scoops: world.scoops,
      });
    };

    const update = (dt: number, now: number) => {
      const { W, H } = sizeRef.current;

      // タイマー
      if (world.started && !world.ended) {
        const remain = duration - (now - world.startAt) / 1000;
        const sec = Math.max(0, Math.ceil(remain));
        if (sec !== world.lastSec) {
          world.lastSec = sec;
          cbRef.current.onTimeChange(sec);
        }
        if (remain <= 0) finish();
        if (world.endAt > 0 && now >= world.endAt) finish();
      }

      if (world.scoopAnimT > 0) world.scoopAnimT = Math.max(0, world.scoopAnimT - dt);

      // 金魚の遊泳（終了後は静止）
      if (!world.ended) {
        for (const f of world.fish) {
          const conf = FISH_CONF[f.kind];
          const r = conf.size * W;

          // ポイが近いと逃げる
          const dx = f.x - world.pointer.x;
          const dy = f.y - world.pointer.y;
          const fleeR = W * 0.22;
          f.fleeing = dx * dx + dy * dy < fleeR * fleeR;
          if (f.fleeing) {
            f.targetAng = Math.atan2(dy, dx);
          } else {
            f.turnT -= dt;
            if (f.turnT <= 0) {
              f.targetAng = f.ang + rand(-1.3, 1.3);
              f.turnT = rand(0.5, 1.5);
            }
          }

          // 壁ぎわでは中央へ
          const m = W * 0.09 + r;
          if (f.x < m || f.x > W - m || f.y < H * 0.08 + r || f.y > H * 0.92 - r) {
            f.targetAng = Math.atan2(H * 0.5 - f.y, W * 0.5 - f.x);
          }

          const turnRate = f.fleeing ? 9 : 3.2;
          const d = angDiff(f.ang, f.targetAng);
          f.ang += Math.max(-turnRate * dt, Math.min(turnRate * dt, d));

          const sp = conf.speed * W * (f.fleeing ? 2.1 : 1);
          f.x += Math.cos(f.ang) * sp * dt;
          f.y += Math.sin(f.ang) * sp * dt;
          f.x = Math.max(m, Math.min(W - m, f.x));
          f.y = Math.max(H * 0.08 + r, Math.min(H * 0.92 - r, f.y));
        }

        // リスポーン
        for (let i = world.respawns.length - 1; i >= 0; i--) {
          if (now >= world.respawns[i].at) {
            world.fish.push(makeFish(world.respawns[i].kind, W, H, true));
            world.respawns.splice(i, 1);
          }
        }
      }

      // すくった金魚がお椀へ飛ぶ
      const bowl = bowlPos();
      for (let i = world.flyers.length - 1; i >= 0; i--) {
        const fl = world.flyers[i];
        fl.t += dt / 0.55;
        if (fl.t >= 1) {
          world.flyers.splice(i, 1);
          world.bowlCount += 1;
          // お椀に着水
          for (let k = 0; k < 4; k++) {
            world.particles.push({
              kind: "drop",
              x: bowl.x + rand(-8, 8),
              y: bowl.y + rand(-4, 4),
              vx: rand(-30, 30),
              vy: rand(-70, -30),
              rot: 0,
              vrot: 0,
              life: rand(0.25, 0.4),
              maxLife: 0.4,
              size: rand(2.5, 4.5),
              color: "#8FCAE4",
            });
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
        if (p.kind === "confetti" || p.kind === "drop" || p.kind === "shred") {
          p.vy += G * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        if (p.kind === "ripple") p.size += 170 * dt;
      }

      updateFloatTexts(world.floats, dt);
    };

    const render = (now: number) => {
      const { W, H } = sizeRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 水槽のフチ（木の台）
      ctx.fillStyle = "#EADCB4";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(0,0,0,0.07)";
      ctx.fillRect(0, 0, W, H * 0.02);

      // 水面
      const mx = W * 0.045;
      ctx.fillStyle = "#A9D9EC";
      roundRect(ctx, mx, H * 0.04, W - mx * 2, H * 0.92, 18);
      ctx.fill();
      // 内側の影（水の深み）
      ctx.strokeStyle = "rgba(31,82,136,0.22)";
      ctx.lineWidth = 6;
      roundRect(ctx, mx + 3, H * 0.04 + 3, W - mx * 2 - 6, H * 0.92 - 6, 15);
      ctx.stroke();

      // 漂う波紋（切り紙の波線）
      ctx.save();
      ctx.beginPath();
      roundRect(ctx, mx, H * 0.04, W - mx * 2, H * 0.92, 18);
      ctx.clip();
      ctx.strokeStyle = "rgba(255,253,245,0.45)";
      ctx.lineWidth = 3;
      for (let row = 0; row < 4; row++) {
        const yy = H * (0.16 + row * 0.22) + Math.sin(now / 1400 + row * 1.7) * 6;
        const drift = ((now / 40 + row * 60) % (W * 0.36)) - W * 0.18;
        for (let k = -1; k < 4; k++) {
          const cx = k * W * 0.36 + drift;
          ctx.beginPath();
          ctx.arc(cx, yy, W * 0.075, Math.PI * 0.15, Math.PI * 0.85, true);
          ctx.stroke();
        }
      }
      ctx.restore();

      // 金魚
      for (const f of world.fish) drawFish(ctx, f, W, now);

      // お椀（すくった金魚入れ）
      const bowl = bowlPos();
      ctx.fillStyle = "rgba(31,82,136,0.2)";
      ctx.beginPath();
      ctx.ellipse(bowl.x + 3, bowl.y + 5, W * 0.1, W * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PAPER;
      ctx.beginPath();
      ctx.ellipse(bowl.x, bowl.y, W * 0.1, W * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#8FCAE4";
      ctx.beginPath();
      ctx.ellipse(bowl.x, bowl.y, W * 0.078, W * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#E5372B";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(bowl.x, bowl.y, W * 0.1, W * 0.055, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (world.bowlCount > 0) {
        ctx.font = `bold ${Math.max(13, W * 0.045)}px ${fontRef.current}`;
        ctx.textAlign = "center";
        ctx.lineWidth = 4;
        ctx.strokeStyle = PAPER;
        ctx.strokeText(`×${world.bowlCount}`, bowl.x, bowl.y + W * 0.02);
        ctx.fillStyle = "#B3221B";
        ctx.fillText(`×${world.bowlCount}`, bowl.x, bowl.y + W * 0.02);
      }

      // 飛んでいく金魚（放物線 + 縮小）
      for (const fl of world.flyers) {
        const t = Math.min(1, fl.t);
        const x = fl.sx + (bowl.x - fl.sx) * t;
        const lift = -H * 0.16 * Math.sin(Math.PI * t);
        const y = fl.sy + (bowl.y - fl.sy) * t + lift;
        const fake: Fish = {
          kind: fl.kind,
          x,
          y,
          ang: -Math.PI / 3 + t * 2.2,
          targetAng: 0,
          turnT: 0,
          wigglePhase: 0,
          fleeing: true,
        };
        ctx.save();
        const s = 1 - t * 0.45;
        ctx.translate(x, y);
        ctx.scale(s, s);
        ctx.translate(-x, -y);
        drawFish(ctx, fake, W, now, 1);
        ctx.restore();
      }

      // パーティクル
      for (const p of world.particles) {
        const a = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        if (p.kind === "ripple") {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size, p.size * 0.62, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === "drop") {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "shred" || p.kind === "confetti") {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        }
        ctx.restore();
      }

      // ポイ（張り替え中は薄く）
      const broken = now < world.poiBrokenUntil;
      const gameover = world.poisLeft <= 0;
      if (!gameover || broken) {
        const R = W * 0.105;
        const scale = 1 - 0.1 * Math.sin(Math.PI * (1 - world.scoopAnimT / 0.16)) * (world.scoopAnimT > 0 ? 1 : 0);
        ctx.save();
        if (broken) ctx.globalAlpha = 0.45;
        drawPoi(
          ctx,
          world.pointer.x,
          world.pointer.y,
          R,
          world.poiDur,
          world.poiTears,
          broken || gameover,
          scale,
        );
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
      render(now);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [duration]);

  /* ----- 入力 ----- */

  const toLocal = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    if (!world) return;
    world.pointer = toLocal(e);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    if (!world || !playingRef.current || world.ended || world.poisLeft <= 0) return;
    const now = performance.now();
    if (now < world.poiBrokenUntil) return; // ポイ張り替え中

    const { W, H } = sizeRef.current;
    const pos = toLocal(e);
    world.pointer = pos;
    world.scoops += 1;
    world.scoopAnimT = 0.16;

    const ac = ensureAudio();

    // 波紋
    world.particles.push({
      kind: "ripple",
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      life: 0.35,
      maxLife: 0.35,
      size: W * 0.05,
      color: "rgba(255,253,245,0.8)",
    });

    // ポイ範囲内の金魚を判定（中心に近いものを1匹）
    const R = W * 0.105 * 0.82;
    let hit: Fish | null = null;
    let best = Infinity;
    for (const f of world.fish) {
      const dx = f.x - pos.x;
      const dy = f.y - pos.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= R * R && d2 < best) {
        best = d2;
        hit = f;
      }
    }

    let cost = MISS_COST;
    if (hit) {
      const conf = FISH_CONF[hit.kind];
      cost = conf.cost;
      world.caught += 1;
      world.score += conf.points;
      cbRef.current.onScoreChange(world.score);

      world.fish.splice(world.fish.indexOf(hit), 1);
      world.respawns.push({ kind: hit.kind, at: now + rand(1400, 2600) });
      world.flyers.push({ kind: hit.kind, sx: hit.x, sy: hit.y, t: 0 });

      // しぶき
      for (let k = 0; k < 7; k++) {
        world.particles.push({
          kind: "drop",
          x: pos.x + rand(-10, 10),
          y: pos.y + rand(-6, 6),
          vx: rand(-70, 70),
          vy: rand(-190, -80),
          rot: 0,
          vrot: 0,
          life: rand(0.3, 0.5),
          maxLife: 0.5,
          size: rand(2.5, 5),
          color: "#8FCAE4",
        });
      }
      world.floats.push({
        x: pos.x,
        y: pos.y - R - 10,
        vy: -H * 0.09,
        text: `+${conf.points}`,
        color: conf.deep,
        life: 0.8,
        maxLife: 0.8,
        size: Math.max(16, W * 0.06),
      });

      const isGreat = hit.kind === "black";
      if (ac) playSound(ac, isGreat ? "great" : "catch");
      showOkan(isGreat ? "great" : "happy");
    } else {
      world.floats.push({
        x: pos.x,
        y: pos.y - 14,
        vy: -H * 0.05,
        text: "ちゃぽん",
        color: "rgba(31,82,136,0.6)",
        life: 0.5,
        maxLife: 0.5,
        size: Math.max(12, W * 0.04),
      });
      if (ac) playSound(ac, "splash");
    }

    // ポイの消耗と破れ目の追加
    const before = world.poiDur;
    world.poiDur = Math.max(0, world.poiDur - cost);
    const tearSteps = Math.floor((before - world.poiDur) / 14) + (hit ? 1 : 0);
    for (let k = 0; k < tearSteps; k++) {
      const ang = rand(0, Math.PI * 2);
      const dist = rand(0.1, 0.6);
      world.poiTears.push({
        dx: Math.cos(ang) * dist,
        dy: Math.sin(ang) * dist,
        ang: rand(0, Math.PI),
        len: rand(0.16, 0.3),
      });
    }

    // ポイが破れた
    if (world.poiDur <= 0) {
      world.poisLeft -= 1;
      cbRef.current.onPoiChange(world.poisLeft);
      if (ac) playSound(ac, "rip");
      showOkan("miss");

      // 紙くずが舞う
      for (let k = 0; k < 10; k++) {
        world.particles.push({
          kind: "shred",
          x: pos.x + rand(-12, 12),
          y: pos.y + rand(-12, 12),
          vx: rand(-90, 90),
          vy: rand(-180, -40),
          rot: rand(0, Math.PI * 2),
          vrot: rand(-7, 7),
          life: rand(0.5, 0.8),
          maxLife: 0.8,
          size: rand(5, 9),
          color: PAPER,
        });
      }
      world.floats.push({
        x: pos.x,
        y: pos.y - 30,
        vy: -H * 0.06,
        text: "ビリッ！",
        color: "#B3221B",
        life: 0.8,
        maxLife: 0.8,
        size: Math.max(16, W * 0.055),
      });

      if (world.poisLeft > 0) {
        // 張り替え（少しの間すくえない）
        world.poiBrokenUntil = now + 700;
        world.poiDur = POI_MAX;
        world.poiTears = [];
      } else {
        // 全滅 → 演出を見せてから終了
        world.poiBrokenUntil = now + 9999;
        world.endAt = now + 900;
      }
    }
  };

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        className="absolute inset-0 h-full w-full cursor-none touch-none"
        aria-label="金魚すくいゲームのステージ"
      />
      <OkanCorner reaction={reaction} />
    </div>
  );
}
