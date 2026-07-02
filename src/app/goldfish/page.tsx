"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import GameShell from "@/components/GameShell";
import PaperCard from "@/components/PaperCard";
import GoldfishGameCanvas, {
  type GoldfishStats,
} from "@/components/goldfish/GoldfishGameCanvas";

const DURATION = 60;
const POI_COUNT = 3;

/** リザルトのオカン総評 */
function okanComment(score: number): string {
  if (score >= 200) return "金魚すくい名人や！屋台のおっちゃん涙目やで！";
  if (score >= 120) return "ようけすくったなぁ！水槽からっぽになるとこやったわ";
  if (score >= 60) return "ええ感じや！デメキンねらうと一気に増えるで";
  if (score > 0) return "そーっとすくうのがコツやで。もう一回いこ！";
  return "ポイばっかり破れてもうた…オカンと特訓や！";
}

export default function GoldfishPage() {
  const [phase, setPhase] = useState<"ready" | "playing" | "result">("ready");
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(DURATION);
  const [poisLeft, setPoisLeft] = useState(POI_COUNT);
  const [stats, setStats] = useState<GoldfishStats>({ caught: 0, scoops: 0 });
  const [runId, setRunId] = useState(0);

  const start = () => {
    setScore(0);
    setTimeLeft(DURATION);
    setPoisLeft(POI_COUNT);
    setStats({ caught: 0, scoops: 0 });
    setRunId((n) => n + 1); // Canvas を作り直してリスタート
    setPhase("playing");
  };

  const handleEnd = useCallback((finalScore: number, s: GoldfishStats) => {
    setScore(finalScore);
    setStats(s);
    setPhase("result");
  }, []);

  return (
    <GameShell
      title="金魚すくい"
      emoji="🐠"
      accent="blue"
      scoreboard={
        <>
          <span>スコア: {score}</span>
          <span className={poisLeft <= 1 && phase === "playing" ? "text-fes-red" : ""}>
            ポイ: {poisLeft > 0 ? "🥄".repeat(poisLeft) : "なし"}
          </span>
          <span className={timeLeft <= 5 && phase === "playing" ? "text-fes-red" : ""}>
            のこり: {timeLeft}秒
          </span>
        </>
      }
      overlay={
        phase === "ready" ? (
          <PaperCard elevation="lg" className="w-full max-w-xs px-6 py-6 text-center">
            <h2 className="font-hand text-3xl font-bold text-fes-blue">
              🐠 金魚すくい
            </h2>
            <p className="mt-3 font-maru text-sm font-bold leading-relaxed">
              ポイを動かして、金魚のいるところで
              <br />
              タップしてすくおう！
              <br />
              ポイは紙。すくうたびに破れていく…
            </p>
            <p className="mt-2 font-maru text-xs font-bold text-fes-ink/60">
              🐠 赤10点 ・ 🟡 黄20点 ・ ⚫ デメキン50点
              <br />
              ポイ3枚 ／ 制限時間60秒
            </p>
            <button
              type="button"
              onClick={start}
              className="mt-5 w-full rounded-full bg-fes-blue px-6 py-3 font-maru text-lg font-bold text-white shadow-paper transition-transform active:translate-y-0.5 active:shadow-paper-press"
            >
              はじめる！
            </button>
          </PaperCard>
        ) : phase === "result" ? (
          <PaperCard elevation="lg" className="w-full max-w-xs px-6 py-6 text-center">
            <h2 className="font-hand text-2xl font-bold text-fes-blue">けっか発表！</h2>
            <p className="mt-2 font-hand text-5xl font-bold text-fes-ink">
              {score}
              <span className="text-2xl">点</span>
            </p>
            <p className="mt-1 font-maru text-xs font-bold text-fes-ink/60">
              すくった金魚 {stats.caught}匹（すくい {stats.scoops}回）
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
              className="mt-4 w-full rounded-full bg-fes-blue px-6 py-3 font-maru text-lg font-bold text-white shadow-paper transition-transform active:translate-y-0.5 active:shadow-paper-press"
            >
              もう一回！
            </button>
          </PaperCard>
        ) : null
      }
    >
      <GoldfishGameCanvas
        key={runId}
        playing={phase === "playing"}
        duration={DURATION}
        onScoreChange={setScore}
        onTimeChange={setTimeLeft}
        onPoiChange={setPoisLeft}
        onEnd={handleEnd}
      />
    </GameShell>
  );
}
