"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import GameShell from "@/components/GameShell";
import PaperCard from "@/components/PaperCard";
import ShootingGameCanvas, {
  type ShootingStats,
} from "@/components/shooting/ShootingGameCanvas";

const DURATION = 30;

/** リザルトのオカン総評 */
function okanComment(score: number): string {
  if (score >= 400) return "射的の天才あらわれたで！景品ぜんぶ持ってき！";
  if (score >= 250) return "めっちゃうまいやん！屋台のおっちゃんもびっくりや";
  if (score >= 120) return "なかなかスジええで！もう一回いっとく？";
  if (score > 0) return "まだまだこれからや！つぎは小さい的ねらってみ〜";
  return "あらら…オカンと特訓しよか。もう一回や！";
}

export default function ShootingPage() {
  const [phase, setPhase] = useState<"ready" | "playing" | "result">("ready");
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(DURATION);
  const [stats, setStats] = useState<ShootingStats>({ hits: 0, shots: 0 });
  const [runId, setRunId] = useState(0);

  const start = () => {
    setScore(0);
    setTimeLeft(DURATION);
    setStats({ hits: 0, shots: 0 });
    setRunId((n) => n + 1); // Canvas を作り直してリスタート
    setPhase("playing");
  };

  const handleEnd = useCallback((finalScore: number, s: ShootingStats) => {
    setScore(finalScore);
    setStats(s);
    setPhase("result");
  }, []);

  const accuracy =
    stats.shots > 0 ? Math.round((stats.hits / stats.shots) * 100) : 0;

  return (
    <GameShell
      title="射的"
      emoji="🎯"
      accent="red"
      scoreboard={
        <>
          <span>スコア: {score}</span>
          <span className={timeLeft <= 5 && phase === "playing" ? "text-fes-red" : ""}>
            のこり: {timeLeft}秒
          </span>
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
            <p className="mt-2 font-maru text-xs font-bold text-fes-ink/60">
              ちいさい的ほど高得点！
              <br />
              🎈 風船 10/30点 ・ 🥫 缶 20/50点
            </p>
            <button
              type="button"
              onClick={start}
              className="mt-5 w-full rounded-full bg-fes-red px-6 py-3 font-maru text-lg font-bold text-white shadow-paper transition-transform active:translate-y-0.5 active:shadow-paper-press"
            >
              はじめる！
            </button>
          </PaperCard>
        ) : phase === "result" ? (
          <PaperCard elevation="lg" className="w-full max-w-xs px-6 py-6 text-center">
            <h2 className="font-hand text-2xl font-bold text-fes-red">けっか発表！</h2>
            <p className="mt-2 font-hand text-5xl font-bold text-fes-ink">
              {score}
              <span className="text-2xl">点</span>
            </p>
            <p className="mt-1 font-maru text-xs font-bold text-fes-ink/60">
              命中 {stats.hits} / {stats.shots} 発（{accuracy}%）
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
              className="mt-4 w-full rounded-full bg-fes-red px-6 py-3 font-maru text-lg font-bold text-white shadow-paper transition-transform active:translate-y-0.5 active:shadow-paper-press"
            >
              もう一回！
            </button>
          </PaperCard>
        ) : null
      }
    >
      <ShootingGameCanvas
        key={runId}
        playing={phase === "playing"}
        duration={DURATION}
        onScoreChange={setScore}
        onTimeChange={setTimeLeft}
        onEnd={handleEnd}
      />
    </GameShell>
  );
}
