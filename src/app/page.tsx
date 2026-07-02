import Link from "next/link";
import Image from "next/image";
import PaperCard from "@/components/PaperCard";
import Lantern from "@/components/Lantern";
import okanAvatar from "../../public/mascot/okan-avatar.png";

/* ============================================================
 * トップページ = 夜の縁日ポータル（ペーパークラフト調）
 * 紺の夜空にちぎり紙の看板・提灯・紙花火を重ね、
 * ミニゲームの屋台カードとスケジュール帯を並べる
 * ============================================================ */

type Booth = {
  href: string;
  title: string;
  emoji: string;
  description: string;
  stripe: string;
  button: string;
  tilt: string;
};

const booths: Booth[] = [
  {
    href: "/shooting",
    title: "射的",
    emoji: "🎯",
    description: "うごく的をねらいうち！30秒でハイスコアをめざせ",
    stripe: "stripe-awning-red",
    button: "bg-fes-red text-white",
    tilt: "tilt-l",
  },
  {
    href: "/goldfish",
    title: "金魚すくい",
    emoji: "🐠",
    description: "ポイがやぶれる前に、金魚をたくさんすくおう",
    stripe: "stripe-awning-blue",
    button: "bg-fes-blue text-white",
    tilt: "tilt-r",
  },
  {
    href: "/ring-toss",
    title: "わなげ",
    emoji: "🍩",
    description: "うごく棒を先読みして輪をなげろ！5投勝負",
    stripe: "stripe-awning-green",
    button: "bg-fes-green text-white",
    tilt: "tilt-r",
  },
  {
    href: "/yoyo",
    title: "ヨーヨーつり",
    emoji: "🎈",
    description: "ゆれるこよりで、ぷかぷかヨーヨーをつり上げろ",
    stripe: "stripe-awning-yellow",
    button: "bg-fes-yellow text-fes-ink",
    tilt: "tilt-l",
  },
];

const schedule = [
  { time: "18:00", label: "オープニング", emoji: "🏮" },
  { time: "18:30", label: "射的大会", emoji: "🎯" },
  { time: "19:00", label: "金魚すくい", emoji: "🐠" },
  { time: "19:30", label: "わなげタイム", emoji: "🍩" },
  { time: "20:00", label: "花火大会", emoji: "🎆" },
  { time: "20:30", label: "ヨーヨーつり", emoji: "🎈" },
  { time: "21:00", label: "エンディング", emoji: "🌙" },
];

const lanternColors = ["#E5372B", "#F2B705", "#3FA34D", "#2B6CB0", "#E5372B", "#F2B705"];

const FIREWORK_COLORS = ["#E5372B", "#F2B705", "#3FA34D", "#2B6CB0"];

/** 紙花火（色紙の短冊を放射状に貼った風） */
function PaperFirework({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <rect
          key={i}
          x="47.5"
          y="8"
          width="5"
          height="24"
          rx="2.5"
          fill={FIREWORK_COLORS[i % FIREWORK_COLORS.length]}
          transform={`rotate(${i * 30} 50 50)`}
        />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <circle
          key={`c${i}`}
          cx={50 + 42 * Math.cos((i * Math.PI) / 4)}
          cy={50 + 42 * Math.sin((i * Math.PI) / 4)}
          r="3"
          fill="#FFFDF5"
        />
      ))}
      <circle cx="50" cy="50" r="6" fill="#FFFDF5" />
    </svg>
  );
}

