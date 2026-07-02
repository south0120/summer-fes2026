import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        fes: {
          red: "#E5372B",
          "red-deep": "#B3221B",
          blue: "#2B6CB0",
          "blue-deep": "#1F5288",
          yellow: "#F2B705",
          "yellow-deep": "#C79403",
          green: "#3FA34D",
          "green-deep": "#2F7E3B",
          cream: "#FBF3DC",
          "cream-deep": "#F3E6C2",
          ink: "#3A2E2A",
          paper: "#FFFDF5",
          // 夜空の紺（切り紙の台紙）
          night: "#273069",
          "night-deep": "#1C2450",
        },
      },
      boxShadow: {
        // 紙を重ねた二重影（段差 + 落ち影）
        paper: "0 2px 0 rgba(0,0,0,.15), 0 8px 16px rgba(0,0,0,.18)",
        "paper-sm": "0 1px 0 rgba(0,0,0,.12), 0 4px 8px rgba(0,0,0,.14)",
        "paper-lg": "0 3px 0 rgba(0,0,0,.15), 0 14px 28px rgba(0,0,0,.22)",
        "paper-press": "0 1px 0 rgba(0,0,0,.15), 0 2px 4px rgba(0,0,0,.16)",
      },
      fontFamily: {
        hand: ["var(--font-yomogi)", "cursive"],
        maru: ["var(--font-zen-maru)", "sans-serif"],
        body: ["var(--font-noto-sans)", "sans-serif"],
      },
      borderRadius: {
        paper: "14px",
      },
    },
  },
  plugins: [],
};
export default config;
