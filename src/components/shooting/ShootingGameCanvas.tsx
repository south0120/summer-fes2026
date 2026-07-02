"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

/* ============================================================
 * 射的ゲーム Canvas 本体
 * - 的（風船/缶 × 大小）が左右に流れる。クリック/タップで狙い撃ち
 * - 大=低得点 / 小=高得点。命中で紙吹雪、ミスで煙リング
 * - 効果音は WebAudio 合成（ユーザー操作起点で AudioContext 生成）
 * - オカンが画面隅で命中/ミスにリアクション
 * ============================================================ */

export type ShootingStats = { hits: number; shots: number };

type Props = {
  /** true の間タイマーが進む（初回 true でゲーム開始） */
  playing: boolean;
  /** 制限時間（秒） */
  duration?: number;
  onScoreChange: (score: number) => void;
  onTimeChange: (secondsLeft: number) => void;
  onEnd: (finalScore: number, stats: ShootingStats) => void;
};

/* ---------- 的の定義 ---------- */

type TargetKind = "balloonBig" | "balloonSmall" | "canBig" | "canSmall";

const KIND_CONF: Record<
  TargetKind,
  { points: number; size: number; speed: [number, number] }
> = {
  // size は幅比（風船=半径 / 缶=横幅）。小さいほど速くて高得点
  balloonBig: { points: 10, size: 0.082, speed: [0.1, 0.16] },
  balloonSmall: { points: 30, size: 0.052, speed: [0.17, 0.25] },
  canBig: { points: 20, size: 0.115, speed: [0.12, 0.18] },
  canSmall: { points: 50, size: 0.074, speed: [0.2, 0.3] },
};

// 出現の重み（大きい的が多め）
const KIND_POOL: TargetKind[] = [
  "balloonBig",
  "balloonBig",
  "balloonBig",
  "canBig",
  "canBig",
  "canBig",
  "balloonSmall",
  "balloonSmall",
  "canSmall",
  "canSmall",
];

const PALETTE = [
  { main: "#E5372B", deep: "#B3221B" }, // fes.red
  { main: "#2B6CB0", deep: "#1F5288" }, // fes.blue
  { main: "#F2B705", deep: "#C79403" }, // fes.yellow
  { main: "#3FA34D", deep: "#2F7E3B" }, // fes.green
];

const LANES = [0.24, 0.44, 0.64]; // 棚のy位置（高さ比）
const PAPER = "#FFFDF5";

type Target = {
  kind: TargetKind;
  lane: number;
  x: number; // 0..1（幅比）
  dir: 1 | -1;
  speed: number; // 幅比/秒
  bobPhase: number;
  size: number;
  points: number;
  main: string;
  deep: string;
  // 直近フレームの描画位置（px）。当たり判定に使う
  px: number;
  py: number;
};