/** ちぎり紙の台紙。テキストは歪ませず、背景レイヤーだけ #torn-edge で歪ませる */
function TornPaper({
  children,
  className = "",
  bgClassName = "bg-fes-paper",
}: {
  children: React.ReactNode;
  className?: string;
  bgClassName?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <div
        className={`filter-torn texture-washi absolute inset-0 rounded-lg ${bgClassName}`}
        aria-hidden="true"
      />
      <div className="relative">{children}</div>
    </div>
  );
}

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-8 px-4 py-6">
      {/* ちぎり紙フィルタの定義（.filter-torn から参照） */}
      <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
        <filter id="torn-edge" x="-8%" y="-12%" width="116%" height="124%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="8" />
        </filter>
      </svg>

      {/* ロゴ看板 */}
      <header className="flex items-center justify-between">
        <TornPaper className="-rotate-1">
          <p className="px-4 py-2 font-hand text-xl font-bold text-fes-ink">
            🏮 夏祭り 2026
          </p>
        </TornPaper>
        <TornPaper className="rotate-1">
          <p className="px-3 py-2 font-maru text-xs font-bold text-fes-ink">
            かみのお祭りひろば
          </p>
        </TornPaper>
      </header>

      {/* ヒーロー: 提灯 + 紙花火 + ちぎり紙の大看板 */}
      <section className="relative">
        {/* 紙花火（夜空に貼った色紙） */}
        <PaperFirework className="absolute -top-2 left-0 w-16 opacity-90 sm:w-20" />
        <PaperFirework className="absolute right-2 top-6 w-12 opacity-80 sm:w-16" />
        <PaperFirework className="absolute -top-4 right-16 w-9 opacity-70" />

        {/* 提灯の列 */}
        <div className="flex w-full items-start justify-center gap-2 sm:gap-4">
          {lanternColors.map((color, i) => (
            <Lantern
              key={i}
              color={color}
              className={`w-9 sm:w-12 ${i % 2 === 0 ? "mt-0" : "mt-4"}`}
            />
          ))}
        </div>

        {/* 大看板 */}
        <div className="relative mx-auto mt-5 max-w-md">
          <TornPaper className="rotate-[-0.6deg]">
            <div className="px-6 py-6 text-center sm:px-10">
              <p className="font-maru text-sm font-bold tracking-[0.2em] text-fes-ink/70">
                ✦ ねらって、すくって、なげて。✦
              </p>
              <h1 className="mt-2 font-hand text-6xl font-bold leading-none sm:text-7xl">
                <span className="text-fes-red drop-shadow-[0_3px_0_rgba(179,34,27,.25)]">
                  夏祭り
                </span>
                <span className="ml-2 text-fes-blue drop-shadow-[0_3px_0_rgba(31,82,136,.25)]">
                  2026
                </span>
              </h1>
              <p className="mt-3 font-maru text-xs font-bold leading-relaxed text-fes-ink/80 sm:text-sm">
                紙でできた夜のお祭りひろばへようこそ。
                <br />
                屋台のミニゲームで、いっぱいあそんでいってや！
              </p>
            </div>
          </TornPaper>
        </div>

        {/* CTA */}
        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <a
            href="#games"
            className="w-full max-w-xs rounded-full border-4 border-fes-paper bg-fes-red px-6 py-3 text-center shadow-paper transition-transform hover:scale-[1.03] active:translate-y-0.5 active:shadow-paper-press sm:w-auto"
          >
            <span className="font-maru text-lg font-bold text-white">
              🎮 ミニゲームであそぶ
            </span>
            <span className="block font-maru text-[10px] font-bold text-white/85">
              ぜんぶ無料・4つの屋台
            </span>
          </a>
          <a
            href="#schedule"
            className="w-full max-w-xs rounded-full border-4 border-fes-paper bg-fes-green px-6 py-3 text-center shadow-paper transition-transform hover:scale-[1.03] active:translate-y-0.5 active:shadow-paper-press sm:w-auto"
          >
            <span className="font-maru text-lg font-bold text-white">
              🗓 スケジュールをみる
            </span>
            <span className="block font-maru text-[10px] font-bold text-white/85">
              今夜のおたのしみ
            </span>
          </a>
        </div>
      </section>

      {/* 案内役: オカン */}
      <div className="flex w-full items-end justify-center gap-3">
        <Image
          src={okanAvatar}
          alt="案内役のオカン"
          className="w-20 drop-shadow-[0_3px_0_rgba(0,0,0,.15)] sm:w-24"
          priority
        />
        <div className="relative mb-4">
          {/* 吹き出しのしっぽ（紙の三角） */}
          <span
            className="absolute -left-2 bottom-4 h-4 w-4 rotate-45 border-b-4 border-l-4 border-fes-paper bg-fes-paper"
            aria-hidden="true"
          />
          <PaperCard elevation="sm" className="texture-washi px-4 py-3">
            <p className="font-hand text-lg font-bold leading-snug">
              いらっしゃい！
              <br />
              どの屋台からまわる？
            </p>
          </PaperCard>
        </div>
      </div>

      {/* ミニゲームの屋台（夜紺のパネル） */}
      <section
        id="games"
        className="relative scroll-mt-4 rounded-[22px] border-4 border-fes-paper bg-fes-night p-4 shadow-paper-lg sm:p-6"
      >
        <span className="absolute left-6 top-2 text-fes-yellow" aria-hidden="true">
          ✦
        </span>
        <span className="absolute right-8 top-10 text-fes-yellow/70" aria-hidden="true">
          ✧
        </span>
        <span className="absolute bottom-6 left-3 text-fes-yellow/60" aria-hidden="true">
          ✧
        </span>

        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-hand text-2xl font-bold text-fes-cream drop-shadow-[0_2px_0_rgba(0,0,0,.35)] sm:text-3xl">
            🎪 ミニゲームで遊ぼう！
          </h2>
          <span className="rotate-2 rounded-paper bg-fes-yellow px-2.5 py-1 font-maru text-[10px] font-bold text-fes-ink shadow-paper-sm">
            ぜんぶ
            <br />
            無料！
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {booths.map((booth) => (
            <Link
              key={booth.href}
              href={booth.href}
              className={`block ${booth.tilt} transition-transform hover:rotate-0 hover:scale-[1.03] active:scale-[0.98]`}
            >
              <PaperCard elevation="lg" className="texture-washi overflow-hidden">
                {/* テントの帯（切り絵の波縁） */}
                <div className={`h-6 ${booth.stripe} edge-scallop-b`} />
                <div className="flex flex-col items-center px-5 pb-4 pt-3 text-center">
                  <span
                    className="text-6xl drop-shadow-[0_3px_0_rgba(0,0,0,.15)]"
                    aria-hidden="true"
                  >
                    {booth.emoji}
                  </span>
                  <h3 className="mt-2 font-hand text-3xl font-bold">{booth.title}</h3>
                  <p className="mt-1 min-h-8 font-maru text-xs font-bold opacity-80">
                    {booth.description}
                  </p>
                  <span
                    className={`mt-3 w-full rounded-full px-4 py-2 font-maru text-sm font-bold shadow-paper-sm ${booth.button}`}
                  >
                    遊ぶ →
                  </span>
                </div>
              </PaperCard>
            </Link>
          ))}
        </div>
      </section>

      {/* スケジュール帯（夜紺のパネル） */}
      <section
        id="schedule"
        className="scroll-mt-4 rounded-[22px] border-4 border-fes-paper bg-fes-night p-4 shadow-paper-lg sm:p-6"
      >
        <h2 className="mb-3 font-hand text-2xl font-bold text-fes-cream drop-shadow-[0_2px_0_rgba(0,0,0,.35)]">
          🏮 今夜のスケジュール
        </h2>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {schedule.map((item) => (
            <div
              key={item.time}
              className="min-w-[104px] shrink-0 rounded-paper border-2 border-fes-cream/25 bg-fes-night-deep px-3 py-2.5 text-center"
            >
              <p className="font-hand text-xl font-bold text-fes-yellow">{item.time}</p>
              <p className="mt-0.5 font-maru text-[11px] font-bold leading-tight text-fes-cream">
                {item.label}
              </p>
              <p className="mt-1 text-lg" aria-hidden="true">
                {item.emoji}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-2 font-maru text-[10px] font-bold text-fes-cream/50">
          ※ 雰囲気づくりの飾りやで。ゲームはいつでもあそべるで！
        </p>
      </section>

      <footer className="pb-4 text-center">
        <div className="mx-auto mb-3 h-3 w-44 rounded-full stripe-awning-yellow shadow-paper-sm" />
        <p className="font-maru text-xs text-fes-cream/70 drop-shadow-[0_1px_2px_rgba(0,0,0,.4)]">
          © 2026 夏祭りゲームひろば — かみのお祭りひろば
        </p>
      </footer>
    </main>
  );
}
