"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import GameShell from "@/components/GameShell";
import PaperCard from "@/components/PaperCard";
import YoyoGameCanvas, { type YoyoStats } from "@/components/yoyo/YoyoGameCanvas";

const DURATION = 45;
const STRINGS = 5;

/** リザルトのオカン総評 */
function okanComment(score: number): string {
  if (score >= 180) return "ヨーヨーマスターや！こよりの神様ついとるで！";
  if (score >= 100) return "ようけつれたなぁ！金のヨーヨーもねらえそうや";
  if (score >= 40) return "ええ調子や！ゆれの折り返しでタップすると当てやすいで";
  if (score > 0) return "こよりは大事に使うんやで〜。もう一回いこ！";
  return "全部ぬれてもうた…つぎはゆっくりねらってみ！";
}

export default function YoyoPage() {
  const [phase, setPhase] = useState<"ready" | "playing" | "result">("ready");
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(DURATION);
  const [stringsLeft, setStringsLeft] = useState(STRINGS);
  const [stats, setStats] = useState<YoyoStats>({ caught: 0, drops: 0 });
  const [runId, setRunId] = useState(0);

  const start = () => {
    setScore(0);
    setTimeLeft(DURATION);
    setStringsLeft(STRINGS);
    setStats({ caught: 0, drops: 0 });
    setRunId((n) => n + 1); // Canvas を作り直してリスタート
    setPhase("playing");
  };

  const handleEnd = useCallback((finalScore: number, s: YoyoStats) => {
    setScore(finalScore);
    setStats(s);
    setPhase("result");
  }, []);

  return (
    <GameShell
      title="ヨーヨーつり"
      emoji="🎈"
      accent="yellow"
      scoreboard={
        <>
          <span>スコア: {score}</span>
          <span className={stringsLeft <= 1 && phase === "playing" ? "text-fes-red" : ""}>
            こより: {stringsLeft > 0 ? "🧵".repeat(stringsLeft) : "なし"}
          </span>
          <span className={timeLeft <= 5 && phase === "playing" ? "text-fes-red" : ""}>
            のこり: {timeLeft}秒
          </span>
        </>
      }
      overlay={
        phase === "ready" ? (
          <PaperCard elevation="lg" className="w-full max-w-xs px-6 py-6 text-center">
            <h2 className="font-hand text-3xl font-bold text-fes-yellow-deep">
              🎈 ヨーヨーつり
            </h2>
            <p className="mt-3 font-maru text-sm font-bold leading-relaxed">
              ゆれるこよりをタップでのばして、
              <br />
              ヨーヨーの輪ゴムをひっかけよう！
              <br />
              空振りするとこよりがぬれて切れる…
            </p>
            <p className="mt-2 font-maru text-xs font-bold text-fes-ink/60">
              🔴🔵 10点 ・ 🟢 20点 ・ ⭐ 金50点
              <br />
              こより5本 ／ 制限時間45秒
            </p>
            <button
              type="button"
              onClick={start}
              className="mt-5 w-full rounded-full bg-fes-yellow px-6 py-3 font-maru text-lg font-bold text-fes-ink shadow-paper transition-transform active:translate-y-0.5 active:shadow-paper-press"
            >
              はじめる！
            </button>
          </PaperCard>
        ) : phase === "result" ? (
          <PaperCard elevation="lg" className="w-full max-w-xs px-6 py-6 text-center">
            <h2 className="font-hand text-2xl font-bold text-fes-yellow-deep">
              けっか発表！
            </h2>
            <p className="mt-2 font-hand text-5xl font-bold text-fes-ink">
              {score}
              <span className="text-2xl">点</span>
            </p>
            <p className="mt-1 font-maru text-xs font-bold text-fes-ink/60">
              つれたヨーヨー {stats.caught}個（チャレンジ {stats.drops}回）
            </p>
            <div className="mt-3 flex items-center justify-center gap-2">
              <Image
                src="/mascot/okan-avatar.png"
                alt="オカン"
                width={44}
                height={68}
              />
              <p className="rounded-paper border-2 border-fes-cream-deep bg-fes-cream px-3 py-2 text-left font-maru text-xs font-bold leading-relaxed">
                {okanComment(score)}
              </p>
            </div>
            <button
              type="button"
              onClick={start}
              className="mt-4 w-full rounded-full bg-fes-yellow px-6 py-3 font-maru text-lg font-bold text-fes-ink shadow-paper transition-transform active:translate-y-0.5 active:shadow-paper-press"
            >
              もう一回！
            </button>
          </PaperCard>
        ) : null
      }
    >
      <YoyoGameCanvas
        key={runId}
        playing={phase === "playing"}
        duration={DURATION}
        onScoreChange={setScore}
        onTimeChange={setTimeLeft}
        onStringChange={setStringsLeft}
        onEnd={handleEnd}
      />
    </GameShell>
  );
}
