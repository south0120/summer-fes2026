"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

/* ============================================================
 * 金魚すくいゲーム Canvas 本体
 * - 金魚（4種）が水槽内をランダム遊泳。ポイをドラッグで移動し、
 *   タップ/クリックでポイを沈めて重なった金魚をすくう
 * - ポイには耐久度（0-100）。すくうたび消耗し、0で破れる
 * - ポイ3枚を使い切る or 制限時間で終了
 * - 効果音は WebAudio 合成（ユーザー操作起点で AudioContext 生成）
 * - オカンが画面隅で成功/大物/空振り/破れにリアクション
 * ============================================================ */

export type GoldfishStats = { caught: number; scoops: number };

type Props = {
  /** true の間タイマーが進む（初回 true でゲーム開始） */
  playing: boolean;
  /** 制限時間（秒） */
  duration?: number;
  /** ポイの総数 */
  poiTotal?: number;
  onScoreChange: (score: number) => void;
  onTimeChange: (secondsLeft: number) => void;
  /** ポイ残数 / 現在ポイの耐久度(0-100) が変わるたび通知 */
  onPoiChange: (poiLeft: number, durability: number) => void;
  onEnd: (finalScore: number, stats: GoldfishStats) => void;
};

/* ---------- 金魚の定義 ---------- */

type FishKind = "wakinBig" | "wakinSmall" | "demekin" | "kogane";

const FISH_CONF: Record<
  FishKind,
  {
    points: number;
    size: number; // 体半径（幅比）
    speed: [number, number]; // 幅比/秒
    drain: number; // すくった時の耐久消耗
    main: string;
    deep: string;
  }
> = {
  // 小さい・速いほど高得点。大物（出目金）は高得点だがポイが痛む
  wakinBig: { points: 10, size: 0.072, speed: [0.055, 0.1], drain: 16, main: "#E5372B", deep: "#B3221B" },
  wakinSmall: { points: 30, size: 0.049, speed: [0.1, 0.16], drain: 10, main: "#E5372B", deep: "#B3221B" },
  demekin: { points: 50, size: 0.092, speed: [0.045, 0.075], drain: 28, main: "#3A2E2A", deep: "#231B18" },
  kogane: { points: 100, size: 0.044, speed: [0.14, 0.2], drain: 12, main: "#F2B705", deep: "#C79403" },
};

// 出現の重み（和金が多め、こがねはレア）
const KIND_POOL: FishKind[] = [
  "wakinBig",
  "wakinBig",
  "wakinBig",
  "wakinBig",
  "wakinSmall",
  "wakinSmall",
  "wakinSmall",
  "demekin",
  "demekin",
  "kogane",
];

const FISH_COUNT = 7;
const PAPER = "#FFFDF5";
const WATER = "#9FD0EC";
const WATER_DEEP = "#7EB8DE";
const INK = "#3A2E2A";

// 泳げる範囲（比率）
const X_MIN = 0.09;
const X_MAX = 0.91;
const Y_MIN = 0.18;
const Y_MAX = 0.86;

// ポイ
const POI_R = 0.115; // 半径（幅比）
const BASE_DRAIN = 8; // すくう動作1回の基礎消耗（水に浸けるだけで痛む）
const MISS_DRAIN = 6; // 空振りの追加消耗
const SCOOP_COOLDOWN = 320; // ms
const TORN_SWAP_MS = 950; // 破れ演出→次のポイまで

type Fish = {
  kind: FishKind;
  x: number; // 0..1（幅比）
  y: number; // 0..1（高さ比）
  angle: number;
  angleTarget: number;
  turnAt: number;
  speed: number;
  wobble: number;
  size: number;
  points: number;
  drain: number;
  main: string;
  deep: string;
  // 直近フレームの描画位置（px）。当たり判定に使う
  px: number;
  py: number;
};

type Particle = {
  kind: "drop" | "ripple" | "scrap" | "fishfly" | "sparkle";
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
  fishes: Fish[];
  particles: Particle[];
  floats: FloatText[];
  respawns: { at: number }[];
  pebbles: { x: number; r: number; color: string }[];
  score: number;
  caught: number;
  scoops: number;
  poiLeft: number;
  durability: number;
  poiState: "ok" | "torn";
  tornAt: number;
  poiSeed: number;
  // ポイ位置（比率）。Cur は描画用に追従補間する
  poiX: number;
  poiY: number;
  poiCurX: number;
  poiCurY: number;
  dipStart: number;
  lastScoopAt: number;
  started: boolean;
  startAt: number;
  lastSec: number;
  ended: boolean;
};

