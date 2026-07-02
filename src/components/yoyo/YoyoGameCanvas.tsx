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
 * ヨーヨーつりゲーム Canvas 本体
 * - 上からぶら下がった「こより」が振り子のようにゆれる
 * - タップでこよりがのびて、先のフックがヨーヨーの輪ゴムを狙う
 * - キャッチ成功は何度でもOK。空振りは水にぬれて、こよりが切れる（5本）
 * - 金のヨーヨーはレアで高得点
 * ============================================================ */

export type YoyoStats = { caught: number; drops: number };

type Props = {
  playing: boolean;
  /** 制限時間（秒） */
  duration?: number;
  onScoreChange: (score: number) => void;
  onTimeChange: (secondsLeft: number) => void;
  /** こより残数の変化 */
  onStringChange: (stringsLeft: number) => void;
  onEnd: (finalScore: number, stats: YoyoStats) => void;
};

const WATER_Y = 0.42; // 水面のy（高さ比）
const PIVOT_Y = 0.045; // こよりの支点
const IDLE_LEN = 0.2; // ゆれている時のこよりの長さ（高さ比）
const STRINGS = 5;

type YoyoKind = "red" | "blue" | "green" | "gold";

const YOYO_CONF: Record<
  YoyoKind,
  { points: number; main: string; deep: string; speed: number; weight: number }
> = {
  red: { points: 10, main: "#E5372B", deep: "#B3221B", speed: 0.045, weight: 4 },
  blue: { points: 10, main: "#2B6CB0", deep: "#1F5288", speed: 0.05, weight: 4 },
  green: { points: 20, main: "#3FA34D", deep: "#2F7E3B", speed: 0.075, weight: 3 },
  gold: { points: 50, main: "#F2B705", deep: "#C79403", speed: 0.115, weight: 1 },
};

const YOYO_POOL: YoyoKind[] = (Object.keys(YOYO_CONF) as YoyoKind[]).flatMap(
  (k) => Array(YOYO_CONF[k].weight).fill(k) as YoyoKind[],
);

type Yoyo = {
  kind: YoyoKind;
  x: number; // 幅比
  y: number; // 高さ比（水面基準の中心）
  dir: 1 | -1;
  bobPhase: number;
};

type Hook =
  | { state: "swing" }
  | { state: "shoot"; len: number; ang: number } // ang固定でのびる
  | { state: "retract"; len: number; ang: number; caught: Yoyo | null };

type World = {
  yoyos: Yoyo[];
  respawns: { at: number }[];
  particles: Particle[];
  floats: FloatText[];
  hook: Hook;
  swingT: number;
  score: number;
  caught: number;
  drops: number;
  stringsLeft: number;
  stringBrokenUntil: number; // こより交換中
  started: boolean;
  startAt: number;
  lastSec: number;
  ended: boolean;
  endAt: number;
};

function makeYoyo(atEdge: boolean): Yoyo {
  const kind = YOYO_POOL[Math.floor(Math.random() * YOYO_POOL.length)];
  const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  return {
    kind,
    x: atEdge ? (dir === 1 ? -0.08 : 1.08) : rand(0.1, 0.9),
    y: WATER_Y + rand(0.05, 0.42),
    dir,
    bobPhase: rand(0, Math.PI * 2),
  };
}

function createWorld(): World {
  const yoyos: Yoyo[] = [];
  for (let i = 0; i < 7; i++) yoyos.push(makeYoyo(false));
  return {
    yoyos,
    respawns: [],
    particles: [],
    floats: [],
    hook: { state: "swing" },
    swingT: 0,
    score: 0,
    caught: 0,
    drops: 0,
    stringsLeft: STRINGS,
    stringBrokenUntil: 0,
    started: false,
    startAt: 0,
    lastSec: -1,
    ended: false,
    endAt: 0,
  };
}

/** 振り子の角度（ラジアン、真下=0） */
const swingAngle = (t: number) => Math.sin(t * 1.35) * 0.52;

/* ---------- 描画 ---------- */

