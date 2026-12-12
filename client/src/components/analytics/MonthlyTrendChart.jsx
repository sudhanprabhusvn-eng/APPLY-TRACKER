import { TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { mapMonthlyTrendData } from '../../services/analyticsService.js';
import { Card, CardContent, CardHeader, EmptyState } from '../common/index.js';

/**
 * Time-series area chart rendering UTC monthly application volume from `/api/analytics`.
 */
export function MonthlyTrendChart({ monthlyTrend = [], months = 6 }) {
  const chartData = mapMonthlyTrendData(monthlyTrend);
  const totalInWindow = chartData.reduce((sum, item) => sum + item.count, 0);

  return (
    <Card>
      <CardHeader
        title="Application Trend"
        description={`Monthly applications over the trailing ${months} months (UTC).`}
      />
      <CardContent>
        {totalInWindow === 0 ? (
          <EmptyState
            icon={TrendingUp}
            title="No applications in selected window"
            description="Submit applications or choose a longer trailing month window to view trends."
            className="border-0 py-8"
          />
        ) : (
          <div
            className="h-64 w-full"
            role="img"
            aria-label={`Monthly application trend: ${chartData
              .map((d) => `${d.label} ${d.count}`)
              .join(', ')}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="applytrackTrendGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0f6856" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#0f6856" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-surface-border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--color-ink-secondary)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--color-surface-border)' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'var(--color-ink-secondary)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-surface-card)',
                    borderColor: 'var(--color-surface-border)',
                    borderRadius: '0.5rem',
                    color: 'var(--color-ink-primary)',
                    fontSize: '0.75rem',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  name="Applications"
                  stroke="#0f6856"
                  strokeWidth={2}
                  fill="url(#applytrackTrendGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default MonthlyTrendChart;
