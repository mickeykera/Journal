import { getValenceMeta } from "../data/feelings";

interface MoodBloomProps {
  valence: number;
  size?: number;
  className?: string;
}

/**
 * Organic layered State of Mind bloom inspired by Apple's iOS Journal / Health mood visualizer.
 * Scales petal fullness, rotation, and semantic color smoothly across [-1, +1].
 */
export function MoodBloom({ valence, size = 48, className = "" }: MoodBloomProps) {
  const clamped = Math.max(-1, Math.min(1, valence));
  const meta = getValenceMeta(clamped);
  const norm = (clamped + 1) / 2; // 0 = very unpleasant, 1 = very pleasant

  // Petal count / fullness shifts smoothly with emotional valence
  const petalSpread = 0.72 + norm * 0.34;
  const innerScale = 0.42 + norm * 0.28;
  const rotation = -18 + norm * 36;
  const petals = [0, 60, 120, 180, 240, 300];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{
        transition: "transform 260ms var(--ease-out)",
      }}
    >
      <circle cx="50" cy="50" r="46" fill={meta.bgVar} />
      <g transform={`translate(50 50) rotate(${rotation})`}>
        {petals.map((angle, i) => (
          <g key={angle} transform={`rotate(${angle}) scale(${petalSpread})`}>
            <ellipse
              cx="0"
              cy="-20"
              rx={13 + norm * 5}
              ry={20 + norm * 4}
              fill={meta.petalVar}
              fillOpacity={i % 2 === 0 ? 0.56 : 0.38}
            />
          </g>
        ))}
        <circle cx="0" cy="0" r={16 * innerScale + 7} fill={meta.petalVar} fillOpacity="0.9" />
        <circle cx="0" cy="0" r={7 * innerScale + 3} fill="#ffffff" fillOpacity="0.82" />
      </g>
    </svg>
  );
}
