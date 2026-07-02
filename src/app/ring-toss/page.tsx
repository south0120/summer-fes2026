"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import GameShell from "@/components/GameShell";
import PaperCard from "@/components/PaperCard";
import RingTossGameCanvas, {
  type RingTossStats,
} from "@/components/ring-toss/RingTossGameCanvas";

const THROWS = 5;

/** リザルトのオカン総評（満点250点） */
function okanComment(score: number): string {
  if (score >= 200) return "ほぼパーフェクトや！輪投げの神様つれてきたんか！？";
  if (score >= 120) return "ええ腕しとるわ〜！動く棒もこわくないな！";
  if (score >= 50) return "なかなかやるやん！真ん中の棒は先読みがコツやで";
  if (score > 0) return "感覚つかめてきたやろ？つぎはど真ん中ねらお！";
  return "ドンマイドンマイ！輪はなげてなんぼや、もう一回！";
}

export default function RingTossPage() {
  const [phase, setPhase] = useState<"ready" | "playing" | "result">("ready");
  const [score, setScore] = useState(0);
  const [throwsLeft, setThrowsLeft] = useState(THROWS);
  const [stats, setStats] = useState<RingTossStats>({ hits: 0, best: 0 });
  const [runId, setRunId] = useState(0);

  const start = () => {
    setScore(0);
    setThrowsLeft(THROWS);
    setStats({ hits: 0, best: 0 });
    setRunId((n) => n + 1); // Canvas を作り直してリスタート
    setPhase("playing");
  };

  const handleEnd = useCallback((finalScore: number, s: RingTossStats) => {
    setScore(finalScore);
    setStats(s);
    setPhase("result");
  }, []);

  return (
    <GameShell
      title="わなげ"
      emoji="🍩"
      accent="green"
      scoreboard={
        <>
          <span>スコア: {score}</span>
          <span className={throwsLeft <= 1 && phase === "playing" ? "text-fes-red" : ""}>
            のこり: {throwsLeft}投
          </span>
        </>
      }
      overlay={
        phase === "ready" ? (
          <PaperCard elevation="lg" className="w-full max-w-xs px-6 py-6 text-center">
            <h2 className="font-hand text-3xl font-bold text-fes-green">
              🍩 わなげ
            </h2>
            <p className="mt-3 font-maru text-sm font-bold leading-relaxed">
              ねらった場所をタップすると
              <br />
              輪が飛んでいくよ。
              <br />
              まんなかの動く棒は先読みがコツ！
            </p>
            <p className="mt-2 font-maru text-xs font-bold text-fes-ink/60">
              はしの棒10点 ・ 動く棒30点
              <br />
              ど真ん中なら50点！ ／ 5投勝負
            </p>
            <button
              type="button"
              onClick={start}
              className="mt-5 w-full rounded-full bg-fes-green px-6 py-3 font-maru text-lg font-bold text-white shadow-paper transition-transform active:translate-y-0.5 active:shadow-paper-press"
            >
              はじめる！
            </button>
          </PaperCard>
        ) : phase === "result" ? (
          <PaperCard elevation="lg" className="w-full max-w-xs px-6 py-6 text-center">
            <h2 className="font-hand text-2xl font-bold text-fes-green">けっか発表！</h2>
            <p className="mt-2 font-hand text-5xl font-bold text-fes-ink">
              {score}
              <span className="text-2xl">点</span>
            </p>
            <p className="mt-1 font-maru text-xs font-bold text-fes-ink/60">
              命中 {stats.hits} / {THROWS} 投
              {stats.best > 0 ? ` ・ 最高 ${stats.best}点` : ""}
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
              className="mt-4 w-full rounded-full bg-fes-green px-6 py-3 font-maru text-lg font-bold text-white shadow-paper transition-transform active:translate-y-0.5 active:shadow-paper-press"
            >
              もう一回！
            </button>
          </PaperCard>
        ) : null
      }
    >
      <RingTossGameCanvas
        key={runId}
        playing={phase === "playing"}
        throwsTotal={THROWS}
        onScoreChange={setScore}
        onThrowsChange={setThrowsLeft}
        onEnd={handleEnd}
      />
    </GameShell>
  );
}
