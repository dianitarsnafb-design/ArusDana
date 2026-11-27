import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, FileText, RefreshCw } from 'lucide-react';
import { formatIDR } from '../lib/finance';
import { getIdToken } from '../lib/googleAuth';
import { TransactionEntry } from '../types/finance';

interface ExpenseAiAnalysisCardProps {
  transactions: TransactionEntry[];
}

interface AiAnalysisResult {
  headline: string;
  burdenCategory: string;
  analysis: string;
  actionableTips: string[];
}

export const ExpenseAiAnalysisCard: React.FC<ExpenseAiAnalysisCardProps> = ({
  transactions,
}) => {
  const [result, setResult] = useState<AiAnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastSignatureRef = useRef<string>('');

  const monthlySummary = useMemo(() => {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, '0')}`;
    const monthLabel = new Intl.DateTimeFormat('id-ID', {
      month: 'long',
      year: 'numeric',
    }).format(now);

    let totalIncome = 0;
    let totalExpense = 0;
    const catMap = new Map<string, { amount: number; count: number }>();
    const monthExpenses: TransactionEntry[] = [];

    for (const tx of transactions) {
      if (!tx.tanggal.startsWith(currentMonth)) continue;
      if (tx.tipe === 'Pemasukan') {
        totalIncome += tx.jumlah;
      } else {
        totalExpense += tx.jumlah;
        monthExpenses.push(tx);
        const cur = catMap.get(tx.kategori) || { amount: 0, count: 0 };
        cur.amount += tx.jumlah;
        cur.count += 1;
        catMap.set(tx.kategori, cur);
      }
    }

    const categories = Array.from(catMap.entries())
      .map(([kategori, val]) => ({
        kategori,
        amount: val.amount,
        count: val.count,
        pct: totalExpense > 0 ? (val.amount / totalExpense) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const topExpenses = [...monthExpenses]
      .sort((a, b) => b.jumlah - a.jumlah)
      .slice(0, 6)
      .map((tx) => ({
        deskripsi: tx.deskripsi || tx.kategori,
        kategori: tx.kategori,
        jumlah: tx.jumlah,
        tanggal: tx.tanggal,
      }));

    const signature = `${currentMonth}|${totalIncome}|${totalExpense}|${categories
      .map((c) => `${c.kategori}:${c.amount}`)
      .join(',')}`;

    return {
      monthLabel,
      totalIncome,
      totalExpense,
      categories,
      topExpenses,
      signature,
    };
  }, [transactions]);

  const runAnalysis = useCallback(async () => {
    if (monthlySummary.totalExpense <= 0 || monthlySummary.categories.length === 0) {
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const idToken = await getIdToken();
      if (!idToken) {
        throw new Error(
          'Sesi akun Google diperlukan untuk menjalankan analisis pengeluaran.'
        );
      }

      const res = await fetch('/api/analyze-expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          monthLabel: monthlySummary.monthLabel,
          totalIncome: monthlySummary.totalIncome,
          totalExpense: monthlySummary.totalExpense,
          categories: monthlySummary.categories,
          topExpenses: monthlySummary.topExpenses,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error || 'Gagal membuat analisis pengeluaran otomatis.'
        );
      }

      setResult(data as AiAnalysisResult);
      lastSignatureRef.current = monthlySummary.signature;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat menganalisis pengeluaran.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [monthlySummary]);

  useEffect(() => {
    if (monthlySummary.totalExpense <= 0) {
      setResult(null);
      setError(null);
      lastSignatureRef.current = '';
      return;
    }

    if (lastSignatureRef.current !== monthlySummary.signature) {
      void runAnalysis();
    }
  }, [monthlySummary.signature, monthlySummary.totalExpense, runAnalysis]);

  const topCategory = monthlySummary.categories[0];

  return (
    <section
      aria-label="Analisis Pengeluaran Bulan Ini"
      className="rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-teal-700">
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Analisis Pengeluaran Bulan Ini
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              <span>{monthlySummary.monthLabel}</span>
              {topCategory && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums">
                    Kategori Terbesar: {topCategory.kategori} (
                    {formatIDR(topCategory.amount)} · {topCategory.pct.toFixed(1)}
                    %)
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {monthlySummary.totalExpense > 0 && (
          <button
            type="button"
            onClick={() => void runAnalysis()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
            />
            {isLoading ? 'Menganalisis...' : 'Perbarui Analisis'}
          </button>
        )}
      </div>

      {monthlySummary.totalExpense <= 0 ? (
        <p className="mt-4 text-sm text-slate-500">
          Belum ada pengeluaran yang tercatat pada bulan {monthlySummary.monthLabel}.
          Setelah Anda mencatat pengeluaran bulan ini, ringkasan otomatis
          mengenai pos biaya terbesar akan muncul di sini.
        </p>
      ) : isLoading && !result ? (
        <div className="mt-5 space-y-3 animate-pulse">
          <div className="h-4 w-2/3 rounded bg-slate-200" />
          <div className="h-3.5 w-full rounded bg-slate-100" />
          <div className="h-3.5 w-5/6 rounded bg-slate-100" />
          <div className="mt-4 grid grid-cols-1 gap-3 pt-2 md:grid-cols-3">
            <div className="h-14 rounded-lg bg-slate-100" />
            <div className="h-14 rounded-lg bg-slate-100" />
            <div className="h-14 rounded-lg bg-slate-100" />
          </div>
        </div>
      ) : error ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void runAnalysis()}
            className="font-medium underline hover:text-red-900 whitespace-nowrap shrink-0"
          >
            Coba Lagi
          </button>
        </div>
      ) : result ? (
        <div className="mt-5 space-y-5">
          <div>
            <p className="text-xs font-medium text-teal-700">
              Pos Paling Membebani · {result.burdenCategory}
            </p>
            <h3 className="mt-1 font-display text-base font-semibold text-slate-900 [text-wrap:balance]">
              {result.headline}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 max-w-4xl">
              {result.analysis}
            </p>
          </div>

          {result.actionableTips.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold text-slate-800">
                Langkah Pengendalian yang Disarankan
              </p>
              <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
                {result.actionableTips.map((tip, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-700"
                  >
                    <span className="font-mono font-semibold text-teal-700">
                      0{idx + 1}.
                    </span>{' '}
                    {tip}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
};
