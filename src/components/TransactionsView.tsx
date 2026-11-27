import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  exportTransactionsToCSV,
  formatDateID,
  formatIDR,
} from '../lib/finance';
import { TransactionEntry, TransactionType } from '../types/finance';

interface TransactionsViewProps {
  transactions: TransactionEntry[];
  isLoading: boolean;
  onAddTransaction: () => void;
  onEditTransaction: (tx: TransactionEntry) => void;
  onDeleteTransaction: (tx: TransactionEntry) => void;
}

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  isLoading,
  onAddTransaction,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const [typeFilter, setTypeFilter] = useState<'Semua' | TransactionType>(
    'Semua'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('Semua');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const availableCategories = useMemo(() => {
    const preset =
      typeFilter === 'Pemasukan'
        ? INCOME_CATEGORIES
        : typeFilter === 'Pengeluaran'
        ? EXPENSE_CATEGORIES
        : [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES];

    const fromData = transactions
      .filter((t) => typeFilter === 'Semua' || t.tipe === typeFilter)
      .map((t) => t.kategori)
      .filter(Boolean);

    return Array.from(new Set([...preset, ...fromData]));
  }, [transactions, typeFilter]);

  const handleTypeChange = (next: 'Semua' | TransactionType) => {
    setTypeFilter(next);
    setCategoryFilter('Semua');
  };

  const applyDatePreset = (preset: 'thisMonth' | 'lastMonth' | 'last30') => {
    const now = new Date();
    if (preset === 'thisMonth') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setStartDate(toIsoDate(start));
      setEndDate(toIsoDate(end));
    } else if (preset === 'lastMonth') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      setStartDate(toIsoDate(start));
      setEndDate(toIsoDate(end));
    } else {
      const start = new Date(now);
      start.setDate(now.getDate() - 29);
      setStartDate(toIsoDate(start));
      setEndDate(toIsoDate(now));
    }
  };

  const hasActiveFilter =
    typeFilter !== 'Semua' ||
    categoryFilter !== 'Semua' ||
    startDate !== '' ||
    endDate !== '' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setTypeFilter('Semua');
    setCategoryFilter('Semua');
    setStartDate('');
    setEndDate('');
    setSearchQuery('');
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...transactions]
      .filter((tx) => {
        if (typeFilter !== 'Semua' && tx.tipe !== typeFilter) return false;
        if (categoryFilter !== 'Semua' && tx.kategori !== categoryFilter)
          return false;
        if (startDate && tx.tanggal < startDate) return false;
        if (endDate && tx.tanggal > endDate) return false;
        if (q) {
          const hay = `${tx.deskripsi} ${tx.kategori} ${tx.akun} ${tx.catatan}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [transactions, typeFilter, categoryFilter, startDate, endDate, searchQuery]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.tipe === 'Pemasukan') income += tx.jumlah;
      else expense += tx.jumlah;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Filter & Action Toolbar */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['Semua', 'Pemasukan', 'Pengeluaran'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => handleTypeChange(tab)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    typeFilter === tab
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter kategori"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
            >
              <option value="Semua">Semua Kategori</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px] lg:w-60">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari deskripsi, kategori, atau akun..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => exportTransactionsToCSV(filtered)}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
              title="Unduh daftar transaksi yang tampil sebagai file CSV"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor CSV
            </button>
            <button
              type="button"
              onClick={onAddTransaction}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Transaksi
            </button>
          </div>
        </div>

        {/* Date Range Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              Rentang Tanggal:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Tanggal mulai"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-700 tabular-nums focus:border-teal-600 focus:outline-none"
              />
              <span className="text-xs text-slate-400">s/d</span>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="Tanggal akhir"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-700 tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyDatePreset('thisMonth')}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                Bulan Ini
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('last30')}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                30 Hari Terakhir
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('lastMonth')}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                Bulan Lalu
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-500 tabular-nums">
              Menampilkan {filtered.length} dari {transactions.length} transaksi
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Filter
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <span className="text-xs text-slate-500">Total Pemasukan</span>
          <p className="mt-1 font-mono text-lg font-semibold text-emerald-700 tabular-nums">
            {formatIDR(totals.income)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <span className="text-xs text-slate-500">Total Pengeluaran</span>
          <p className="mt-1 font-mono text-lg font-semibold text-red-600 tabular-nums">
            {formatIDR(totals.expense)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <span className="text-xs text-slate-500">Selisih Arus Kas</span>
          <p
            className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
              totals.net >= 0 ? 'text-slate-900' : 'text-red-600'
            }`}
          >
            {formatIDR(totals.net, true)}
          </p>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {isLoading ? (
          <div className="divide-y divide-slate-100 p-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between py-3.5 animate-pulse"
              >
                <div className="h-4 w-48 rounded bg-slate-200" />
                <div className="h-4 w-28 rounded bg-slate-200" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="font-display text-base font-medium text-slate-900">
              {transactions.length === 0
                ? 'Belum ada transaksi di spreadsheet'
                : 'Tidak ada transaksi yang cocok dengan filter'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {transactions.length === 0
                ? 'Catat pemasukan atau pengeluaran pertama Anda agar otomatis tersimpan di tab Transaksi.'
                : 'Ubah rentang tanggal, kategori, atau kata kunci pencarian untuk melihat data lainnya.'}
            </p>
            {transactions.length === 0 ? (
              <button
                type="button"
                onClick={onAddTransaction}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Catat Transaksi Pertama
              </button>
            ) : (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Semua Filter
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Tanggal</th>
                  <th className="px-5 py-3">Tipe</th>
                  <th className="px-5 py-3">Deskripsi &amp; Detail</th>
                  <th className="px-5 py-3">Akun</th>
                  <th className="px-5 py-3 text-right">Jumlah</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((tx) => (
                  <tr
                    key={tx.id}
                    className="transition-colors hover:bg-slate-50/80"
                  >
                    <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateID(tx.tanggal)}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          tx.tipe === 'Pemasukan'
                            ? 'text-emerald-700'
                            : 'text-red-600'
                        }`}
                      >
                        {tx.tipe === 'Pemasukan' ? (
                          <ArrowDownLeft className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        )}
                        {tx.tipe}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">
                        {tx.deskripsi || tx.kategori}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span>{tx.kategori}</span>
                        {tx.catatan && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>{tx.catatan}</span>
                          </>
                        )}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {tx.akun}
                    </td>
                    <td
                      className={`px-5 py-3 text-right font-mono text-sm font-medium tabular-nums whitespace-nowrap ${
                        tx.tipe === 'Pemasukan'
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {tx.tipe === 'Pemasukan' ? '+' : '-'}
                      {formatIDR(tx.jumlah)}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                          title="Ubah transaksi"
                          aria-label={`Ubah ${tx.deskripsi}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx)}
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          title="Hapus transaksi dari Sheets"
                          aria-label={`Hapus ${tx.deskripsi}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
