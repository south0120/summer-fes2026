import type { Metadata, Viewport } from "next";
import { Yomogi, Zen_Maru_Gothic, Noto_Sans_JP } from "next/font/google";
import "./globals.css";

const yomogi = Yomogi({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-yomogi",
  display: "swap",
  preload: false,
});

const zenMaru = Zen_Maru_Gothic({
  weight: ["400", "700", "900"],
  subsets: ["latin"],
  variable: "--font-zen-maru",
  display: "swap",
  preload: false,
});

const notoSans = Noto_Sans_JP({
  subsets: ["latin"],
  variable: "--font-noto-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "夏祭り 2026",
  description:
    "紙工作の夏祭り会場へようこそ。射的・金魚すくい・わなげ・ヨーヨーつりで遊ぼう！",
};

export const viewport: Viewport = {
  themeColor: "#FBF3DC",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body
        className={`${yomogi.variable} ${zenMaru.variable} ${notoSans.variable} font-body antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
