import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCompactIDR, formatIDR } from '../lib/finance';

export interface MonthlyCashflowPoint {
  month: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

interface MonthlyCashflowChartProps {
  data: MonthlyCashflowPoint[];
  monthsRange: 6 | 12;
  onChangeMonthsRange: (months: 6 | 12) => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number;
    color: string;
    payload: MonthlyCashflowPoint;
  }>;
  label?: string;
}

const CashflowTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-lg">
      <p className="text-xs font-semibold text-slate-900">{label}</p>
      <div className="mt-2 space-y-1 text-xs">
        <div className="flex items-center justify-between gap-6">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-xs bg-teal-700" />
            Pemasukan
          </span>
          <span className="font-mono font-medium text-teal-800 tabular-nums">
            {formatIDR(point.income)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-xs bg-rose-500" />
            Pengeluaran
          </span>
          <span className="font-mono font-medium text-rose-600 tabular-nums">
            {formatIDR(point.expense)}
          </span>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-6 border-t border-slate-100 pt-1.5">
          <span className="font-medium text-slate-700">Selisih Bersih</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              point.net >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatIDR(point.net, true)}
          </span>
        </div>
      </div>
    </div>
  );
};

export const MonthlyCashflowChart: React.FC<MonthlyCashflowChartProps> = ({
  data,
  monthsRange,
  onChangeMonthsRange,
}) => {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Tren Pemasukan vs Pengeluaran Bulanan
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Perbandingan arus kas masuk dan keluar {monthsRange} bulan terakhir
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2.5 w-2.5 rounded-xs bg-teal-700" />
              Pemasukan
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
              Pengeluaran
            </span>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {([6, 12] as const).map((range) => (
              <button
                key={range}
                type="button"
                onClick={() => onChangeMonthsRange(range)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  monthsRange === range
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {range} Bln
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
            barGap={6}
            barCategoryGap="24%"
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="#E2E8F0"
            />
            <XAxis
              dataKey="label"
              axisLine={{ stroke: '#CBD5E1' }}
              tickLine={false}
              tick={{ fill: '#64748B', fontSize: 11 }}
              dy={6}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={72}
              tick={{
                fill: '#64748B',
                fontSize: 11,
                fontFamily: 'IBM Plex Mono, monospace',
              }}
              tickFormatter={(val: number) =>
                val === 0 ? 'Rp 0' : formatCompactIDR(val)
              }
            />
            <Tooltip
              content={<CashflowTooltip />}
              cursor={{ fill: '#F1F5F9', opacity: 0.7 }}
            />
            <Bar
              dataKey="income"
              name="Pemasukan"
              fill="#0F766E"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
            <Bar
              dataKey="expense"
              name="Pengeluaran"
              fill="#F43F5E"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
