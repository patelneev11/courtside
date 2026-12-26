type MetricProps = {
  label: string;
  value: string | number;
};

export function Metric({ label, value }: MetricProps) {
  return (
    <dl className="cs-metric">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </dl>
  );
}
