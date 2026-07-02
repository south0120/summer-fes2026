"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import GameShell from "@/components/GameShell";
import PaperCard from "@/components/PaperCard";
import GoldfishGameCanvas, {
  type GoldfishStats,
} from "@/components/goldfish/GoldfishGameCanvas";

const DURATION = 60;
const POI_TOTAL = 3;

/** リザルトのオカン総評 */
function okanComment(score: number): string {
  if (score >= 300) return "大漁や！！金魚鉢が足りひんで！屋台のおっちゃん涙目や";
  if (score >= 180) return "めっちゃすくえたやん！金魚すくい名人の素質あるで";
  if (score >= 80) return "ええ感じや！ポイのあつかいが様になってきたな";
  if (score > 0) return "ぼちぼちやな！ポイはそーっと使うのがコツやで";
  return "あらら、一匹もあかんかったか…オカンと特訓や！";
}

export default function GoldfishPage() {
  const [phase, setPhase] = useState<"ready" | "playing" | "result">("ready");
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(DURATION);
  const [poiLeft, setPoiLeft] = useState(POI_TOTAL);
  const [durability, setDurability] = useState(100);
  const [stats, setStats] = useState<GoldfishStats>({ caught: 0, scoops: 0 });
  const [runId, setRunId] = useState(0);

  const start = () => {
    setScore(0);
    setTimeLeft(DURATION);
    setPoiLeft(POI_TOTAL);
    setDurability(100);
    setStats({ caught: 0, scoops: 0 });
    setRunId((n) => n + 1); // Canvas を作り直してリスタート
    setPhase("playing");
  };

  const handlePoiChange = useCallback((left: number, dur: number) => {
    setPoiLeft(left);
    setDurability(dur);
  }, []);

  const handleEnd = useCallback((finalScore: number, s: GoldfishStats) => {
    setScore(finalScore);
    setStats(s);
    setPhase("result");
  }, []);

  const gaugeColor =
    durability > 50 ? "bg-fes-blue" : durability > 25 ? "bg-fes-yellow" : "bg-fes-red";

  return (
    <GameShell
      title="金魚すくい"
      emoji="🐠"
      accent="blue"
      scoreboard={
        <>
          <span>スコア: {score}</span>
          <span className="flex flex-col items-center gap-1 leading-none">
            <span className="text-sm" aria-label={`のこりポイ ${poiLeft}枚`}>
              {poiLeft > 0 ? "🥄".repeat(poiLeft) : "🥄なし"}
            </span>
            <span
              className="block h-2 w-16 overflow-hidden rounded-full bg-fes-cream-deep"
              role="img"
              aria-label={`ポイ耐久度 ${durability}%`}
            >
              <span
                className={`block h-full rounded-full transition-[width] duration-200 ${gaugeColor}`}
                style={{ width: `${durability}%` }}
              />
            </span>
          </span>
          <span className={timeLeft <= 5 && phase === "playing" ? "text-fes-red" : ""}>
            のこり: {timeLeft}秒
          </span>
        </>
      }
      overlay={
        phase === "ready" ? (
          <PaperCard elevation="lg" className="w-full max-w-xs px-6 py-6 text-center">
            <h2 className="font-hand text-3xl font-bold text-fes-blue">🐠 金魚すくい</h2>
            <p className="mt-3 font-maru text-sm font-bold leading-relaxed">
              ポイをドラッグでうごかして
              <br />
              タップで金魚をすくおう！
              <br />
              ポイは3枚・制限時間60秒。
            </p>
            <p className="mt-2 font-maru text-xs font-bold text-fes-ink/60">
              すくうたびにポイは消耗…大物はとくに注意！
              <br />
              🐟 和金 10/30点 ・ 🐡 出目金 50点 ・ ✨ こがね 100点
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
              すくった金魚 {stats.caught}匹（{stats.scoops}すくい）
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
        poiTotal={POI_TOTAL}
        onScoreChange={setScore}
        onTimeChange={setTimeLeft}
        onPoiChange={handlePoiChange}
        onEnd={handleEnd}
      />
    </GameShell>
  );
}
