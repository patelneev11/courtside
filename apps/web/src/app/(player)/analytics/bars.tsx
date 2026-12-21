/** Single-series bar chart: one hue, rounded data ends, 2px gaps, hover tooltip per bar, table for screen readers. */
export function Bars({
  data,
  max,
  unit,
  label,
  height = 64,
}: {
  data: { key: string; label: string; value: number }[];
  max: number;
  unit: string;
  label: string;
  height?: number;
}) {
  const w = 100 / data.length;
  return (
    <figure>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} aria-hidden>
        <line x1="0" x2="100" y1={height - 0.5} y2={height - 0.5} className="stroke-ink/15" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {data.map((d, i) => {
          const h = Math.max(2, (d.value / max) * (height - 2));
          return (
            <g key={d.key} className="group">
              <rect x={i * w} y={0} width={w} height={height} fill="transparent">
                <title>{`${d.label}: ${d.value} ${unit}`}</title>
              </rect>
              <rect x={i * w + 0.4} y={height - h} width={w - 0.8} height={h} rx="1" className="pointer-events-none fill-primary transition-opacity group-hover:opacity-70" />
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">{label}</figcaption>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}><th scope="row">{d.label}</th><td>{d.value} {unit}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