/** ヨーヨー（水風船）。r=半径px */
function drawYoyo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  kind: YoyoKind,
  now: number,
  withRipple: boolean,
) {
  const conf = YOYO_CONF[kind];

  ctx.save();
  ctx.translate(x, y);

  if (withRipple) {
    // 水面の波紋影
    ctx.strokeStyle = "rgba(255,253,245,0.55)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.75, r * 1.35, r * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(31,82,136,0.16)";
    ctx.beginPath();
    ctx.ellipse(0, r * 0.75, r * 1.15, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 輪ゴム（フックのねらい目）
  ctx.strokeStyle = "rgba(58,46,42,0.6)";
  ctx.lineWidth = Math.max(1.5, r * 0.09);
  ctx.beginPath();
  ctx.arc(0, -r * 1.18, r * 0.28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.92);
  ctx.lineTo(0, -r * 1.0);
  ctx.stroke();

  // 本体（白フチ）
  ctx.fillStyle = conf.main;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 縦じまもよう（切り紙の帯）
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "rgba(255,253,245,0.85)";
  ctx.fillRect(-r * 0.55, -r, r * 0.22, r * 2);
  ctx.fillRect(r * 0.2, -r, r * 0.22, r * 2);
  ctx.fillStyle = conf.deep;
  ctx.fillRect(-r * 0.12, -r, r * 0.14, r * 2);
  ctx.restore();

  // 金は星つき
  if (kind === "gold") {
    drawStar(ctx, 0, 0, r * 0.42, PAPER);
  }

  // ハイライト
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.2, r * 0.13, -0.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/* ---------- 効果音 ---------- */

type SoundKind = "shoot" | "catch" | "great" | "wet" | "snap";

function playSound(ac: AudioContext, kind: SoundKind) {
  if (kind === "shoot") {
    playBlips(ac, [{ at: 0, from: 500, to: 1100, dur: 0.1, type: "sine", vol: 0.4 }]);
  } else if (kind === "catch") {
    playBlips(ac, [
      { at: 0, from: 700, to: 1400, dur: 0.08, type: "triangle", vol: 1 },
      { at: 0.07, from: 900, to: 1800, dur: 0.1, type: "triangle", vol: 0.8 },
    ]);
  } else if (kind === "great") {
    playBlips(ac, [
      { at: 0, from: 700, to: 1400, dur: 0.08, type: "triangle", vol: 1 },
      { at: 0.08, from: 880, to: 1760, dur: 0.08, type: "triangle", vol: 0.9 },
      { at: 0.16, from: 1170, to: 2340, dur: 0.14, type: "triangle", vol: 0.9 },
    ]);
  } else if (kind === "wet") {
    playBlips(ac, [
      { at: 0, from: 320, to: 100, dur: 0.12, type: "sine", vol: 0.85 },
      { at: 0.06, from: 620, to: 240, dur: 0.08, type: "sine", vol: 0.3 },
    ]);
  } else {
    // こよりが切れる
    playBlips(ac, [
      { at: 0, from: 900, to: 200, dur: 0.08, type: "square", vol: 0.35 },
      { at: 0.05, from: 300, to: 70, dur: 0.18, type: "sawtooth", vol: 0.6 },
    ]);
  }
}

/* ---------- オカンのセリフ ---------- */

const OKAN_LINES: Record<OkanMood, string[]> = {
  happy: ["つれたつれた！", "ええタイミング！", "うまいやん！"],
  great: ["金ヨーヨーや！！", "大当たりやで！", "もってるなぁ！"],
  miss: ["こよりが〜！", "あせらんでええで", "よくねらってみ！"],
};

/* ============================================================
 * コンポーネント本体
 * ============================================================ */

export default function YoyoGameCanvas({
  playing,
  duration = 45,
  onScoreChange,
  onTimeChange,
  onStringChange,
  onEnd,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const sizeRef = useRef({ W: 0, H: 0 });
  const playingRef = useRef(playing);
  const fontRef = useRef("sans-serif");
  const lastAcRef = useRef<AudioContext | null>(null);

  const { ensure: ensureAudio } = useGameAudio();
  const { reaction, show: showOkan } = useOkanReaction(OKAN_LINES);

  const cbRef = useRef({ onScoreChange, onTimeChange, onStringChange, onEnd });
  useEffect(() => {
    cbRef.current = { onScoreChange, onTimeChange, onStringChange, onEnd };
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

    const world = createWorld();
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

    const pivot = () => {
      const { W, H } = sizeRef.current;
      return { x: W * 0.5, y: H * PIVOT_Y };
    };

    const hookTip = (len: number, ang: number) => {
      const p = pivot();
      return { x: p.x + Math.sin(ang) * len, y: p.y + Math.cos(ang) * len };
    };

    const yoyoRadius = () => sizeRef.current.W * 0.062;

    const finish = () => {
      if (world.ended) return;
      world.ended = true;
      cbRef.current.onEnd(world.score, { caught: world.caught, drops: world.drops });
    };

    const onMiss = (tip: { x: number; y: number }, now: number) => {
      const { W, H } = sizeRef.current;
      const ac = lastAcRef.current;
      // 水しぶき
      for (let k = 0; k < 6; k++) {
        world.particles.push({
          kind: "drop",
          x: tip.x + rand(-8, 8),
          y: tip.y,
          vx: rand(-60, 60),
          vy: rand(-160, -60),
          rot: 0,
          vrot: 0,
          life: rand(0.3, 0.45),
          maxLife: 0.45,
          size: rand(2.5, 4.5),
          color: "#8FCAE4",
        });
      }
      world.stringsLeft -= 1;
      cbRef.current.onStringChange(world.stringsLeft);
      world.floats.push({
        x: tip.x,
        y: tip.y - 20,
        vy: -H * 0.06,
        text: "ぬれた…",
        color: "rgba(31,82,136,0.65)",
        life: 0.7,
        maxLife: 0.7,
        size: Math.max(13, W * 0.045),
      });
      if (ac) playSound(ac, world.stringsLeft > 0 ? "wet" : "snap");
      showOkan("miss");
      if (world.stringsLeft <= 0) {
        world.endAt = now + 900;
      } else {
        world.stringBrokenUntil = now + 500; // 新しいこよりに交換
      }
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

      world.swingT += dt;

      // ヨーヨーの漂流（終了後は静止）
      if (!world.ended) {
        for (const yo of world.yoyos) {
          const conf = YOYO_CONF[yo.kind];
          yo.x += yo.dir * conf.speed * dt;
          if (yo.dir === 1 && yo.x > 1.1) yo.x = -0.1;
          if (yo.dir === -1 && yo.x < -0.1) yo.x = 1.1;
        }
        for (let i = world.respawns.length - 1; i >= 0; i--) {
          if (now >= world.respawns[i].at) {
            world.yoyos.push(makeYoyo(true));
            world.respawns.splice(i, 1);
          }
        }
      }

      // フックの状態遷移
      const hook = world.hook;
      const shootSpeed = H * 2.6; // px/s
      if (hook.state === "shoot") {
        hook.len += shootSpeed * dt;
        const tip = hookTip(hook.len, hook.ang);
        const r = yoyoRadius();

        // 輪ゴムにヒット？
        let caught: Yoyo | null = null;
        for (const yo of world.yoyos) {
          const bob = Math.sin(now / 600 + yo.bobPhase) * H * 0.008;
          const yx = yo.x * W;
          const yy = yo.y * H + bob - r * 1.18; // 輪ゴム位置
          const dx = tip.x - yx;
          const dy = tip.y - yy;
          if (dx * dx + dy * dy <= (r * 0.75) * (r * 0.75)) {
            caught = yo;
            break;
          }
        }

        if (caught) {
          world.yoyos.splice(world.yoyos.indexOf(caught), 1);
          world.respawns.push({ at: now + rand(1200, 2400) });
          world.hook = { state: "retract", len: hook.len, ang: hook.ang, caught };

          const conf = YOYO_CONF[caught.kind];
          world.caught += 1;
          world.score += conf.points;
          cbRef.current.onScoreChange(world.score);
          spawnStars(world.particles, tip.x, tip.y, caught.kind === "gold" ? 7 : 4);
          if (caught.kind === "gold") {
            spawnConfetti(world.particles, tip.x, tip.y, conf.main, conf.deep, 14);
          }
          world.floats.push({
            x: tip.x,
            y: tip.y - 24,
            vy: -H * 0.09,
            text: `+${conf.points}`,
            color: conf.deep,
            life: 0.8,
            maxLife: 0.8,
            size: Math.max(16, W * 0.06),
          });
          const ac = lastAcRef.current;
          if (ac) playSound(ac, caught.kind === "gold" ? "great" : "catch");
          showOkan(caught.kind === "gold" ? "great" : "happy");
        } else if (tip.y >= H * 0.96) {
          // 底まで届いた = 空振り（水にぬれる）
          world.hook = { state: "retract", len: hook.len, ang: hook.ang, caught: null };
          onMiss(tip, now);
        }
      } else if (hook.state === "retract") {
        hook.len -= shootSpeed * 1.4 * dt;
        if (hook.len <= sizeRef.current.H * IDLE_LEN) {
          if (hook.caught) {
            // 取ったヨーヨーは屋台のフチへ（演出的にはここで消える）
          }
          world.hook = { state: "swing" };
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
        if (p.kind !== "ripple") p.vy += G * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
      }

      updateFloatTexts(world.floats, dt);
    };

    const render = (now: number) => {
      const { W, H } = sizeRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 背景（屋台の奥）
      ctx.fillStyle = "#FBF3DC";
      ctx.fillRect(0, 0, W, H * WATER_Y);
      // 赤ストライプの垂れ幕
      const stW = W / 9;
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#E5372B" : PAPER;
        ctx.fillRect(i * stW, 0, stW + 1, H * 0.07);
      }
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      ctx.fillRect(0, H * 0.07, W, 4);

      // プール（水面）
      ctx.fillStyle = "#A9D9EC";
      ctx.fillRect(0, H * WATER_Y, W, H * (1 - WATER_Y));
      // プールのフチ
      ctx.fillStyle = "#2B6CB0";
      roundRect(ctx, -6, H * WATER_Y - H * 0.018, W + 12, H * 0.028, 6);
      ctx.fill();
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 2.5;
      roundRect(ctx, -6, H * WATER_Y - H * 0.018, W + 12, H * 0.028, 6);
      ctx.stroke();

      // 水面のゆらぎ（漂う波線）
      ctx.strokeStyle = "rgba(255,253,245,0.4)";
      ctx.lineWidth = 2.5;
      for (let row = 0; row < 3; row++) {
        const yy = H * (0.55 + row * 0.16) + Math.sin(now / 1500 + row * 2.1) * 5;
        const drift = ((now / 45 + row * 80) % (W * 0.4)) - W * 0.2;
        for (let k = -1; k < 4; k++) {
          const cx = k * W * 0.4 + drift;
          ctx.beginPath();
          ctx.arc(cx, yy, W * 0.08, Math.PI * 0.15, Math.PI * 0.85, true);
          ctx.stroke();
        }
      }

      // ヨーヨー（奥のものから）
      const r = yoyoRadius();
      const sorted = [...world.yoyos].sort((a, b) => a.y - b.y);
      for (const yo of sorted) {
        const bob = Math.sin(now / 600 + yo.bobPhase) * H * 0.008;
        drawYoyo(ctx, yo.x * W, yo.y * H + bob, r, yo.kind, now, true);
      }

      // こより（フック）
      const p = pivot();
      const broken = now < world.stringBrokenUntil;
      // 支点の飾り（結び）
      ctx.fillStyle = "#B3221B";
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, W * 0.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (!broken && !(world.stringsLeft <= 0 && world.hook.state === "swing")) {
        let len: number;
        let ang: number;
        if (world.hook.state === "swing") {
          len = H * IDLE_LEN;
          ang = swingAngle(world.swingT);
        } else {
          len = world.hook.len;
          ang = world.hook.ang;
        }
        const tip = hookTip(len, ang);

        // こより本体（少したわむ紙の糸）
        ctx.strokeStyle = PAPER;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(
          p.x + Math.sin(ang) * len * 0.5 - Math.cos(ang) * 6,
          p.y + Math.cos(ang) * len * 0.5,
          tip.x,
          tip.y,
        );
        ctx.stroke();
        ctx.strokeStyle = "#E8D9A8";
        ctx.lineWidth = 3;
        ctx.stroke();

        // フック
        ctx.strokeStyle = "#B3844A";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(tip.x, tip.y + 4, 6, Math.PI * 1.1, Math.PI * 2.2);
        ctx.stroke();

        // つり上げ中のヨーヨー
        if (world.hook.state === "retract" && world.hook.caught) {
          drawYoyo(ctx, tip.x, tip.y + 4 + r * 1.25, r, world.hook.caught.kind, now, false);
        }
      }

      // パーティクル
      for (const pt of world.particles) {
        const a = Math.max(0, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        if (pt.kind === "star") {
          drawStar(ctx, 0, 0, pt.size, pt.color);
        } else if (pt.kind === "drop") {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size / 2, -pt.size / 3, pt.size, pt.size * 0.66);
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
      render(now);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [duration, showOkan]);

  /* ----- 入力 ----- */

  const handlePointerDown = () => {
    const world = worldRef.current;
    if (!world || !playingRef.current || world.ended) return;
    if (world.hook.state !== "swing" || world.stringsLeft <= 0) return;
    if (performance.now() < world.stringBrokenUntil) return;

    lastAcRef.current = ensureAudio();
    world.drops += 1;
    world.hook = {
      state: "shoot",
      len: sizeRef.current.H * IDLE_LEN,
      ang: swingAngle(world.swingT),
    };
    if (lastAcRef.current) playSound(lastAcRef.current, "shoot");
  };

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        className="absolute inset-0 h-full w-full cursor-pointer touch-none"
        aria-label="ヨーヨーつりゲームのステージ"
      />
      <OkanCorner reaction={reaction} />
    </div>
  );
}
