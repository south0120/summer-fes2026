"use client";

import { useEffect, useRef } from "react";

/* ============================================================
 * ゲーム効果音（WebAudio 合成）共通部
 * - AudioContext はユーザー操作起点で生成（自動再生制約対策）
 * - 各ゲームは Blip の組み合わせで独自の効果音を定義する
 * ============================================================ */

export type Blip = {
  /** 再生開始オフセット（秒） */
  at: number;
  /** 開始周波数(Hz) */
  from: number;
  /** 終了周波数(Hz) */
  to: number;
  /** 長さ（秒） */
  dur: number;
  type: OscillatorType;
  /** 相対音量 0..1 */
  vol: number;
};

/** Blip列をまとめて鳴らす */
export function playBlips(ac: AudioContext, blips: Blip[], masterVol = 0.14) {
  const t0 = ac.currentTime;
  const master = ac.createGain();
  master.gain.value = masterVol;
  master.connect(ac.destination);
  for (const b of blips) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = b.type;
    osc.frequency.setValueAtTime(b.from, t0 + b.at);
    osc.frequency.exponentialRampToValueAtTime(b.to, t0 + b.at + b.dur);
    g.gain.setValueAtTime(b.vol, t0 + b.at);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + b.at + b.dur);
    osc.connect(g).connect(master);
    osc.start(t0 + b.at);
    osc.stop(t0 + b.at + b.dur + 0.02);
  }
}

/**
 * AudioContext の生成/破棄を管理するフック。
 * `ensure()` をポインタイベント内で呼ぶと Context を用意して返す。
 */
export function useGameAudio() {
  const acRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    return () => {
      const ac = acRef.current;
      if (ac && ac.state !== "closed") ac.close().catch(() => {});
      acRef.current = null;
    };
  }, []);

  const ensure = (): AudioContext | null => {
    if (acRef.current && acRef.current.state !== "closed") {
      if (acRef.current.state === "suspended") {
        acRef.current.resume().catch(() => {});
      }
      return acRef.current;
    }
    try {
      const w = window as Window & { webkitAudioContext?: typeof AudioContext };
      const Ctor = window.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) return null;
      acRef.current = new Ctor();
    } catch {
      return null;
    }
    return acRef.current;
  };

  return { ensure };
}
