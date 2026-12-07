function EngravedRosette({
  cx,
  cy,
  count,
  scale,
  flip = false,
}: {
  cx: number;
  cy: number;
  count: number;
  scale: number;
  flip?: boolean;
}) {
  return (
    <g className={flip ? "rosette rosette-b" : "rosette rosette-a"}>
      {Array.from({ length: count }).map((_, index) => {
        const progress = index / (count - 1);
        const x = cx + Math.sin(index * 0.9 + (flip ? 1 : 0)) * 6;
        const y = cy + Math.cos(index * 0.72) * 5;
        const rx = (150 + progress * 560) * scale;
        const ry = (96 + progress * 330) * scale;
        const rotation = (flip ? 16 : -24) + Math.sin(index * 0.55) * 7;
        const stroke = index % 5 === 0 ? "#d99a3d" : "#eae4d8";
        const opacity = (flip ? 0.1 : 0.16) * (1 - progress * 0.5);

        return (
          <ellipse
            key={index}
            cx={x}
            cy={y}
            rx={rx}
            ry={ry}
            fill="none"
            stroke={stroke}
            strokeWidth={flip ? 0.65 : 0.8}
            opacity={opacity}
            transform={`rotate(${rotation} ${x} ${y})`}
          />
        );
      })}
    </g>
  );
}

export function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="ambient-bg pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="ambient-base" />
      <div className="ambient-engraving">
        <svg viewBox="0 0 1440 1000" preserveAspectRatio="xMidYMid slice">
          <EngravedRosette cx={1080} cy={270} count={40} scale={1} />
          <EngravedRosette cx={220} cy={900} count={30} scale={0.72} flip />
        </svg>
      </div>
      <div className="ambient-horizon" />
      <div className="ambient-noise" />
      <div className="ambient-vignette" />
    </div>
  );
}
