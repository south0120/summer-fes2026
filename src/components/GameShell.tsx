import Link from "next/link";
import type { ReactNode } from "react";
import PaperCard from "./PaperCard";

export type GameAccent = "red" | "blue" | "green" | "yellow";

const accentText: Record<GameAccent, string> = {
  red: "text-fes-red",
  blue: "text-fes-blue",
  green: "text-fes-green",
  yellow: "text-fes-yellow-deep",
};

const accentStripe: Record<GameAccent, string> = {
  red: "stripe-awning-red",
  blue: "stripe-awning-blue",
  green: "stripe-awning-green",
  yellow: "stripe-awning-yellow",
};

export type GameShellProps = {
  /** ゲームタイトル（例: 射的） */
  title: string;
  /** タイトル横の絵文字 */
  emoji: string;
  /** ゲームのテーマカラー */
  accent: GameAccent;
  /**
   * スコア/残り時間などの表示枠。
   * ゲーム実装側が state を持ち、ReactNode を渡す。
   */
  scoreboard?: ReactNode;
  /**
   * 開始画面・リザルト画面のスロット。
   * ステージ全面に z-10 で被さる。null なら非表示。
   */
  overlay?: ReactNode;
  /**
   * ゲームステージ本体（Canvas を持つクライアントコンポーネントを差す）。
   * ステージは縦持ち基準の aspect-[3/4]・relative。
   * children は absolute inset-0 で全面に広がる。
   */
  children: ReactNode;
};

/**
 * 各ゲーム共通レイアウト。
 * ヘッダー（タイトル + 会場マップへ戻る）/ スコア枠 / ステージ / オーバーレイ。
 */
export default function GameShell({
  title,
  emoji,
  accent,
  scoreboard,
  overlay,
  children,
}: GameShellProps) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 py-6">
      {/* ヘッダー */}
      <header className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="rounded-paper border-2 border-fes-cream-deep bg-fes-paper px-3 py-2 font-maru text-sm font-bold shadow-paper-sm transition-transform active:translate-y-0.5 active:shadow-paper-press"
        >
          ← 会場マップへ
        </Link>
        <h1
          className={`font-hand text-3xl font-bold ${accentText[accent]} drop-shadow-[0_2px_0_rgba(0,0,0,.12)]`}
        >
          {emoji} {title}
        </h1>
      </header>

      {/* 屋台テントの帯 */}
      <div className={`h-4 rounded-full ${accentStripe[accent]} shadow-paper-sm`} />

      {/* スコア表示枠 */}
      {scoreboard && (
        <PaperCard elevation="sm" className="px-4 py-2">
          <div className="flex items-center justify-around font-maru font-bold">
            {scoreboard}
          </div>
        </PaperCard>
      )}

      {/* ゲームステージ（Canvas 差し込み位置） */}
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-paper border-4 border-fes-paper bg-fes-cream shadow-paper">
        <div data-game-stage className="absolute inset-0">
          {children}
        </div>
        {overlay && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-fes-ink/30 p-6">
            {overlay}
          </div>
        )}
      </div>

      <p className="text-center font-maru text-xs text-fes-ink/60">
        夏祭り 2026 — かみのお祭りひろば
      </p>
    </main>
  );
}
