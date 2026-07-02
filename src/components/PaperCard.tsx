import type { ReactNode } from "react";

export type PaperColor =
  | "paper"
  | "cream"
  | "red"
  | "blue"
  | "yellow"
  | "green";

const colorClasses: Record<PaperColor, string> = {
  paper: "bg-fes-paper text-fes-ink",
  cream: "bg-fes-cream text-fes-ink",
  red: "bg-fes-red text-white",
  blue: "bg-fes-blue text-white",
  yellow: "bg-fes-yellow text-fes-ink",
  green: "bg-fes-green text-white",
};

type PaperCardProps = {
  children: ReactNode;
  color?: PaperColor;
  /** 影の強さ。カードの「浮き」具合 */
  elevation?: "sm" | "md" | "lg";
  className?: string;
};

const shadowClasses = {
  sm: "shadow-paper-sm",
  md: "shadow-paper",
  lg: "shadow-paper-lg",
} as const;

/**
 * 紙カード。二重影（段差 + 落ち影）と白い縁取りで
 * 「切り紙を台紙に貼った」見た目を作る共通パーツ。
 */
export default function PaperCard({
  children,
  color = "paper",
  elevation = "md",
  className = "",
}: PaperCardProps) {
  return (
    <div
      className={`rounded-paper border-4 border-fes-paper ${colorClasses[color]} ${shadowClasses[elevation]} ${className}`}
    >
      {children}
    </div>
  );
}
