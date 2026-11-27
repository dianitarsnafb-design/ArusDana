import React, { useState } from 'react';
import {
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Plus,
  RefreshCw,
  Unlink,
} from 'lucide-react';
import {
  INVESTASI_HEADERS,
  TRANSAKSI_HEADERS,
  extractSpreadsheetId,
  getSpreadsheetUrl,
} from '../lib/sheetsApi';
import { SpreadsheetConnection } from '../types/finance';

interface SheetsSyncViewProps {
  connection: SpreadsheetConnection | null;
  isSyncing: boolean;
  onCreateNewSpreadsheet: (title: string) => Promise<void>;
  onConnectExistingSpreadsheet: (
    spreadsheetId: string,
    transaksiTab?: string,
    investasiTab?: string
  ) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onDisconnect: () => void;
}

export const SheetsSyncView: React.FC<SheetsSyncViewProps> = ({
  connection,
  isSyncing,
  onCreateNewSpreadsheet,
  onConnectExistingSpreadsheet,
  onSyncNow,
  onDisconnect,
}) => {
  const [newTitle, setNewTitle] = useState('ArusDana — Keuangan & Portofolio');
  const [existingUrl, setExistingUrl] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [showSwitchForm, setShowSwitchForm] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!newTitle.trim()) {
      setLocalError('Nama spreadsheet tidak boleh kosong.');
      return;
    }
    try {
      await onCreateNewSpreadsheet(newTitle.trim());
      setShowSwitchForm(false);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Gagal membuat spreadsheet baru.'
      );
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const id = extractSpreadsheetId(existingUrl);
    if (!id) {
      setLocalError(
        'Masukkan tautan Google Sheets atau ID Spreadsheet yang valid.'
      );
      return;
    }
    try {
      await onConnectExistingSpreadsheet(id);
      setExistingUrl('');
      setShowSwitchForm(false);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Tidak dapat mengakses spreadsheet tersebut. Pastikan akun Google Anda memiliki izin edit.'
      );
    }
  };

  return (
    <div className="space-y-6">
      {connection && !showSwitchForm ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  {connection.title}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  <span>Tab: {connection.transaksiTab}</span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>{connection.investasiTab}</span>
                  {connection.lastSyncedAt && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums">
                        Terakhir sinkron{' '}
                        {new Date(connection.lastSyncedAt).toLocaleTimeString(
                          'id-ID',
                          { hour: '2-digit', minute: '2-digit' }
                        )}
                      </span>
                    </>
                  )}
                </p>
                <p className="mt-1.5 font-mono text-[11px] text-slate-400">
                  ID: {connection.spreadsheetId}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onSyncNow}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
              </button>

              <a
                href={getSpreadsheetUrl(connection.spreadsheetId)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                Buka di Google Sheets
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setShowSwitchForm(true)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Ganti atau Hubungkan Spreadsheet Lain
            </button>
            <button
              type="button"
              onClick={onDisconnect}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700"
            >
              <Unlink className="h-3.5 w-3.5" />
              Putuskan Tautan Spreadsheet
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {showSwitchForm && (
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Pilih atau Buat Spreadsheet Baru
              </h2>
              <button
                type="button"
                onClick={() => setShowSwitchForm(false)}
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Kembali ke Spreadsheet Aktif
              </button>
            </div>
          )}

          {localError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {localError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Option A: Auto-create new spreadsheet */}
            <form
              onSubmit={handleCreate}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6"
            >
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700">
                  <Plus className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
                  Buat Spreadsheet Baru Otomatis
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  ArusDana akan membuatkan file Google Sheets baru di akun
                  Google Anda lengkap dengan tab Transaksi dan tab Investasi
                  yang sudah terstruktur rapi.
                </p>

                <div className="mt-5">
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Judul Spreadsheet
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSyncing}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
              >
                <FileSpreadsheet className="h-4 w-4" />
                {isSyncing ? 'Membuat Spreadsheet...' : 'Buat & Hubungkan'}
              </button>
            </form>

            {/* Option B: Link existing spreadsheet */}
            <form
              onSubmit={handleConnect}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6"
            >
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                  <Link2 className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
                  Hubungkan Spreadsheet yang Sudah Ada
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  Tempel URL Google Sheets yang sudah Anda miliki. Jika tab
                  Transaksi atau Investasi belum tersedia, kami akan meminta
                  konfirmasi Anda untuk menambahkannya.
                </p>

                <div className="mt-5">
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    URL atau ID Google Sheets
                  </label>
                  <input
                    type="text"
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    value={existingUrl}
                    onChange={(e) => setExistingUrl(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSyncing}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                <Link2 className="h-4 w-4" />
                {isSyncing ? 'Memeriksa Spreadsheet...' : 'Hubungkan Spreadsheet'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Column Schema Reference */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="font-display text-base font-semibold text-slate-900">
          Struktur Kolom Google Sheets
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Setiap pencatatan di aplikasi langsung ditulis dan disinkronkan ke
          kolom berikut:
        </p>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold text-slate-800">
              Tab: Transaksi (Kolom A–H)
            </p>
            <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {TRANSAKSI_HEADERS.map((h, i) => (
                <div
                  key={h}
                  className="flex items-center justify-between px-3 py-1.5 text-xs"
                >
                  <span className="font-mono text-slate-400">
                    Kolom {String.fromCharCode(65 + i)}
                  </span>
                  <span className="font-medium text-slate-700">{h}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-800">
              Tab: Investasi (Kolom A–J)
            </p>
            <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {INVESTASI_HEADERS.map((h, i) => (
                <div
                  key={h}
                  className="flex items-center justify-between px-3 py-1.5 text-xs"
                >
                  <span className="font-mono text-slate-400">
                    Kolom {String.fromCharCode(65 + i)}
                  </span>
                  <span className="font-medium text-slate-700">{h}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
