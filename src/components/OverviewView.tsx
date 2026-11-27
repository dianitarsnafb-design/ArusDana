import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  buildExpenseBreakdown,
  buildMonthlyCashflow,
  buildPortfolioSummary,
  formatCompactIDR,
  formatDateID,
  formatIDR,
  formatNumberID,
} from '../lib/finance';
import { AssetClass, InvestmentEntry, TransactionEntry } from '../types/finance';
import { ExpenseAiAnalysisCard } from './ExpenseAiAnalysisCard';
import { MonthlyCashflowChart } from './MonthlyCashflowChart';

interface OverviewViewProps {
  transactions: TransactionEntry[];
  investments: InvestmentEntry[];
  isLoading: boolean;
  onOpenNewEntry: (mode: 'transaction' | 'investment') => void;
  onNavigate: (tab: 'transactions' | 'portfolio' | 'sheets') => void;
}

const ASSET_CLASS_COLORS: Record<AssetClass, string> = {
  Emas: '#CA8A04',
  Saham: '#0F766E',
  'Surat Berharga': '#4F46E5',
  'Tabungan Cash': '#059669',
  Reksadana: '#0284C7',
  Kripto: '#D97706',
};

export const OverviewView: React.FC<OverviewViewProps> = ({
  transactions,
  investments,
  isLoading,
  onOpenNewEntry,
  onNavigate,
}) => {
  const [monthsRange, setMonthsRange] = useState<6 | 12>(6);

  const metrics = useMemo(() => {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, '0')}`;
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonth = `${prevDate.getFullYear()}-${String(
      prevDate.getMonth() + 1
    ).padStart(2, '0')}`;

    let totalIncome = 0;
    let totalExpense = 0;
    let monthIncome = 0;
    let monthExpense = 0;
    let prevMonthIncome = 0;
    let prevMonthExpense = 0;
    let hasPrevMonthData = false;

    for (const tx of transactions) {
      if (tx.tipe === 'Pemasukan') {
        totalIncome += tx.jumlah;
        if (tx.tanggal.startsWith(currentMonth)) monthIncome += tx.jumlah;
        if (tx.tanggal.startsWith(prevMonth)) {
          prevMonthIncome += tx.jumlah;
          hasPrevMonthData = true;
        }
      } else {
        totalExpense += tx.jumlah;
        if (tx.tanggal.startsWith(currentMonth)) monthExpense += tx.jumlah;
        if (tx.tanggal.startsWith(prevMonth)) {
          prevMonthExpense += tx.jumlah;
          hasPrevMonthData = true;
        }
      }
    }

    const netCashBalance = totalIncome - totalExpense;
    const monthNet = monthIncome - monthExpense;
    const prevMonthNet = prevMonthIncome - prevMonthExpense;
    const monthNetDiff = monthNet - prevMonthNet;
    const monthNetPctChange =
      prevMonthNet !== 0
        ? (monthNetDiff / Math.abs(prevMonthNet)) * 100
        : null;
    const savingRate =
      monthIncome > 0 ? ((monthIncome - monthExpense) / monthIncome) * 100 : 0;

    const portfolio = buildPortfolioSummary(investments);
    const totalNetWorth = netCashBalance + portfolio.totalMarketValue;

    return {
      totalIncome,
      totalExpense,
      netCashBalance,
      monthIncome,
      monthExpense,
      monthNet,
      prevMonthNet,
      monthNetDiff,
      monthNetPctChange,
      hasPrevMonthData,
      savingRate,
      portfolio,
      totalNetWorth,
    };
  }, [transactions, investments]);

  const monthlyCashflow = useMemo(
    () => buildMonthlyCashflow(transactions, monthsRange),
    [transactions, monthsRange]
  );

  const expenseBreakdown = useMemo(
    () => buildExpenseBreakdown(transactions).slice(0, 5),
    [transactions]
  );

  const recentTransactions = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
        .slice(0, 6),
    [transactions]
  );

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-4 h-7 w-40 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-32 rounded bg-slate-100" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-7" />
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-5" />
        </div>
      </div>
    );
  }

  const isCompletelyEmpty =
    transactions.length === 0 && investments.length === 0;

  if (isCompletelyEmpty) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <h2 className="font-display text-xl font-semibold text-slate-900">
          Spreadsheet sudah terhubung, siap mencatat
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
          Belum ada catatan pemasukan, pengeluaran, atau investasi di
          spreadsheet Anda. Mulai catat entri pertama agar ringkasan kekayaan
          dan portofolio Anda terbentuk otomatis.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onOpenNewEntry('transaction')}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Catat Transaksi Pertama
          </button>
          <button
            type="button"
            onClick={() => onOpenNewEntry('investment')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <TrendingUp className="h-4 w-4" />
            Catat Investasi Pertama
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top 4-column KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Total Kekayaan Bersih
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatIDR(metrics.totalNetWorth)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Kas + Nilai Portofolio Investasi
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Saldo Kas Bersih</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
              metrics.netCashBalance >= 0 ? 'text-slate-900' : 'text-red-600'
            }`}
          >
            {formatIDR(metrics.netCashBalance)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Masuk {formatCompactIDR(metrics.totalIncome)} · Keluar{' '}
            {formatCompactIDR(metrics.totalExpense)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Nilai Portofolio Investasi
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatIDR(metrics.portfolio.totalMarketValue)}
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-xs tabular-nums">
            {metrics.portfolio.totalUnrealizedPL >= 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <TrendingUp className="h-3.5 w-3.5" />
                Untung {formatCompactIDR(metrics.portfolio.totalUnrealizedPL)} (
                +{metrics.portfolio.totalReturnPct.toFixed(1)}%)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-medium text-red-600">
                <TrendingDown className="h-3.5 w-3.5" />
                Rugi {formatCompactIDR(metrics.portfolio.totalUnrealizedPL)} (
                {metrics.portfolio.totalReturnPct.toFixed(1)}%)
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              Saldo Bersih Bulan Ini
            </p>
            <span className="text-[11px] text-slate-400 tabular-nums">
              Tabungan {metrics.savingRate.toFixed(0)}%
            </span>
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
              metrics.monthNet >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatIDR(metrics.monthNet, true)}
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-xs tabular-nums">
            {!metrics.hasPrevMonthData ? (
              <span className="text-slate-500">
                Pemasukan − Pengeluaran (belum ada data bulan lalu)
              </span>
            ) : metrics.monthNetDiff > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                Naik {formatCompactIDR(metrics.monthNetDiff)}
                {metrics.monthNetPctChange !== null &&
                  ` (+${metrics.monthNetPctChange.toFixed(1)}%)`}{' '}
                vs bulan lalu
              </span>
            ) : metrics.monthNetDiff < 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-red-600">
                <TrendingDown className="h-3.5 w-3.5 shrink-0" />
                Turun {formatCompactIDR(Math.abs(metrics.monthNetDiff))}
                {metrics.monthNetPctChange !== null &&
                  ` (${metrics.monthNetPctChange.toFixed(1)}%)`}{' '}
                vs bulan lalu
              </span>
            ) : (
              <span className="font-medium text-slate-600">
                Stabil · sama dengan bulan lalu
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main 2-column analytics section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Monthly Income vs Expense Bar Chart (Recharts) */}
        <MonthlyCashflowChart
          data={monthlyCashflow}
          monthsRange={monthsRange}
          onChangeMonthsRange={setMonthsRange}
        />

        {/* Right: Portfolio Asset Allocation */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Alokasi Portofolio
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Distribusi berdasarkan jenis instrumen
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('portfolio')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              Lihat Portofolio
            </button>
          </div>

          {metrics.portfolio.byAssetClass.length === 0 ? (
            <div className="mt-8 py-8 text-center">
              <p className="text-sm text-slate-500">
                Belum ada aset investasi tercatat.
              </p>
              <button
                type="button"
                onClick={() => onOpenNewEntry('investment')}
                className="mt-3 text-xs font-medium text-teal-700 hover:underline"
              >
                + Catat Investasi Pertama
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              {/* Segmented Horizontal Allocation Bar */}
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                {metrics.portfolio.byAssetClass.map((item) => (
                  <div
                    key={item.jenis}
                    style={{
                      width: `${Math.max(2, item.pct)}%`,
                      backgroundColor: ASSET_CLASS_COLORS[item.jenis],
                    }}
                    title={`${item.jenis}: ${item.pct.toFixed(1)}%`}
                  />
                ))}
              </div>

              <div className="divide-y divide-slate-100">
                {metrics.portfolio.byAssetClass.map((item) => (
                  <div
                    key={item.jenis}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-xs"
                        style={{
                          backgroundColor: ASSET_CLASS_COLORS[item.jenis],
                        }}
                      />
                      <span className="font-medium text-slate-800">
                        {item.jenis}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 font-mono tabular-nums">
                      <span className="text-xs text-slate-500">
                        {item.pct.toFixed(1)}%
                      </span>
                      <span className="font-medium text-slate-900">
                        {formatCompactIDR(item.value)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Automatic AI Monthly Expense Burden Analysis */}
      <ExpenseAiAnalysisCard transactions={transactions} />

      {/* Bottom 2-column: Recent Activity & Top Holdings / Expenses */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recent Transactions */}
        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Transaksi Terbaru
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              Semua Transaksi
            </button>
          </div>
          {recentTransactions.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              Belum ada transaksi masuk atau keluar.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-4 px-6 py-3.5 transition-colors hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {tx.deskripsi || tx.kategori}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      <span>{tx.kategori}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>{tx.akun}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatDateID(tx.tanggal)}
                      </span>
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div
                      className={`inline-flex items-center gap-1 font-mono text-sm font-medium tabular-nums ${
                        tx.tipe === 'Pemasukan'
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {tx.tipe === 'Pemasukan' ? (
                        <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5 text-red-500" />
                      )}
                      {tx.tipe === 'Pemasukan' ? '+' : '-'}
                      {formatIDR(tx.jumlah)}
                    </div>
                    <p className="text-[11px] text-slate-400">{tx.tipe}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Holdings + Top Expense Categories */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Aset Investasi Teratas
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('portfolio')}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
              >
                Detail
              </button>
            </div>
            {metrics.portfolio.holdings.length === 0 ? (
              <div className="px-6 py-8 text-center text-sm text-slate-500">
                Belum ada kepemilikan aktif.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {metrics.portfolio.holdings.slice(0, 4).map((h) => (
                  <div
                    key={h.kode}
                    className="flex items-center justify-between gap-4 px-6 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        <span className="font-mono font-semibold">{h.kode}</span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span>{h.namaAset}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {formatNumberID(h.totalUnit)} unit · {h.jenis}
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <p className="text-sm font-medium text-slate-900">
                        {formatCompactIDR(h.marketValue)}
                      </p>
                      <p
                        className={`text-xs ${
                          h.unrealizedPL >= 0
                            ? 'text-emerald-700'
                            : 'text-red-600'
                        }`}
                      >
                        {h.unrealizedPL >= 0 ? 'Untung +' : 'Rugi '}
                        {h.returnPct.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Pos Pengeluaran Terbesar
            </h2>
            {expenseBreakdown.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                Belum ada pengeluaran tercatat.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {expenseBreakdown.map((item) => (
                  <div key={item.kategori}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {item.kategori}
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {formatCompactIDR(item.amount)} ({item.pct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-slate-700"
                        style={{ width: `${Math.max(3, item.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
