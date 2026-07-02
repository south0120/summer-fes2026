import Link from "next/link";
import Image from "next/image";
import PaperCard from "@/components/PaperCard";
import Lantern from "@/components/Lantern";
import type { PaperColor } from "@/components/PaperCard";
import okanAvatar from "../../public/mascot/okan-avatar.png";

type Booth = {
  href: string;
  title: string;
  emoji: string;
  description: string;
  color: PaperColor;
  stripe: string;
  tilt: string;
};

const booths: Booth[] = [
  {
    href: "/shooting",
    title: "射的",
    emoji: "🎯",
    description: "うごく的をねらいうち！30秒でハイスコアをめざせ",
    color: "red",
    stripe: "stripe-awning-red",
    tilt: "tilt-l",
  },
  {
    href: "/goldfish",
    title: "金魚すくい",
    emoji: "🐠",
    description: "ポイがやぶれる前に、金魚をたくさんすくおう",
    color: "blue",
    stripe: "stripe-awning-blue",
    tilt: "tilt-r",
  },
  {
    href: "/ring-toss",
    title: "わなげ",
    emoji: "🍩",
    description: "ゆれる棒にタイミングよく輪をなげろ！3投勝負",
    color: "green",
    stripe: "stripe-awning-green",
    tilt: "tilt-l",
  },
];

const lanternColors = ["#E5372B", "#F2B705", "#3FA34D", "#2B6CB0", "#E5372B"];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center gap-6 px-4 py-8">
      {/* 提灯の列 */}
      <div className="flex w-full items-start justify-center gap-2">
        {lanternColors.map((color, i) => (
          <Lantern
            key={i}
            color={color}
            className={`w-10 sm:w-12 ${i % 2 === 0 ? "mt-0" : "mt-3"}`}
          />
        ))}
      </div>

      {/* タイトル */}
      <header className="text-center">
        <p className="font-maru text-sm font-bold tracking-widest text-fes-cream/90 drop-shadow-[0_1px_2px_rgba(0,0,0,.4)]">
          かみのお祭りひろばへ ようこそ
        </p>
        <h1 className="mt-1 font-hand text-5xl font-bold text-fes-yellow drop-shadow-[0_0_16px_rgba(255,190,90,.75)] sm:text-6xl [text-shadow:0_3px_0_rgba(120,25,15,.55)]">
          夏祭り 2026
        </h1>
        <div className="mx-auto mt-3 h-3 w-40 rounded-full stripe-awning-yellow shadow-paper-sm" />
      </header>

      {/* 会場の案内役: オカン（文化祭マスコット流用） */}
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
          <PaperCard elevation="sm" className="px-4 py-3">
            <p className="font-hand text-lg font-bold leading-snug">
              いらっしゃい！
              <br />
              どのゲームであそぶ？
            </p>
          </PaperCard>
        </div>
      </div>

      {/* 屋台ポスターカード */}
      <div className="flex w-full flex-col gap-6 py-2">
        {booths.map((booth) => (
          <Link
            key={booth.href}
            href={booth.href}
            className={`block ${booth.tilt} transition-transform hover:rotate-0 hover:scale-[1.03] active:scale-[0.98]`}
          >
            <PaperCard color={booth.color} elevation="lg" className="overflow-hidden">
              {/* テントの帯（切り絵の波縁） */}
              <div className={`h-6 ${booth.stripe} edge-scallop-b`} />
              <div className="flex items-center gap-4 px-5 py-4">
                <span
                  className="text-5xl drop-shadow-[0_2px_0_rgba(0,0,0,.2)]"
                  aria-hidden="true"
                >
                  {booth.emoji}
                </span>
                <div>
                  <h2 className="font-hand text-3xl font-bold">{booth.title}</h2>
                  <p className="mt-1 font-maru text-xs font-bold opacity-90">
                    {booth.description}
                  </p>
                </div>
                <span className="ml-auto font-hand text-2xl" aria-hidden="true">
                  →
                </span>
              </div>
            </PaperCard>
          </Link>
        ))}
      </div>

      <footer className="font-maru text-xs text-fes-cream/70 drop-shadow-[0_1px_2px_rgba(0,0,0,.4)]">
        © 2026 夏祭りゲームひろば
      </footer>
    </main>
  );
}
