import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  ASSET_CLASSES,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  WALLET_ACCOUNTS,
  formatIDR,
  generateEntryId,
} from '../lib/finance';
import {
  AssetClass,
  InvestmentAction,
  InvestmentEntry,
  PortfolioHolding,
  TransactionEntry,
  TransactionType,
} from '../types/finance';

export type EntryMode = 'transaction' | 'investment';

interface EntryDrawerModalProps {
  isOpen: boolean;
  initialMode: EntryMode;
  editingTransaction?: TransactionEntry | null;
  editingInvestment?: InvestmentEntry | null;
  existingHoldings: PortfolioHolding[];
  onClose: () => void;
  onSaveTransaction: (tx: TransactionEntry, isEdit: boolean) => Promise<void>;
  onSaveInvestment: (inv: InvestmentEntry, isEdit: boolean) => Promise<void>;
}

export const EntryDrawerModal: React.FC<EntryDrawerModalProps> = ({
  isOpen,
  initialMode,
  editingTransaction,
  editingInvestment,
  existingHoldings,
  onClose,
  onSaveTransaction,
  onSaveInvestment,
}) => {
  const [mode, setMode] = useState<EntryMode>(initialMode);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Transaction state
  const [txTanggal, setTxTanggal] = useState('');
  const [txTipe, setTxTipe] = useState<TransactionType>('Pengeluaran');
  const [txKategori, setTxKategori] = useState(EXPENSE_CATEGORIES[0]);
  const [txDeskripsi, setTxDeskripsi] = useState('');
  const [txAkun, setTxAkun] = useState(WALLET_ACCOUNTS[0]);
  const [txJumlah, setTxJumlah] = useState('');
  const [txCatatan, setTxCatatan] = useState('');

  // Investment state
  const [invTanggal, setInvTanggal] = useState('');
  const [invAksi, setInvAksi] = useState<InvestmentAction>('Beli');
  const [invKode, setInvKode] = useState('');
  const [invNamaAset, setInvNamaAset] = useState('');
  const [invJenis, setInvJenis] = useState<AssetClass>('Saham');
  const [invUnit, setInvUnit] = useState('');
  const [invHargaPerUnit, setInvHargaPerUnit] = useState('');
  const [invHargaTerkini, setInvHargaTerkini] = useState('');

  const isEditing = Boolean(editingTransaction || editingInvestment);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    const today = new Date().toISOString().slice(0, 10);

    if (editingTransaction) {
      setMode('transaction');
      setTxTanggal(editingTransaction.tanggal);
      setTxTipe(editingTransaction.tipe);
      setTxKategori(editingTransaction.kategori);
      setTxDeskripsi(editingTransaction.deskripsi);
      setTxAkun(editingTransaction.akun);
      setTxJumlah(String(editingTransaction.jumlah));
      setTxCatatan(editingTransaction.catatan);
    } else if (editingInvestment) {
      setMode('investment');
      setInvTanggal(editingInvestment.tanggal);
      setInvAksi(editingInvestment.aksi);
      setInvKode(editingInvestment.kode);
      setInvNamaAset(editingInvestment.namaAset);
      setInvJenis(editingInvestment.jenis);
      setInvUnit(String(editingInvestment.unit));
      setInvHargaPerUnit(String(editingInvestment.hargaPerUnit));
      setInvHargaTerkini(String(editingInvestment.hargaTerkini));
    } else {
      setMode(initialMode);
      setTxTanggal(today);
      setTxTipe('Pengeluaran');
      setTxKategori(EXPENSE_CATEGORIES[0]);
      setTxDeskripsi('');
      setTxAkun(WALLET_ACCOUNTS[0]);
      setTxJumlah('');
      setTxCatatan('');

      setInvTanggal(today);
      setInvAksi('Beli');
      setInvKode('');
      setInvNamaAset('');
      setInvJenis('Saham');
      setInvUnit('');
      setInvHargaPerUnit('');
      setInvHargaTerkini('');
    }
  }, [isOpen, initialMode, editingTransaction, editingInvestment]);

  if (!isOpen) return null;

  const categories =
    txTipe === 'Pemasukan' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTipeChange = (next: TransactionType) => {
    setTxTipe(next);
    const nextCats =
      next === 'Pemasukan' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!nextCats.includes(txKategori)) {
      setTxKategori(nextCats[0]);
    }
  };

  const handlePickExistingAsset = (kode: string) => {
    setInvKode(kode);
    const match = existingHoldings.find(
      (h) => h.kode.toUpperCase() === kode.toUpperCase()
    );
    if (match) {
      setInvNamaAset(match.namaAset);
      setInvJenis(match.jenis);
      setInvHargaTerkini(String(match.currentPrice));
      if (!invHargaPerUnit) {
        setInvHargaPerUnit(String(match.currentPrice));
      }
    }
  };

  const parsedUnit = Number(invUnit) || 0;
  const parsedPrice = Number(invHargaPerUnit) || 0;
  const computedTotalModal = parsedUnit * parsedPrice;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (mode === 'transaction') {
      const amount = Number(txJumlah);
      if (!txDeskripsi.trim()) {
        setFormError('Deskripsi transaksi wajib diisi.');
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        setFormError('Jumlah nominal harus lebih besar dari Rp 0.');
        return;
      }

      const entry: TransactionEntry = {
        id: editingTransaction?.id || generateEntryId('TX'),
        rowIndex: editingTransaction?.rowIndex,
        tanggal: txTanggal,
        tipe: txTipe,
        kategori: txKategori,
        deskripsi: txDeskripsi.trim(),
        akun: txAkun.trim() || 'Utama',
        jumlah: Math.round(amount),
        catatan: txCatatan.trim(),
      };

      setIsSaving(true);
      try {
        await onSaveTransaction(entry, Boolean(editingTransaction));
        onClose();
      } catch (err) {
        setFormError(
          err instanceof Error ? err.message : 'Gagal menyimpan transaksi.'
        );
      } finally {
        setIsSaving(false);
      }
      return;
    }

    // Investment validation
    if (!invKode.trim() || !invNamaAset.trim()) {
      setFormError('Kode dan nama aset investasi wajib diisi.');
      return;
    }
    if (!Number.isFinite(parsedUnit) || parsedUnit <= 0) {
      setFormError('Jumlah unit/lembar/gram harus lebih dari 0.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('Harga per unit harus lebih dari Rp 0.');
      return;
    }

    const latestPrice = Number(invHargaTerkini) || parsedPrice;
    const invEntry: InvestmentEntry = {
      id: editingInvestment?.id || generateEntryId('INV'),
      rowIndex: editingInvestment?.rowIndex,
      tanggal: invTanggal,
      kode: invKode.trim().toUpperCase(),
      namaAset: invNamaAset.trim(),
      jenis: invJenis,
      aksi: invAksi,
      unit: parsedUnit,
      hargaPerUnit: Math.round(parsedPrice),
      totalModal: Math.round(computedTotalModal),
      hargaTerkini: Math.round(latestPrice),
    };

    setIsSaving(true);
    try {
      await onSaveInvestment(invEntry, Boolean(editingInvestment));
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan investasi.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2
            id="entry-modal-title"
            className="font-display text-lg font-semibold text-slate-900"
          >
            {isEditing
              ? mode === 'transaction'
                ? 'Ubah Catatan Transaksi'
                : 'Ubah Catatan Investasi'
              : 'Catat ke Google Sheets'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup form"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          {!isEditing && (
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode('transaction')}
                className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'transaction'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pemasukan / Pengeluaran
              </button>
              <button
                type="button"
                onClick={() => setMode('investment')}
                className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'investment'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Portofolio Investasi
              </button>
            </div>
          )}

          {formError && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {formError}
            </div>
          )}

          {mode === 'transaction' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleTipeChange('Pengeluaran')}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                    txTipe === 'Pengeluaran'
                      ? 'border-red-300 bg-red-50 text-red-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Pengeluaran
                </button>
                <button
                  type="button"
                  onClick={() => handleTipeChange('Pemasukan')}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                    txTipe === 'Pemasukan'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Pemasukan
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    value={txTanggal}
                    onChange={(e) => setTxTanggal(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Jumlah (IDR)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="50000"
                    value={txJumlah}
                    onChange={(e) => setTxJumlah(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Kategori
                  </label>
                  <select
                    value={txKategori}
                    onChange={(e) => setTxKategori(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  >
                    {(categories.includes(txKategori)
                      ? categories
                      : [txKategori, ...categories]
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Akun / Dompet
                  </label>
                  <select
                    value={txAkun}
                    onChange={(e) => setTxAkun(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  >
                    {WALLET_ACCOUNTS.map((acc) => (
                      <option key={acc} value={acc}>
                        {acc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Deskripsi
                </label>
                <input
                  type="text"
                  placeholder={
                    txTipe === 'Pemasukan'
                      ? 'Contoh: Gaji Bulanan November'
                      : 'Contoh: Makan Siang & Kopi'
                  }
                  value={txDeskripsi}
                  onChange={(e) => setTxDeskripsi(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Detail tambahan..."
                  value={txCatatan}
                  onChange={(e) => setTxCatatan(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setInvAksi('Beli')}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                    invAksi === 'Beli'
                      ? 'border-teal-300 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Beli / Tambah Aset
                </button>
                <button
                  type="button"
                  onClick={() => setInvAksi('Jual')}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                    invAksi === 'Jual'
                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Jual / Cairkan
                </button>
              </div>

              {existingHoldings.length > 0 && !isEditing && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Pilih Aset yang Sudah Ada (Opsional)
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) handlePickExistingAsset(e.target.value);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-teal-600 focus:outline-none"
                  >
                    <option value="">— Atau isi aset baru di bawah —</option>
                    {existingHoldings.map((h) => (
                      <option key={h.kode} value={h.kode}>
                        {h.kode} · {h.namaAset} ({h.jenis})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Kode / Ticker
                  </label>
                  <input
                    type="text"
                    placeholder="BBCA / RDPU / BTC"
                    value={invKode}
                    onChange={(e) => setInvKode(e.target.value.toUpperCase())}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Jenis Instrumen
                  </label>
                  <select
                    value={invJenis}
                    onChange={(e) => setInvJenis(e.target.value as AssetClass)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  >
                    {ASSET_CLASSES.map((ac) => (
                      <option key={ac} value={ac}>
                        {ac}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Nama Aset
                  </label>
                  <input
                    type="text"
                    placeholder="Bank Central Asia Tbk"
                    value={invNamaAset}
                    onChange={(e) => setInvNamaAset(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    value={invTanggal}
                    onChange={(e) => setInvTanggal(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Jumlah Unit
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.0001"
                    placeholder="100"
                    value={invUnit}
                    onChange={(e) => setInvUnit(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Harga/Unit (IDR)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    placeholder="9500"
                    value={invHargaPerUnit}
                    onChange={(e) => setInvHargaPerUnit(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Harga Pasar Kini
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    placeholder={invHargaPerUnit || '9800'}
                    value={invHargaTerkini}
                    onChange={(e) => setInvHargaTerkini(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
                <span className="text-slate-600">Total Nilai Transaksi</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatIDR(computedTotalModal)}
                </span>
              </div>
            </div>
          )}

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {isSaving
                ? 'Menyimpan...'
                : isEditing
                ? 'Simpan Perubahan'
                : 'Simpan ke Google Sheets'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
