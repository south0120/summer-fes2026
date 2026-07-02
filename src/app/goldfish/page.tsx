"use client";

import { useState } from "react";
import GameShell from "@/components/GameShell";
import PaperCard from "@/components/PaperCard";

/**
 * 金魚すくいページ（枠のみ）。
 * ゲームロジック実装時は、下のプレースホルダを <GoldfishGameCanvas /> に
 * 差し替え、score / ポイ残数 / ポイ耐久度を state 管理して scoreboard に渡す。
 */
export default function GoldfishPage() {
  const [phase, setPhase] = useState<"ready" | "playing">("ready");
  const score = 0;
  const poiLeft = 3;

  return (
    <GameShell
      title="金魚すくい"
      emoji="🐠"
      accent="blue"
      scoreboard={
        <>
          <span>スコア: {score}</span>
          <span>ポイ: {"🥄".repeat(poiLeft)}</span>
          <span>のこり: 60秒</span>
        </>
      }
      overlay={
        phase === "ready" ? (
          <PaperCard elevation="lg" className="w-full max-w-xs px-6 py-6 text-center">
            <h2 className="font-hand text-3xl font-bold text-fes-blue">
              🐠 金魚すくい
            </h2>
            <p className="mt-3 font-maru text-sm font-bold leading-relaxed">
              およぐ金魚をタイミングよくタップ！
              <br />
              ポイは3枚。やぶれたらおしまい。
              <br />
              制限時間は60秒。
            </p>
            <button
              type="button"
              onClick={() => setPhase("playing")}
              className="mt-5 w-full rounded-full bg-fes-blue px-6 py-3 font-maru text-lg font-bold text-white shadow-paper transition-transform active:translate-y-0.5 active:shadow-paper-press"
            >
              はじめる！
            </button>
          </PaperCard>
        ) : null
      }
    >
      {/* TODO(game): ここを <GoldfishGameCanvas /> に差し替える（Canvasは absolute inset-0 で全面） */}
      {/* TODO(game): ここにオカンのリアクション演出が入る（素材: /public/mascot/okan-sprite.webp。金魚ゲット/ポイ破れ時にステージ隅で反応させる想定） */}
      <div className="flex h-full flex-col items-center justify-center gap-3 text-fes-ink/50">
        <span className="text-5xl" aria-hidden="true">
          🐠🐟🐠
        </span>
        <p className="font-maru text-sm font-bold">
          ここにCanvasゲーム（実装予定）
        </p>
      </div>
    </GameShell>
  );
}
