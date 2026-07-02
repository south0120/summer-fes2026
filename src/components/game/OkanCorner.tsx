"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { pick } from "./canvas";

/* ============================================================
 * オカンのリアクション演出（ステージ左下）共通部
 * - useOkanReaction() で show(mood) を取得し、命中/ミスなどで呼ぶ
 * - <OkanCorner reaction={reaction} /> をステージ内に置く
 * ============================================================ */

export type OkanMood = "happy" | "great" | "miss";

export type OkanReaction = { mood: OkanMood; text: string; id: number };

export function useOkanReaction(lines: Record<OkanMood, string[]>) {
  const [reaction, setReaction] = useState<OkanReaction | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idRef = useRef(0);
  const linesRef = useRef(lines);
  linesRef.current = lines;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // rAFループ内からも呼べるよう参照安定にしておく
  const show = useCallback((mood: OkanMood) => {
    idRef.current += 1;
    setReaction({ mood, text: pick(linesRef.current[mood]), id: idRef.current });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setReaction(null), 1500);
  }, []);

  return { reaction, show };
}

export default function OkanCorner({ reaction }: { reaction: OkanReaction | null }) {
  return (
    <div className="pointer-events-none absolute bottom-1.5 left-2 z-[5] flex items-end gap-1.5">
      <div key={reaction?.id ?? 0} className={reaction ? `okan-${reaction.mood}` : ""}>
        <Image
          src="/mascot/okan-avatar.png"
          alt="オカン"
          width={52}
          height={80}
          className="drop-shadow-[0_2px_2px_rgba(0,0,0,0.25)]"
          priority
        />
      </div>
      {reaction && (
        <div
          key={`b-${reaction.id}`}
          className="okan-bubble mb-8 rounded-paper border-2 border-fes-cream-deep bg-fes-paper px-2.5 py-1.5 font-maru text-xs font-bold text-fes-ink shadow-paper-sm"
        >
          {reaction.text}
        </div>
      )}

      <style>{`
        @keyframes okanBubbleIn {
          0% { transform: scale(0.5); opacity: 0; }
          60% { transform: scale(1.08); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        .okan-bubble { animation: okanBubbleIn 0.22s ease-out both; transform-origin: left bottom; }
        @keyframes okanHop {
          0%, 100% { transform: translateY(0); }
          40% { transform: translateY(-9px); }
        }
        .okan-happy { animation: okanHop 0.35s ease-out; }
        .okan-great { animation: okanHop 0.35s ease-out 2; }
        @keyframes okanShake {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(-6deg); }
          75% { transform: rotate(6deg); }
        }
        .okan-miss { animation: okanShake 0.3s ease-in-out; transform-origin: bottom center; }
      `}</style>
    </div>
  );
}