/* ---------- 純粋ヘルパー ---------- */

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(arr: readonly T[]): T =>
  arr[Math.floor(Math.random() * arr.length)];

function makeFish(atEdge: boolean): Fish {
  const kind = pick(KIND_POOL);
  const conf = FISH_CONF[kind];
  const fromLeft = Math.random() < 0.5;
  const x = atEdge ? (fromLeft ? -0.08 : 1.08) : rand(X_MIN + 0.05, X_MAX - 0.05);
  const angle = atEdge
    ? fromLeft
      ? rand(-0.4, 0.4)
      : Math.PI + rand(-0.4, 0.4)
    : rand(0, Math.PI * 2);
  return {
    kind,
    x,
    y: rand(Y_MIN + 0.04, Y_MAX - 0.04),
    angle,
    angleTarget: angle,
    turnAt: 0,
    speed: rand(conf.speed[0], conf.speed[1]),
    wobble: rand(0, Math.PI * 2),
    size: conf.size,
    points: conf.points,
    drain: conf.drain,
    main: conf.main,
    deep: conf.deep,
    px: -9999,
    py: -9999,
  };
}

function createWorld(poiTotal: number): World {
  const fishes: Fish[] = [];
  for (let i = 0; i < FISH_COUNT; i++) fishes.push(makeFish(false));
  const pebbleColors = ["#EADCB4", "#F3E6C2", "#8FB8D8", "#DCCB9C"];
  const pebbles = Array.from({ length: 9 }, (_, i) => ({
    x: (i + 0.5) / 9 + rand(-0.03, 0.03),
    r: rand(0.02, 0.042),
    color: pebbleColors[i % pebbleColors.length],
  }));
  return {
    fishes,
    particles: [],
    floats: [],
    respawns: [],
    pebbles,
    score: 0,
    caught: 0,
    scoops: 0,
    poiLeft: poiTotal,
    durability: 100,
    poiState: "ok",
    tornAt: 0,
    poiSeed: Math.random() * 233280,
    poiX: 0.5,
    poiY: 0.55,
    poiCurX: 0.5,
    poiCurY: 0.55,
    dipStart: -9999,
    lastScoopAt: -9999,
    started: false,
    startAt: 0,
    lastSec: -1,
    ended: false,
  };
}

/* ---------- 描画ヘルパー ---------- */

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

