import React, { useMemo, useState } from 'react';
import {
  Check,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  buildPortfolioSummary,
  formatDateID,
  formatIDR,
  formatNumberID,
} from '../lib/finance';
import {
  AssetClass,
  InvestmentEntry,
  PortfolioHolding,
} from '../types/finance';

interface PortfolioViewProps {
  investments: InvestmentEntry[];
  isLoading: boolean;
  onAddInvestment: () => void;
  onEditInvestment: (inv: InvestmentEntry) => void;
  onDeleteInvestment: (inv: InvestmentEntry) => void;
  onUpdateAssetPrice: (holding: PortfolioHolding, newPrice: number) => void;
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  investments,
  isLoading,
  onAddInvestment,
  onEditInvestment,
  onDeleteInvestment,
  onUpdateAssetPrice,
}) => {
  const [classFilter, setClassFilter] = useState<'Semua' | AssetClass>('Semua');
  const [editingPriceKode, setEditingPriceKode] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState<string>('');

  const summary = useMemo(
    () => buildPortfolioSummary(investments),
    [investments]
  );

  const filteredHoldings = useMemo(() => {
    if (classFilter === 'Semua') return summary.holdings;
    return summary.holdings.filter((h) => h.jenis === classFilter);
  }, [summary.holdings, classFilter]);

  const sortedHistory = useMemo(
    () => [...investments].sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [investments]
  );

  const startPriceEdit = (holding: PortfolioHolding) => {
    setEditingPriceKode(holding.kode);
    setPriceDraft(String(holding.currentPrice));
  };

  const commitPriceEdit = (holding: PortfolioHolding) => {
    const val = Number(priceDraft);
    if (Number.isFinite(val) && val > 0 && val !== holding.currentPrice) {
      onUpdateAssetPrice(holding, Math.round(val));
    }
    setEditingPriceKode(null);
  };

  return (
    <div className="space-y-6">
      {/* Portfolio Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Total Modal Investasi
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatIDR(summary.totalCostBasis)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Modal bersih aset aktif
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Nilai Pasar Terkini
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatIDR(summary.totalMarketValue)}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {summary.holdings.length} instrumen aktif
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Untung / Rugi Mengambang
          </p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              summary.totalUnrealizedPL >= 0
                ? 'text-emerald-700'
                : 'text-red-600'
            }`}
          >
            {formatIDR(summary.totalUnrealizedPL, true)}
          </p>
          <p className="mt-2 text-xs text-slate-500">Unrealized P/L</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Imbal Hasil</p>
          <div className="mt-2 flex items-center gap-2">
            {summary.totalReturnPct >= 0 ? (
              <TrendingUp className="h-5 w-5 text-emerald-600" />
            ) : (
              <TrendingDown className="h-5 w-5 text-red-600" />
            )}
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                summary.totalReturnPct >= 0
                  ? 'text-emerald-700'
                  : 'text-red-600'
              }`}
            >
              {summary.totalReturnPct >= 0 ? '+' : ''}
              {summary.totalReturnPct.toFixed(2)}%
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">Return portofolio</p>
        </div>
      </div>

      {/* Holdings Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/60 p-1">
          {(
            [
              'Semua',
              'Emas',
              'Saham',
              'Surat Berharga',
              'Tabungan Cash',
              'Reksadana',
              'Kripto',
            ] as const
          ).map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => setClassFilter(cls)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                classFilter === cls
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cls}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onAddInvestment}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Catat Investasi
        </button>
      </div>

      {/* Active Holdings Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Kepemilikan Portofolio Aktif
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Klik ikon pembaruan di kolom Harga Terkini untuk memperbarui valuasi
            pasar ke Google Sheets
          </p>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-10 animate-pulse rounded bg-slate-100"
              />
            ))}
          </div>
        ) : filteredHoldings.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-display text-base font-medium text-slate-900">
              Belum ada kepemilikan aset{' '}
              {classFilter !== 'Semua' ? `di kategori ${classFilter}` : ''}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Catat pembelian saham, reksa dana, obligasi, emas, atau kripto
              untuk memantau alokasi dan return portofolio Anda.
            </p>
            <button
              type="button"
              onClick={onAddInvestment}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Catat Investasi Pertama
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Aset</th>
                  <th className="px-5 py-3 text-right">Unit</th>
                  <th className="px-5 py-3 text-right">Harga Rata-Rata</th>
                  <th className="px-5 py-3 text-right">Harga Terkini</th>
                  <th className="px-5 py-3 text-right">Nilai Pasar</th>
                  <th className="px-5 py-3 text-right">Untung / Rugi</th>
                  <th className="px-5 py-3 text-right">Porsi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHoldings.map((h) => {
                  const isEditingPrice = editingPriceKode === h.kode;
                  return (
                    <tr
                      key={h.kode}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          <span className="font-mono font-semibold">
                            {h.kode}
                          </span>
                          <span
                            className="mx-1.5 text-slate-300"
                            aria-hidden="true"
                          >
                            ·
                          </span>
                          <span>{h.namaAset}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {h.jenis}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                        {formatNumberID(h.totalUnit)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {formatIDR(h.avgBuyPrice)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {isEditingPrice ? (
                          <div className="inline-flex items-center justify-end gap-1">
                            <input
                              type="number"
                              min="1"
                              value={priceDraft}
                              onChange={(e) => setPriceDraft(e.target.value)}
                              className="w-28 rounded border border-teal-600 px-2 py-1 text-right text-xs text-slate-900 focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => commitPriceEdit(h)}
                              className="rounded p-1 text-emerald-700 hover:bg-emerald-50"
                              title="Simpan harga pasar"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPriceKode(null)}
                              className="rounded p-1 text-slate-400 hover:bg-slate-100"
                              title="Batal"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <span className="text-slate-900">
                              {formatIDR(h.currentPrice)}
                            </span>
                            <button
                              type="button"
                              onClick={() => startPriceEdit(h)}
                              className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-teal-700"
                              title={`Perbarui harga pasar ${h.kode}`}
                              aria-label={`Perbarui harga pasar ${h.kode}`}
                            >
                              <RefreshCw className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatIDR(h.marketValue)}
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right font-mono tabular-nums whitespace-nowrap ${
                          h.unrealizedPL >= 0
                            ? 'text-emerald-700'
                            : 'text-red-600'
                        }`}
                      >
                        <div className="font-medium">
                          {formatIDR(h.unrealizedPL, true)}
                        </div>
                        <div className="text-xs">
                          {h.returnPct >= 0 ? 'Untung +' : 'Rugi '}
                          {h.returnPct.toFixed(1)}%
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {h.allocationPct.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Investment Transaction History */}
      {sortedHistory.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Riwayat Transaksi Investasi
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Tanggal</th>
                  <th className="px-5 py-3">Aksi</th>
                  <th className="px-5 py-3">Instrumen</th>
                  <th className="px-5 py-3 text-right">Unit</th>
                  <th className="px-5 py-3 text-right">Harga/Unit</th>
                  <th className="px-5 py-3 text-right">Total Nilai</th>
                  <th className="px-5 py-3 text-right">Aksi Baris</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedHistory.map((inv) => (
                  <tr
                    key={inv.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateID(inv.tanggal)}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-medium ${
                          inv.aksi === 'Beli'
                            ? 'text-teal-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {inv.aksi}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="font-mono font-semibold text-slate-900">
                        {inv.kode}
                      </span>
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-700">{inv.namaAset}</span>
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-500">{inv.jenis}</span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                      {formatNumberID(inv.unit)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {formatIDR(inv.hargaPerUnit)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {formatIDR(inv.totalModal)}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditInvestment(inv)}
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                          title="Ubah catatan investasi"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteInvestment(inv)}
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          title="Hapus baris dari Sheets"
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
        </div>
      )}
    </div>
  );
};
