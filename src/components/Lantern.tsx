type LanternProps = {
  /** 提灯本体の色 */
  color?: string;
  className?: string;
};

/**
 * 切り紙風の提灯（インラインSVG・画像アセット不使用）。
 * 並べて使うときは親側で flex + gap を組む。
 */
export default function Lantern({
  color = "#E5372B",
  className = "",
}: LanternProps) {
  return (
    <svg
      viewBox="0 0 60 88"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {/* 吊り紐 */}
      <line x1="30" y1="0" x2="30" y2="8" stroke="#3A2E2A" strokeWidth="2" />
      {/* 上蓋 */}
      <rect x="18" y="8" width="24" height="7" rx="3" fill="#3A2E2A" />
      {/* 本体 */}
      <ellipse cx="30" cy="44" rx="26" ry="30" fill={color} />
      {/* 骨（リブ） */}
      <path
        d="M18 16 C10 30 10 58 18 72 M30 14 L30 74 M42 16 C50 30 50 58 42 72"
        stroke="rgba(0,0,0,.18)"
        strokeWidth="2"
        fill="none"
      />
      {/* ハイライト（紙の照り） */}
      <ellipse cx="21" cy="32" rx="6" ry="10" fill="rgba(255,255,255,.35)" />
      {/* 下蓋 */}
      <rect x="20" y="70" width="20" height="6" rx="3" fill="#3A2E2A" />
      {/* 房 */}
      <line x1="30" y1="76" x2="30" y2="86" stroke="#F2B705" strokeWidth="3" />
    </svg>
  );
}
