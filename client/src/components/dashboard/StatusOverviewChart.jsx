import { BarChart3 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { APPLICATION_STATUSES, STATUS_COLORS } from '../../utils/constants.js';
import { Card, CardContent, CardHeader, EmptyState } from '../common/index.js';

/**
 * Visualizes application pipeline counts by backend status using real analytics counts.
 */
export function StatusOverviewChart({ byStatus = {}, totalApplications = 0 }) {
  const data = APPLICATION_STATUSES.map((status) => ({
    status,
    count: Number(byStatus[status] ?? 0),
    fill: STATUS_COLORS[status] || '#0f6856',
  }));

  return (
    <Card>
      <CardHeader
        title="Application Status Overview"
        description="Current distribution across your pipeline stages."
      />
      <CardContent>
        {totalApplications === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No application pipeline data yet"
            description="Status distribution will render automatically after you record your first application."
            className="border-0 py-8"
          />
        ) : (
          <div className="space-y-4">
            <div
              className="h-60 w-full"
              role="img"
              aria-label={`Application status breakdown: ${data
                .map((item) => `${item.status} ${item.count}`)
                .join(', ')}`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-surface-border)" vertical={false} />
                  <XAxis
                    dataKey="status"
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
                    cursor={{ fill: 'var(--color-surface-muted)' }}
                    contentStyle={{
                      backgroundColor: 'var(--color-surface-card)',
                      borderColor: 'var(--color-surface-border)',
                      borderRadius: '0.5rem',
                      color: 'var(--color-ink-primary)',
                      fontSize: '0.75rem',
                    }}
                  />
                  <Bar dataKey="count" name="Applications" radius={[6, 6, 0, 0]} maxBarSize={44}>
                    {data.map((entry) => (
                      <Cell key={entry.status} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-surface-border sm:grid-cols-5">
              {data.map((item) => (
                <div
                  key={item.status}
                  className="flex items-center justify-between rounded-lg bg-surface-muted/60 px-2.5 py-1.5 text-xs"
                >
                  <span className="flex items-center gap-1.5 text-ink-secondary truncate">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: item.fill }}
                      aria-hidden="true"
                    />
                    {item.status}
                  </span>
                  <span className="font-semibold text-ink-primary">{item.count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default StatusOverviewChart;
