"use client";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
export function CollectionChart({
  data,
}: {
  data: { month: string; collected: number }[];
}) {
  return (
    <div
      style={{ width: "100%", height: 260 }}
      role="img"
      aria-label="Six-month collection trend; exact figures in the table below"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="month" />
          <YAxis width={65} />
          <Tooltip />
          <Bar
            dataKey="collected"
            name="Collected (INR)"
            fill="#27836a"
            radius={[5, 5, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
