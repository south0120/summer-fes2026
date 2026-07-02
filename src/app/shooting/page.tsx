"use client";

import { useState } from "react";
import GameShell from "@/components/GameShell";
import PaperCard from "@/components/PaperCard";

/**
 * 射的ページ（枠のみ）。
 * ゲームロジック実装時は、下の data-game-stage 直下のプレースホルダを
 * <ShootingGameCanvas /> （Canvas を持つクライアントコンポーネント）に
 * 差し替え、score / timeLeft を state 管理して scoreboard に渡す。
 */
export default function ShootingPage() {
  const [phase, setPhase] = useState<"ready" | "playing">("ready");
  const score = 0;
  const timeLeft = 30;

  return (
    <GameShell
      title="射的"
      emoji="🎯"
      accent="red"
      scoreboard={
        <>
          <span>スコア: {score}</span>
          <span>のこり: {timeLeft}秒</span>
        </>
      }
      overlay={
        phase === "ready" ? (
          <PaperCard elevation="lg" className="w-full max-w-xs px-6 py-6 text-center">
            <h2 className="font-hand text-3xl font-bold text-fes-red">🎯 射的</h2>
            <p className="mt-3 font-maru text-sm font-bold leading-relaxed">
              左右にうごく的を
              <br />
              タップでねらいうち！
              <br />
              制限時間は30秒。
            </p>
            <button
              type="button"
              onClick={() => setPhase("playing")}
              className="mt-5 w-full rounded-full bg-fes-red px-6 py-3 font-maru text-lg font-bold text-white shadow-paper transition-transform active:translate-y-0.5 active:shadow-paper-press"
            >
              はじめる！
            </button>
          </PaperCard>
        ) : null
      }
    >
      {/* TODO(game): ここを <ShootingGameCanvas /> に差し替える（Canvasは absolute inset-0 で全面） */}
      {/* TODO(game): ここにオカンのリアクション演出が入る（素材: /public/mascot/okan-sprite.webp。命中/ミス時にステージ隅で反応させる想定） */}
      <div className="flex h-full flex-col items-center justify-center gap-3 text-fes-ink/50">
        <span className="text-5xl" aria-hidden="true">
          🎈🥫🎈
        </span>
        <p className="font-maru text-sm font-bold">
          ここにCanvasゲーム（実装予定）
        </p>
      </div>
    </GameShell>
  );
}