/** 切り紙風の金魚（右向き基準・angle で回転、左向き時は上下反転で背を上に保つ） */
function drawFish(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  angle: number,
  wob: number,
  main: string,
  deep: string,
  bigEye: boolean,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (Math.cos(angle) < 0) ctx.scale(1, -1);
  const tail = Math.sin(wob) * 0.3;
  const lw = Math.max(2, r * 0.15);

  // 落ち影（紙のズレ影）
  ctx.fillStyle = "rgba(31,82,136,0.18)";
  ctx.beginPath();
  ctx.ellipse(0, r * 0.18, r, r * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 尾びれ（リボン形・ゆらゆら）
  ctx.fillStyle = main;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(-r * 0.5, 0);
  ctx.quadraticCurveTo(
    -r * 1.05,
    -r * 0.15 + tail * r * 0.4,
    -r * 1.4,
    -r * 0.62 + tail * r * 0.5,
  );
  ctx.quadraticCurveTo(-r * 1.05, tail * r * 0.3, -r * 1.4, r * 0.62 + tail * r * 0.5);
  ctx.quadraticCurveTo(-r * 1.0, r * 0.2 + tail * r * 0.3, -r * 0.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 背びれ
  ctx.fillStyle = deep;
  ctx.beginPath();
  ctx.moveTo(-r * 0.25, -r * 0.5);
  ctx.quadraticCurveTo(0, -r * 1.0, r * 0.3, -r * 0.48);
  ctx.closePath();
  ctx.fill();

  // 体（白フチで切り紙感）
  ctx.fillStyle = main;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // うろこ（弧2本）
  ctx.strokeStyle = deep;
  ctx.lineWidth = Math.max(1.2, r * 0.07);
  ctx.beginPath();
  ctx.arc(-r * 0.15, 0, r * 0.42, -0.7, 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * 0.18, 0, r * 0.38, -0.7, 0.7);
  ctx.stroke();

  // 目（出目金はでっかい）
  const eyeR = bigEye ? r * 0.26 : r * 0.15;
  const ex = r * 0.52;
  const ey = bigEye ? -r * 0.3 : -r * 0.16;
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(ex + eyeR * 0.25, ey, eyeR * 0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** ポイ（紙の網）。dip=0..1 で沈み、耐久度でヒビ、torn で破れ */
function drawPoi(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  dip: number,
  durability: number,
  torn: boolean,
  seed: number,
) {
  const yy = y + dip * r * 0.22;
  const scale = 1 - dip * 0.07;
  ctx.save();
  ctx.translate(x, yy);
  ctx.scale(scale, scale);

  // 落ち影
  ctx.fillStyle = "rgba(31,82,136,0.22)";
  ctx.beginPath();
  ctx.ellipse(0, r * 0.16, r * 1.02, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();

  // 柄（右下へ）
  ctx.save();
  ctx.rotate(0.62);
  ctx.fillStyle = "#E5372B";
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = Math.max(2, r * 0.09);
  rr(ctx, r * 0.72, -r * 0.14, r * 1.65, r * 0.3, r * 0.15);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 膜（紙）
  if (torn) {
    // 破れ穴: 水が見える + ギザギザの紙の残り
    ctx.fillStyle = WATER_DEEP;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,253,245,0.95)";
    ctx.beginPath();
    const spikes = 11;
    for (let i = 0; i <= spikes * 2; i++) {
      const ang = (i * Math.PI) / spikes;
      const rad = i % 2 === 0 ? r * 0.8 : r * 0.5;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    // 外周とのドーナツで「縁に残った紙」を表現
    ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
  } else {
    ctx.fillStyle = `rgba(255,253,245,${0.72 + (durability / 100) * 0.2})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
    ctx.fill();
    // ハイライト
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = Math.max(1.5, r * 0.06);
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 0.2, r * 0.5, Math.PI * 0.9, Math.PI * 1.6);
    ctx.stroke();
    // 耐久度に応じたヒビ（シード固定でチラつかない）
    const cracks = durability <= 25 ? 3 : durability <= 50 ? 2 : durability <= 75 ? 1 : 0;
    if (cracks > 0) {
      let s = seed;
      const rnd = () => ((s = (s * 9301 + 49297) % 233280), s / 233280);
      ctx.strokeStyle = "rgba(58,46,42,0.4)";
      ctx.lineWidth = Math.max(1.2, r * 0.045);
      for (let c = 0; c < cracks; c++) {
        const a = rnd() * Math.PI * 2;
        let cx = Math.cos(a) * r * 0.78;
        let cy = Math.sin(a) * r * 0.78;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let sgm = 0; sgm < 3; sgm++) {
          cx -= Math.cos(a) * r * 0.2 + (rnd() - 0.5) * r * 0.25;
          cy -= Math.sin(a) * r * 0.2 + (rnd() - 0.5) * r * 0.25;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    }
  }

  // 枠（白フチ + 赤リング）
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = Math.max(4, r * 0.3);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#E5372B";
  ctx.lineWidth = Math.max(2.5, r * 0.17);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/* ---------- エフェクト生成 ---------- */

function spawnSplash(world: World, x: number, y: number, big: boolean) {
  const n = big ? 14 : 9;
  for (let i = 0; i < n; i++) {
    const ang = rand(-Math.PI * 0.85, -Math.PI * 0.15);
    const sp = rand(60, big ? 230 : 160);
    world.particles.push({
      kind: "drop",
      x: x + rand(-8, 8),
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      rot: 0,
      vrot: 0,
      life: rand(0.35, 0.6),
      maxLife: 0.6,
      size: rand(2.5, big ? 7 : 5),
      color: i % 3 === 0 ? PAPER : "#BFE2F5",
    });
  }
  world.particles.push({
    kind: "ripple",
    x,
    y,
    vx: 0,
    vy: 0,
    rot: 0,
    vrot: 0,
    life: 0.45,
    maxLife: 0.45,
    size: 10,
    color: "rgba(255,255,255,0.65)",
  });
}

function spawnFlyingFish(world: World, f: Fish, w: number) {
  world.particles.push({
    kind: "fishfly",
    x: f.px,
    y: f.py,
    vx: rand(-40, 40),
    vy: rand(-360, -270),
    rot: rand(-0.6, -0.2),
    vrot: rand(-5, 5),
    life: 0.85,
    maxLife: 0.85,
    size: f.size * w,
    color: f.main,
    color2: f.deep,
  });
}

function spawnSparkles(world: World, x: number, y: number) {
  for (let i = 0; i < 6; i++) {
    const ang = rand(0, Math.PI * 2);
    const sp = rand(50, 140);
    world.particles.push({
      kind: "sparkle",
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 40,
      rot: rand(0, Math.PI * 2),
      vrot: rand(-6, 6),
      life: rand(0.4, 0.7),
      maxLife: 0.7,
      size: rand(4, 8),
      color: "#F2B705",
    });
  }
}

function spawnPaperScraps(world: World, x: number, y: number) {
  for (let i = 0; i < 10; i++) {
    const ang = rand(0, Math.PI * 2);
    const sp = rand(40, 150);
    world.particles.push({
      kind: "scrap",
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 80,
      rot: rand(0, Math.PI * 2),
      vrot: rand(-9, 9),
      life: rand(0.5, 0.9),
      maxLife: 0.9,
      size: rand(4, 9),
      color: i % 4 === 0 ? "#E5372B" : PAPER,
    });
  }
}

/* ---------- 効果音（WebAudio 合成） ---------- */

type SoundKind = "splash" | "catch" | "big" | "tear";

function playSound(ac: AudioContext, kind: SoundKind) {
  const t0 = ac.currentTime;
  const master = ac.createGain();
  master.gain.value = 0.15;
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

  const noise = (at: number, dur: number, freq: number, vol: number) => {
    const len = Math.max(1, Math.ceil(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filt = ac.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.value = freq;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t0 + at);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + at + dur);
    src.connect(filt).connect(g).connect(master);
    src.start(t0 + at);
  };

  if (kind === "splash") {
    // ぽちゃっ
    noise(0, 0.18, 900, 0.9);
    blip(0, 320, 130, 0.12, "sine", 0.7);
  } else if (kind === "catch") {
    blip(0.05, 700, 1400, 0.09, "triangle", 1);
    blip(0.13, 880, 1760, 0.1, "triangle", 0.9);
  } else if (kind === "big") {
    noise(0, 0.22, 1200, 0.8);
    blip(0.05, 660, 1320, 0.08, "triangle", 1);
    blip(0.13, 880, 1760, 0.08, "triangle", 1);
    blip(0.21, 1100, 2200, 0.12, "triangle", 0.9);
  } else {
    // びりっ（破れ）
    noise(0, 0.16, 2400, 0.8);
    blip(0, 220, 60, 0.28, "sawtooth", 0.55);
  }
}

/* ---------- オカンのセリフ ---------- */

type OkanMood = "catch" | "big" | "miss" | "tear";

const OKAN_LINES: Record<OkanMood, string[]> = {
  catch: ["ようできました！", "うまいうまい！", "その調子や！"],
  big: ["大漁や！", "すごいやん！！", "天才ちゃう！？"],
  miss: ["あ〜にげられた！", "そっとやで、そっと", "おしい〜！"],
  tear: ["あちゃ〜", "やぶれてもうた…", "ポイは大事にな〜"],
};

type OkanReaction = { mood: OkanMood; text: string; id: number };

/* ============================================================
 * コンポーネント本体
 * ============================================================ */

export default function GoldfishGameCanvas({
  playing,
  duration = 60,
  poiTotal = 3,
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
  const audioRef = useRef<AudioContext | null>(null);
  const fontRef = useRef("sans-serif");
  const reactionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactionIdRef = useRef(0);

  const [reaction, setReaction] = useState<OkanReaction | null>(null);

  // コールバックは ref 経由で最新を参照（rAF ループを作り直さない）
  const cbRef = useRef({ onScoreChange, onTimeChange, onPoiChange, onEnd });
  useEffect(() => {
    cbRef.current = { onScoreChange, onTimeChange, onPoiChange, onEnd };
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

    const world = createWorld(poiTotal);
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
            caught: world.caught,
            scoops: world.scoops,
          });
        }
      }

      // ポイ破れ → 次のポイ or 終了
      if (!world.ended && world.poiState === "torn" && now - world.tornAt > TORN_SWAP_MS) {
        if (world.poiLeft > 0) {
          world.poiState = "ok";
          world.durability = 100;
          world.poiSeed = Math.random() * 233280;
          cbRef.current.onPoiChange(world.poiLeft, world.durability);
        } else {
          world.ended = true;
          cbRef.current.onEnd(world.score, {
            caught: world.caught,
            scoops: world.scoops,
          });
        }
      }

      // 金魚の遊泳（操舵つきランダムウォーク）
      for (const f of world.fishes) {
        if (now >= f.turnAt) {
          f.angleTarget = f.angle + rand(-1.3, 1.3);
          f.turnAt = now + rand(700, 2400);
          // たまにダッシュ気分で速度も揺らす
          const conf = FISH_CONF[f.kind];
          f.speed = rand(conf.speed[0], conf.speed[1]);
        }
        // 壁ぎわでは中央へ向き直す
        if (f.x < X_MIN && Math.cos(f.angleTarget) < 0) f.angleTarget = rand(-0.8, 0.8);
        if (f.x > X_MAX && Math.cos(f.angleTarget) > 0)
          f.angleTarget = Math.PI + rand(-0.8, 0.8);
        if (f.y < Y_MIN && Math.sin(f.angleTarget) < 0)
          f.angleTarget = rand(0.3, Math.PI - 0.3);
        if (f.y > Y_MAX && Math.sin(f.angleTarget) > 0)
          f.angleTarget = -rand(0.3, Math.PI - 0.3);
        // 徐々に向きを合わせる
        let diff = f.angleTarget - f.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        f.angle += diff * Math.min(1, dt * 3);

        f.x += Math.cos(f.angle) * f.speed * dt;
        f.y += Math.sin(f.angle) * f.speed * 0.75 * dt;
        f.x = Math.min(X_MAX + 0.1, Math.max(X_MIN - 0.1, f.x));
        f.y = Math.min(Y_MAX, Math.max(Y_MIN, f.y));
        f.wobble += dt * (4 + f.speed * 22);

        f.px = f.x * W;
        f.py = f.y * H + Math.sin(f.wobble * 0.5) * H * 0.004;
      }

      // リスポーン（水槽の外から泳いでくる）
      for (let i = world.respawns.length - 1; i >= 0; i--) {
        if (now >= world.respawns[i].at) {
          world.fishes.push(makeFish(true));
          world.respawns.splice(i, 1);
        }
      }

      // ポイ追従（ぬるっと）
      const k = Math.min(1, dt * 14);
      world.poiCurX += (world.poiX - world.poiCurX) * k;
      world.poiCurY += (world.poiY - world.poiCurY) * k;

      // パーティクル
      const G = 640;
      for (let i = world.particles.length - 1; i >= 0; i--) {
        const p = world.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          world.particles.splice(i, 1);
          continue;
        }
        if (p.kind === "drop" || p.kind === "scrap" || p.kind === "fishfly" || p.kind === "sparkle") {
          p.vy += G * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        if (p.kind === "ripple") p.size += 170 * dt;
      }

      // 浮遊テキスト
      for (let i = world.floats.length - 1; i >= 0; i--) {
        const f = world.floats[i];
        f.life -= dt;
        f.y += f.vy * dt;
        if (f.life <= 0) world.floats.splice(i, 1);
      }
    };

    const render = (now: number) => {
      const { W, H } = sizeRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 水
      ctx.fillStyle = WATER;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(31,82,136,0.08)";
      ctx.fillRect(0, H * 0.45, W, H * 0.55);
      ctx.fillStyle = "rgba(31,82,136,0.1)";
      ctx.fillRect(0, H * 0.72, W, H * 0.28);

      // 桶のふち（上部）
      ctx.fillStyle = "#EADCB4";
      ctx.fillRect(0, 0, W, H * 0.085);
      ctx.fillStyle = "rgba(0,0,0,0.1)";
      ctx.fillRect(0, H * 0.085, W, 5);
      ctx.strokeStyle = "rgba(58,46,42,0.18)";
      ctx.lineWidth = 2;
      for (let i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo((W / 6) * i, 4);
        ctx.lineTo((W / 6) * i, H * 0.08);
        ctx.stroke();
      }

      // 水面のゆらぎ（波線2本）
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 3;
      for (let line = 0; line < 2; line++) {
        const baseY = H * (0.13 + line * 0.035);
        ctx.beginPath();
        for (let x = 0; x <= W; x += 8) {
          const y =
            baseY + Math.sin(x / 34 + now / (600 + line * 180) + line * 2) * 3.2;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // 漂うハイライト
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      for (let i = 0; i < 4; i++) {
        const hx = ((i * 0.27 + 0.1 + Math.sin(now / 4000 + i * 1.7) * 0.03) % 1) * W;
        const hy = H * (0.3 + i * 0.16);
        ctx.beginPath();
        ctx.ellipse(hx, hy, W * 0.13, H * 0.018, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 底の小石
      for (const pb of world.pebbles) {
        ctx.fillStyle = pb.color;
        ctx.strokeStyle = PAPER;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(pb.x * W, H * 0.965, pb.r * W, pb.r * W * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 金魚（大きいものから描いて、小さい金魚を手前に）
      const sorted = [...world.fishes].sort((a, b) => b.size - a.size);
      for (const f of sorted) {
        drawFish(
          ctx,
          f.px,
          f.py,
          f.size * W,
          f.angle,
          f.wobble,
          f.main,
          f.deep,
          f.kind === "demekin",
        );
      }

      // 水の色かぶせ（うっすら水中感）
      ctx.fillStyle = "rgba(159,208,236,0.16)";
      ctx.fillRect(0, H * 0.11, W, H * 0.89);

      // ポイ
      const dipT = (now - world.dipStart) / 300;
      const dip = dipT >= 0 && dipT < 1 ? Math.sin(dipT * Math.PI) : 0;
      const tornVisible =
        world.poiState === "torn" || (world.ended && world.poiLeft === 0);
      drawPoi(
        ctx,
        world.poiCurX * W,
        world.poiCurY * H + Math.sin(now / 700) * 2.5,
        POI_R * W,
        dip,
        world.durability,
        tornVisible,
        world.poiSeed,
      );

      // パーティクル
      for (const p of world.particles) {
        const a = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        if (p.kind === "drop") {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "ripple") {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size, p.size * 0.45, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === "scrap") {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        } else if (p.kind === "sparkle") {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const ang = -Math.PI / 2 + (i * Math.PI) / 5;
            const rad = i % 2 === 0 ? p.size : p.size * 0.45;
            const px = Math.cos(ang) * rad;
            const py = Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          // fishfly: すくわれて宙を舞う金魚
          drawFish(ctx, p.x, p.y, p.size, p.rot, 0, p.color, p.color2 ?? p.color, false);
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
      render(now);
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
  }, [duration, poiTotal]);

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

  /** ポインタ位置 → ポイ移動（泳げる範囲にクランプ） */
  const movePoi = (e: React.PointerEvent<HTMLCanvasElement>, snap: boolean) => {
    const world = worldRef.current;
    const canvas = canvasRef.current;
    if (!world || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const { W, H } = sizeRef.current;
    if (W <= 0 || H <= 0) return;
    const x = Math.min(0.96, Math.max(0.04, (e.clientX - rect.left) / W));
    const y = Math.min(0.94, Math.max(0.14, (e.clientY - rect.top) / H));
    world.poiX = x;
    world.poiY = y;
    if (snap) {
      world.poiCurX = x;
      world.poiCurY = y;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    if (!world || !playingRef.current || world.ended) return;
    movePoi(e, false);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    const canvas = canvasRef.current;
    if (!world || !canvas || !playingRef.current || world.ended) return;

    // ドラッグ継続のためポインタをキャプチャ
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* no-op */
    }
    movePoi(e, true);

    // ユーザー操作起点で AudioContext を用意（自動再生制約対策）
    const ac = ensureAudio();
    if (ac && ac.state === "suspended") ac.resume().catch(() => {});

    const now = performance.now();
    if (world.poiState !== "ok" || now - world.lastScoopAt < SCOOP_COOLDOWN) return;
    world.lastScoopAt = now;
    world.dipStart = now;
    world.scoops += 1;

    const { W, H } = sizeRef.current;
    const px = world.poiCurX * W;
    const py = world.poiCurY * H;
    const poiR = POI_R * W;

    // ポイに重なった金魚を全部すくう（複数どり可）
    const caughtFish: Fish[] = [];
    for (const f of world.fishes) {
      const dx = px - f.px;
      const dy = py - f.py;
      const hitR = poiR * 0.88 + f.size * W * 0.35;
      if (dx * dx + dy * dy <= hitR * hitR) caughtFish.push(f);
    }

    spawnSplash(world, px, py, caughtFish.length > 0);

    // 耐久消耗: 基礎 + 空振りペナルティ or 魚のサイズ分
    let drain = BASE_DRAIN;
    if (caughtFish.length === 0) {
      drain += MISS_DRAIN;
    } else {
      for (const f of caughtFish) drain += f.drain;
    }

    if (caughtFish.length > 0) {
      let gained = 0;
      let hasBig = false;
      for (const f of caughtFish) {
        gained += f.points;
        if (f.kind === "demekin" || f.kind === "kogane") hasBig = true;
        world.fishes.splice(world.fishes.indexOf(f), 1);
        spawnFlyingFish(world, f, W);
        world.respawns.push({ at: now + rand(900, 1900) });
      }
      world.caught += caughtFish.length;
      world.score += gained;
      cbRef.current.onScoreChange(world.score);

      const isBig = hasBig || caughtFish.length >= 2;
      if (isBig) spawnSparkles(world, px, py - poiR);
      world.floats.push({
        x: px,
        y: py - poiR - 10,
        vy: -H * 0.09,
        text: caughtFish.length >= 2 ? `+${gained} ${caughtFish.length}匹どり!` : `+${gained}`,
        color: isBig ? "#C79403" : "#1F5288",
        life: 0.85,
        maxLife: 0.85,
        size: Math.max(16, W * 0.06),
      });
      if (ac) playSound(ac, isBig ? "big" : "catch");
      showOkan(isBig ? "big" : "catch");
    } else {
      world.floats.push({
        x: px,
        y: py - poiR - 6,
        vy: -H * 0.05,
        text: "ぽちゃ…",
        color: "rgba(31,82,136,0.7)",
        life: 0.5,
        maxLife: 0.5,
        size: Math.max(12, W * 0.04),
      });
      if (ac) playSound(ac, "splash");
      showOkan("miss");
    }

    // 耐久度を反映。0 になったらポイが破れる
    world.durability = Math.max(0, world.durability - drain);
    if (world.durability <= 0) {
      world.poiLeft -= 1;
      world.poiState = "torn";
      world.tornAt = now;
      spawnPaperScraps(world, px, py);
      world.floats.push({
        x: px,
        y: py - poiR - 26,
        vy: -H * 0.06,
        text: "びりっ!!",
        color: "#B3221B",
        life: 0.8,
        maxLife: 0.8,
        size: Math.max(16, W * 0.055),
      });
      if (ac) playSound(ac, "tear");
      showOkan("tear");
    }
    cbRef.current.onPoiChange(world.poiLeft, world.durability);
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

      {/* オカンのリアクション（ステージ左下） */}
      <div className="pointer-events-none absolute bottom-1.5 left-2 z-[5] flex items-end gap-1.5">
        <div key={reaction?.id ?? 0} className={reaction ? `gf-okan-${reaction.mood}` : ""}>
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
            className="gf-okan-bubble mb-8 rounded-paper border-2 border-fes-cream-deep bg-fes-paper px-2.5 py-1.5 font-maru text-xs font-bold text-fes-ink shadow-paper-sm"
          >
            {reaction.text}
          </div>
        )}
      </div>

      <style>{`
        @keyframes gfOkanBubbleIn {
          0% { transform: scale(0.5); opacity: 0; }
          60% { transform: scale(1.08); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        .gf-okan-bubble { animation: gfOkanBubbleIn 0.22s ease-out both; transform-origin: left bottom; }
        @keyframes gfOkanHop {
          0%, 100% { transform: translateY(0); }
          40% { transform: translateY(-9px); }
        }
        .gf-okan-catch { animation: gfOkanHop 0.35s ease-out; }
        .gf-okan-big { animation: gfOkanHop 0.35s ease-out 2; }
        @keyframes gfOkanShake {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(-6deg); }
          75% { transform: rotate(6deg); }
        }
        .gf-okan-miss { animation: gfOkanShake 0.3s ease-in-out; transform-origin: bottom center; }
        .gf-okan-tear { animation: gfOkanShake 0.3s ease-in-out 2; transform-origin: bottom center; }
      `}</style>
    </div>
  );
}
