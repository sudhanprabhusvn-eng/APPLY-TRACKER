import { PieChart as PieIcon } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, EmptyState } from '../common/index.js';

/**
 * Reusable accessible chart card rendering either a Doughnut/Pie or Bar chart
 * paired with a tabular color+text breakdown.
 */
export function DistributionChartCard({
  title,
  description,
  data = [],
  variant = 'donut',
  emptyTitle = 'No data available yet',
  emptyDescription = 'Distribution metrics will appear once records exist.',
}) {
  const total = data.reduce((sum, item) => sum + (item.value || 0), 0);
  const nonZeroData = data.filter((item) => item.value > 0);

  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardContent>
        {total === 0 ? (
          <EmptyState
            icon={PieIcon}
            title={emptyTitle}
            description={emptyDescription}
            className="border-0 py-8"
          />
        ) : (
          <div className="space-y-4">
            <div
              className="h-56 w-full"
              role="img"
              aria-label={`${title}: ${data.map((d) => `${d.name} ${d.value}`).join(', ')}`}
            >
              <ResponsiveContainer width="100%" height="100%">
                {variant === 'donut' ? (
                  <PieChart>
                    <Pie
                      data={nonZeroData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {nonZeroData.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--color-surface-card)',
                        borderColor: 'var(--color-surface-border)',
                        borderRadius: '0.5rem',
                        color: 'var(--color-ink-primary)',
                        fontSize: '0.75rem',
                      }}
                    />
                  </PieChart>
                ) : (
                  <BarChart
                    data={data}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--color-surface-border)"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fill: 'var(--color-ink-secondary)', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={80}
                      tick={{ fill: 'var(--color-ink-secondary)', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--color-surface-muted)' }}
                      contentStyle={{
                        backgroundColor: 'var(--color-surface-card)',
                        borderColor: 'var(--color-surface-border)',
                        borderRadius: '0.5rem',
                        color: 'var(--color-ink-primary)',
                        fontSize: '0.75rem',
                      }}
                    />
                    <Bar dataKey="value" name="Count" radius={[0, 6, 6, 0]} maxBarSize={26}>
                      {data.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-surface-border pt-3">
              {data.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between rounded-lg bg-surface-muted/60 px-2.5 py-1.5 text-xs"
                >
                  <span className="flex items-center gap-1.5 text-ink-secondary truncate">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.fill }}
                      aria-hidden="true"
                    />
                    {item.name}
                  </span>
                  <span className="font-semibold text-ink-primary">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default DistributionChartCard;
