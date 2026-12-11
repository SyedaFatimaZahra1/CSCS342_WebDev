import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export default function OpsChart({ operations = {} }) {
  const data = Object.entries(operations)
    .map(([name, count]) => ({
      operation: name.charAt(0).toUpperCase() + name.slice(1),
      count: Number(count) || 0,
    }));

  if (!data.length) {
    return <p className="ops-chart-empty">No operation counts were recorded for this trace.</p>;
  }

  return (
    <div className="ops-chart-wrap">
      <ResponsiveContainer width="100%" height={250}>
        <BarChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 12 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#304158" />
          <XAxis dataKey="operation" tick={{ fill: "#aab8ca", fontSize: 11 }} axisLine={{ stroke: "#52647c" }} tickLine={false} />
          <YAxis allowDecimals={false} width={32} tick={{ fill: "#aab8ca", fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ fill: "rgba(20,184,166,0.08)" }}
            contentStyle={{ background: "#101d30", border: "1px solid #40536c", borderRadius: 8, color: "#f1f5fb" }}
            labelStyle={{ color: "#f1f5fb" }}
          />
          <Bar dataKey="count" name="Operations" fill="#14b8a6" radius={[5, 5, 0, 0]} maxBarSize={48} />
        </BarChart>
      </ResponsiveContainer>
      <p className="ops-chart-axis-note">Horizontal axis: operation type · Vertical axis: number of times recorded</p>
    </div>
  );
}