type Particle = {
  kind: "confetti" | "star" | "ring" | "puff" | "can";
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

type FloatText = {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
};

type World = {
  targets: Target[];
  particles: Particle[];
  floats: FloatText[];
  respawns: { lane: number; at: number }[];
  score: number;
  combo: number;
  hits: number;
  shots: number;
  started: boolean;
  startAt: number;
  lastSec: number;
  ended: boolean;
};

/* ---------- 純粋ヘルパー ---------- */

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(arr: readonly T[]): T =>
  arr[Math.floor(Math.random() * arr.length)];

function makeTarget(lane: number, atEdge: boolean): Target {
  const kind = pick(KIND_POOL);
  const conf = KIND_CONF[kind];
  const dir: 1 | -1 = lane % 2 === 0 ? 1 : -1;
  const color = pick(PALETTE);
  return {
    kind,
    lane,
    x: atEdge ? (dir === 1 ? rand(-0.3, -0.12) : rand(1.12, 1.3)) : rand(0.05, 0.95),
    dir,
    speed: rand(conf.speed[0], conf.speed[1]),
    bobPhase: rand(0, Math.PI * 2),
    size: conf.size,
    points: conf.points,
    main: color.main,
    deep: color.deep,
    px: -9999,
    py: -9999,
  };
}

function createWorld(): World {
  const targets: Target[] = [];
  const perLane = [2, 3, 2];
  LANES.forEach((_, lane) => {
    for (let i = 0; i < perLane[lane]; i++) targets.push(makeTarget(lane, false));
  });
  return {
    targets,
    particles: [],
    floats: [],
    respawns: [],
    score: 0,
    combo: 0,
    hits: 0,
    shots: 0,
    started: false,
    startAt: 0,
    lastSec: -1,
    ended: false,
  };
}

function rr(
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

function drawStar(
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

function drawBalloon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  main: string,
  deep: string,
) {
  // 糸
  ctx.strokeStyle = "rgba(58,46,42,0.45)";
  ctx.lineWidth = Math.max(1.5, r * 0.06);
  ctx.beginPath();
  ctx.moveTo(x, y + r * 1.15);
  ctx.quadraticCurveTo(x + r * 0.45, y + r * 1.8, x - r * 0.15, y + r * 2.3);
  ctx.stroke();
  // 落ち影（紙のズレ影）
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.14, r, r * 1.08, 0, 0, Math.PI * 2);
  ctx.fill();
  // 本体（白フチで切り紙感）
  ctx.fillStyle = main;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 1.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 結び目
  ctx.fillStyle = deep;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 1.0);
  ctx.lineTo(x - r * 0.18, y + r * 1.28);
  ctx.lineTo(x + r * 0.18, y + r * 1.28);
  ctx.closePath();
  ctx.fill();
  // ハイライト
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.22, r * 0.3, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

/** 缶（原点中心・要 translate/rotate 済み） */
function drawCanShape(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  main: string,
  deep: string,
  withShadow: boolean,
) {
  const r = w * 0.14;
  if (withShadow) {
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    rr(ctx, -w / 2, -h / 2 + h * 0.06, w, h, r);
    ctx.fill();
  }
  ctx.fillStyle = main;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = Math.max(2, w * 0.07);
  rr(ctx, -w / 2, -h / 2, w, h, r);
  ctx.fill();
  ctx.stroke();
  // フタの線
  ctx.strokeStyle = deep;
  ctx.lineWidth = Math.max(1.5, w * 0.05);
  ctx.beginPath();
  ctx.moveTo(-w / 2 + w * 0.1, -h / 2 + h * 0.14);
  ctx.lineTo(w / 2 - w * 0.1, -h / 2 + h * 0.14);
  ctx.stroke();
  // ラベル帯 + 星
  ctx.fillStyle = PAPER;
  ctx.fillRect(-w / 2 + w * 0.08, -h * 0.13, w - w * 0.16, h * 0.3);
  drawStar(ctx, 0, h * 0.02, w * 0.12, deep);
}

/* ---------- エフェクト生成 ---------- */

function spawnConfetti(world: World, x: number, y: number, main: string, deep: string) {
  for (let i = 0; i < 12; i++) {
    const ang = rand(0, Math.PI * 2);
    const sp = rand(70, 190);
    world.particles.push({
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

function spawnStars(world: World, x: number, y: number) {
  for (let i = 0; i < 5; i++) {
    const ang = rand(-Math.PI, 0);
    const sp = rand(60, 150);
    world.particles.push({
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

function spawnMissPuff(world: World, x: number, y: number) {
  world.particles.push({
    kind: "ring",
    x,
    y,
    vx: 0,
    vy: 0,
    rot: 0,
    vrot: 0,
    life: 0.3,
    maxLife: 0.3,
    size: 6,
    color: "rgba(58,46,42,0.4)",
  });
  for (let i = 0; i < 4; i++) {
    world.particles.push({
      kind: "puff",
      x: x + rand(-6, 6),
      y: y + rand(-6, 6),
      vx: rand(-25, 25),
      vy: rand(-45, -15),
      rot: 0,
      vrot: 0,
      life: rand(0.3, 0.45),
      maxLife: 0.45,
      size: rand(4, 8),
      color: "rgba(58,46,42,0.25)",
    });
  }
}

function spawnFlyingCan(world: World, t: Target, w: number) {
  world.particles.push({
    kind: "can",
    x: t.px,
    y: t.py,
    vx: t.dir * rand(60, 130),
    vy: rand(-330, -230),
    rot: 0,
    vrot: t.dir * rand(6, 12),
    life: 0.9,
    maxLife: 0.9,
    size: w,
    color: t.main,
    color2: t.deep,
  });
}

/* ---------- 効果音（WebAudio 合成） ---------- */

type SoundKind = "hit" | "great" | "miss";

function playSound(ac: AudioContext, kind: SoundKind) {
  const t0 = ac.currentTime;
  const master = ac.createGain();
  master.gain.value = 0.14;
  master.connect(ac.destination);

  const blip = (
    at: number,
    from: number,
    to: number,
    dur: number,
    type: OscillatorType,
    vol: number,
  ) => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0 + at);
    osc.frequency.exponentialRampToValueAtTime(to, t0 + at + dur);
    g.gain.setValueAtTime(vol, t0 + at);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + at + dur);
    osc.connect(g).connect(master);
    osc.start(t0 + at);
    osc.stop(t0 + at + dur + 0.02);
  };

  if (kind === "hit") {
    blip(0, 660, 1320, 0.09, "triangle", 1);
  } else if (kind === "great") {
    blip(0, 660, 1320, 0.08, "triangle", 1);
    blip(0.07, 880, 1760, 0.1, "triangle", 0.9);
  } else {
    // ミス: 低い「ぽすっ」
    blip(0, 260, 100, 0.14, "sine", 0.9);
  }
}

/* ---------- オカンのセリフ ---------- */

type OkanMood = "happy" | "great" | "miss";

const OKAN_LINES: Record<OkanMood, string[]> = {
  happy: ["ええやん！", "うまい！", "その調子や！"],
  great: ["ナイス！！", "天才ちゃう！？", "めっちゃすごい！"],
  miss: ["おしい〜！", "ドンマイ！", "つぎいこつぎ！"],
};

type OkanReaction = { mood: OkanMood; text: string; id: number };

/* ============================================================
 * コンポーネント本体
 * ============================================================ */

export default function ShootingGameCanvas({
  playing,
  duration = 30,
  onScoreChange,
  onTimeChange,
  onEnd,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const sizeRef = useRef({ W: 0, H: 0 });
  const playingRef = useRef(playing);
  const audioRef = useRef<AudioContext | null>(null);
  const fontRef = useRef("sans-serif");
  const reactionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactionIdRef = useRef(0);

  const [reaction, setReaction] = useState<OkanReaction | null>(null);

  // コールバックは ref 経由で最新を参照（rAF ループを作り直さない）
  const cbRef = useRef({ onScoreChange, onTimeChange, onEnd });
  useEffect(() => {
    cbRef.current = { onScoreChange, onTimeChange, onEnd };
  });

  // playing 遷移: 初回 true でタイマー開始
  useEffect(() => {
    playingRef.current = playing;
    const w = worldRef.current;
    if (playing && w && !w.started) {
      w.started = true;
      w.startAt = performance.now();
      w.lastSec = -1;
    }
  }, [playing]);

  /* ----- メインループ（マウント時に一度だけ構築） ----- */
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // font-maru の実フォント名を canvas 用に解決
    const probe = document.createElement("span");
    probe.className = "font-maru";
    probe.style.display = "none";
    wrap.appendChild(probe);
    fontRef.current = getComputedStyle(probe).fontFamily || "sans-serif";
    probe.remove();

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
        if (remain <= 0) {
          world.ended = true;
          cbRef.current.onEnd(world.score, {
            hits: world.hits,
            shots: world.shots,
          });
        }
      }

      // 的の移動（終了後は静止）
      if (!world.ended) {
        for (const t of world.targets) {
          t.x += t.dir * t.speed * dt;
          if (t.dir === 1 && t.x > 1.18) t.x = -0.18;
          if (t.dir === -1 && t.x < -0.18) t.x = 1.18;
          t.px = t.x * W;
          t.py = LANES[t.lane] * H + Math.sin(now / 500 + t.bobPhase) * H * 0.008;
        }
        // リスポーン
        for (let i = world.respawns.length - 1; i >= 0; i--) {
          if (now >= world.respawns[i].at) {
            world.targets.push(makeTarget(world.respawns[i].lane, true));
            world.respawns.splice(i, 1);
          }
        }
      }

      // パーティクル
      const G = 620; // 重力(px/s^2)
      for (let i = world.particles.length - 1; i >= 0; i--) {
        const p = world.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          world.particles.splice(i, 1);
          continue;
        }
        if (p.kind === "confetti" || p.kind === "star" || p.kind === "can") {
          p.vy += G * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        if (p.kind === "ring") p.size += 150 * dt;
        if (p.kind === "puff") p.size += 18 * dt;
      }

      // 浮遊テキスト
      for (let i = world.floats.length - 1; i >= 0; i--) {
        const f = world.floats[i];
        f.life -= dt;
        f.y += f.vy * dt;
        if (f.life <= 0) world.floats.splice(i, 1);
      }
    };

    const render = () => {
      const { W, H } = sizeRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 背景（屋台の棚）
      ctx.fillStyle = "#FBF3DC";
      ctx.fillRect(0, 0, W, H);
      // 上部の垂れ幕っぽい帯
      ctx.fillStyle = "#F3E6C2";
      ctx.fillRect(0, 0, W, H * 0.1);
      ctx.fillStyle = "rgba(0,0,0,0.06)";
      ctx.fillRect(0, H * 0.1, W, 4);
      // 棚板
      for (const laneY of LANES) {
        const y = laneY * H + H * 0.085;
        ctx.fillStyle = "rgba(0,0,0,0.08)";
        ctx.fillRect(0, y + 5, W, 8);
        ctx.fillStyle = "#EADCB4";
        ctx.fillRect(0, y, W, 9);
      }
      // 手前カウンター
      ctx.fillStyle = "#EADCB4";
      ctx.fillRect(0, H * 0.87, W, H * 0.13);
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      ctx.fillRect(0, H * 0.87, W, 5);

      // 的（大きいものから描いて、小さい的を手前に）
      const sorted = [...world.targets].sort((a, b) => b.size - a.size);
      for (const t of sorted) {
        if (t.kind === "balloonBig" || t.kind === "balloonSmall") {
          drawBalloon(ctx, t.px, t.py, t.size * W, t.main, t.deep);
        } else {
          const w = t.size * W;
          ctx.save();
          ctx.translate(t.px, t.py);
          drawCanShape(ctx, w, w * 1.25, t.main, t.deep, true);
          ctx.restore();
        }
      }

      // パーティクル
      for (const p of world.particles) {
        const a = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        if (p.kind === "confetti") {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        } else if (p.kind === "star") {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          drawStar(ctx, 0, 0, p.size, p.color);
        } else if (p.kind === "ring") {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === "puff") {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "can") {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          drawCanShape(ctx, p.size, p.size * 1.25, p.color, p.color2 ?? p.color, false);
        }
        ctx.restore();
      }

      // 浮遊テキスト
      for (const f of world.floats) {
        const a = Math.max(0, f.life / f.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = `bold ${f.size}px ${fontRef.current}`;
        ctx.textAlign = "center";
        ctx.lineWidth = 4;
        ctx.strokeStyle = PAPER;
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      }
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
      if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
      const ac = audioRef.current;
      if (ac && ac.state !== "closed") {
        ac.close().catch(() => {});
      }
      audioRef.current = null;
    };
  }, [duration]);

  /* ----- 入力・リアクション ----- */

  const showOkan = (mood: OkanMood) => {
    reactionIdRef.current += 1;
    setReaction({
      mood,
      text: pick(OKAN_LINES[mood]),
      id: reactionIdRef.current,
    });
    if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = setTimeout(() => setReaction(null), 1500);
  };

  const ensureAudio = (): AudioContext | null => {
    if (audioRef.current && audioRef.current.state !== "closed") {
      return audioRef.current;
    }
    try {
      const w = window as Window & { webkitAudioContext?: typeof AudioContext };
      const Ctor = window.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) return null;
      audioRef.current = new Ctor();
    } catch {
      return null;
    }
    return audioRef.current;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    const canvas = canvasRef.current;
    if (!world || !canvas || !playingRef.current || world.ended) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const { W, H } = sizeRef.current;

    // ユーザー操作起点で AudioContext を用意（自動再生制約対策）
    const ac = ensureAudio();
    if (ac && ac.state === "suspended") ac.resume().catch(() => {});

    world.shots += 1;
    const pad = Math.max(10, W * 0.02); // タップ用の当たり余白

    // 小さい的（手前描画）を優先して判定
    const candidates = [...world.targets].sort((a, b) => a.size - b.size);
    let hit: Target | null = null;
    for (const t of candidates) {
      if (t.kind === "balloonBig" || t.kind === "balloonSmall") {
        const r = t.size * W * 1.08 + pad;
        const dx = x - t.px;
        const dy = y - t.py;
        if (dx * dx + dy * dy <= r * r) {
          hit = t;
          break;
        }
      } else {
        const w = t.size * W;
        const h = w * 1.25;
        if (Math.abs(x - t.px) <= w / 2 + pad && Math.abs(y - t.py) <= h / 2 + pad) {
          hit = t;
          break;
        }
      }
    }

    if (hit) {
      world.hits += 1;
      world.combo += 1;
      world.score += hit.points;
      cbRef.current.onScoreChange(world.score);

      // 的を消してエフェクト + リスポーン予約
      world.targets.splice(world.targets.indexOf(hit), 1);
      world.respawns.push({
        lane: hit.lane,
        at: performance.now() + rand(650, 1300),
      });
      if (hit.kind === "canBig" || hit.kind === "canSmall") {
        spawnFlyingCan(world, hit, hit.size * W);
        spawnStars(world, hit.px, hit.py);
      } else {
        spawnConfetti(world, hit.px, hit.py, hit.main, hit.deep);
      }
      world.floats.push({
        x: hit.px,
        y: hit.py - hit.size * W - 8,
        vy: -H * 0.09,
        text: `+${hit.points}`,
        color: hit.deep,
        life: 0.8,
        maxLife: 0.8,
        size: Math.max(16, W * 0.06),
      });

      const isGreat = hit.points >= 30 || world.combo >= 3;
      if (ac) playSound(ac, isGreat ? "great" : "hit");
      showOkan(isGreat ? "great" : "happy");
    } else {
      world.combo = 0;
      spawnMissPuff(world, x, y);
      world.floats.push({
        x,
        y: y - 14,
        vy: -H * 0.05,
        text: "ぽすっ",
        color: "rgba(58,46,42,0.55)",
        life: 0.5,
        maxLife: 0.5,
        size: Math.max(12, W * 0.04),
      });
      if (ac) playSound(ac, "miss");
      showOkan("miss");
    }
  };

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
        aria-label="射的ゲームのステージ"
      />

      {/* オカンのリアクション（ステージ左下） */}
      <div className="pointer-events-none absolute bottom-1.5 left-2 z-[5] flex items-end gap-1.5">
        <div key={reaction?.id ?? 0} className={reaction ? `okan-${reaction.mood}` : ""}>
          <Image
            src="/mascot/okan-avatar.png"
            alt="オカン"
            width={52}
            height={80}
            className="drop-shadow-[0_2px_2px_rgba(0,0,0,0.25)]"
            priority
          />
        </div>
        {reaction && (
          <div
            key={`b-${reaction.id}`}
            className="okan-bubble mb-8 rounded-paper border-2 border-fes-cream-deep bg-fes-paper px-2.5 py-1.5 font-maru text-xs font-bold text-fes-ink shadow-paper-sm"
          >
            {reaction.text}
          </div>
        )}
      </div>

      <style>{`
        @keyframes okanBubbleIn {
          0% { transform: scale(0.5); opacity: 0; }
          60% { transform: scale(1.08); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        .okan-bubble { animation: okanBubbleIn 0.22s ease-out both; transform-origin: left bottom; }
        @keyframes okanHop {
          0%, 100% { transform: translateY(0); }
          40% { transform: translateY(-9px); }
        }
        .okan-happy { animation: okanHop 0.35s ease-out; }
        .okan-great { animation: okanHop 0.35s ease-out 2; }
        @keyframes okanShake {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(-6deg); }
          75% { transform: rotate(6deg); }
        }
        .okan-miss { animation: okanShake 0.3s ease-in-out; transform-origin: bottom center; }
      `}</style>
    </div>
  );
}
