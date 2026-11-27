import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeftRight,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  PieChart,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { EntryDrawerModal, EntryMode } from './components/EntryDrawerModal';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OverviewView } from './components/OverviewView';
import { PortfolioView } from './components/PortfolioView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SheetsSyncView } from './components/SheetsSyncView';
import { TransactionsView } from './components/TransactionsView';
import {
  buildPortfolioSummary,
  formatIDR,
  loadSpreadsheetConnection,
  saveSpreadsheetConnection,
} from './lib/finance';
import {
  clearCachedToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/googleAuth';
import {
  SheetsApiError,
  appendInvestment,
  appendTransaction,
  createFinanceSpreadsheet,
  deleteSheetRow,
  ensureFinanceTabs,
  fetchLedgerData,
  getSpreadsheetMetadata,
  getSpreadsheetUrl,
  updateAssetMarketPrices,
  updateInvestmentRow,
  updateTransactionRow,
} from './lib/sheetsApi';
import {
  InvestmentEntry,
  PendingConfirmation,
  PortfolioHolding,
  SpreadsheetConnection,
  TransactionEntry,
} from './types/finance';

type NavTab = 'overview' | 'transactions' | 'portfolio' | 'sheets';

const TAB_LABELS: Record<NavTab, string> = {
  overview: 'Ringkasan',
  transactions: 'Transaksi',
  portfolio: 'Portofolio',
  sheets: 'Google Sheets',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auth state (access token is kept strictly in memory via googleAuth.ts)
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Spreadsheet & ledger data
  const [connection, setConnection] = useState<SpreadsheetConnection | null>(
    () => loadSpreadsheetConnection()
  );
  const [transactions, setTransactions] = useState<TransactionEntry[]>([]);
  const [investments, setInvestments] = useState<InvestmentEntry[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Modals & notifications
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entryModalMode, setEntryModalMode] =
    useState<EntryMode>('transaction');
  const [editingTx, setEditingTx] = useState<TransactionEntry | null>(null);
  const [editingInv, setEditingInv] = useState<InvestmentEntry | null>(null);
  const [pendingConfirm, setPendingConfirm] =
    useState<PendingConfirmation | null>(null);

  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const showNotice = useCallback(
    (type: 'success' | 'error', message: string) => {
      setBanner({ type, message });
    },
    []
  );

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [banner]);

  const handleApiError = useCallback(
    (err: unknown, fallbackMsg: string) => {
      if (err instanceof SheetsApiError && err.status === 401) {
        clearCachedToken();
        setNeedsAuth(true);
        showNotice(
          'error',
          'Sesi Google Sheets berakhir. Silakan masuk kembali dengan Google.'
        );
        return;
      }
      const msg = err instanceof Error ? err.message : fallbackMsg;
      showNotice('error', msg);
    },
    [showNotice]
  );

  const syncFromSpreadsheet = useCallback(
    async (token: string, conn: SpreadsheetConnection) => {
      setIsSyncing(true);
      try {
        const meta = await getSpreadsheetMetadata(token, conn.spreadsheetId);
        const data = await fetchLedgerData(
          token,
          conn.spreadsheetId,
          conn.transaksiTab,
          conn.investasiTab
        );

        const updatedConn: SpreadsheetConnection = {
          ...conn,
          title: meta.title,
          sheets: meta.sheets,
          lastSyncedAt: new Date().toISOString(),
        };

        setConnection(updatedConn);
        saveSpreadsheetConnection(updatedConn);
        setTransactions(data.transactions);
        setInvestments(data.investments);
      } catch (err) {
        handleApiError(err, 'Gagal membaca data dari Google Sheets.');
      } finally {
        setIsSyncing(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser, token) => {
        setUser(authedUser);
        setNeedsAuth(false);
        const saved = loadSpreadsheetConnection();
        if (saved) {
          setConnection(saved);
          void syncFromSpreadsheet(token, saved);
        }
      },
      (maybeUser) => {
        setUser(maybeUser);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, [syncFromSpreadsheet]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const res = await googleSignIn();
      if (res) {
        setUser(res.user);
        setNeedsAuth(false);
        const saved = loadSpreadsheetConnection();
        if (saved) {
          await syncFromSpreadsheet(res.accessToken, saved);
        } else {
          setActiveTab('sheets');
        }
      }
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan akun Google.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
    setTransactions([]);
    setInvestments([]);
  };

  const requireToken = async (): Promise<string | null> => {
    const token = await getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      showNotice(
        'error',
        'Sesi Google Sheets belum aktif. Silakan masuk dengan Google.'
      );
      return null;
    }
    return token;
  };

  const handleCreateNewSpreadsheet = async (title: string) => {
    const token = await requireToken();
    if (!token) return;

    setIsSyncing(true);
    try {
      const created = await createFinanceSpreadsheet(token, title);
      const nextConn: SpreadsheetConnection = {
        spreadsheetId: created.spreadsheetId,
        title: created.title,
        transaksiTab: 'Transaksi',
        investasiTab: 'Investasi',
        sheets: created.sheets,
        lastSyncedAt: new Date().toISOString(),
      };
      setConnection(nextConn);
      saveSpreadsheetConnection(nextConn);
      setTransactions([]);
      setInvestments([]);
      showNotice(
        'success',
        `Spreadsheet "${created.title}" berhasil dibuat dan terhubung.`
      );
      setActiveTab('overview');
    } catch (err) {
      handleApiError(err, 'Gagal membuat spreadsheet baru.');
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConnectExistingSpreadsheet = async (spreadsheetId: string) => {
    const token = await requireToken();
    if (!token) return;

    setIsSyncing(true);
    try {
      const meta = await getSpreadsheetMetadata(token, spreadsheetId);
      const txTab =
        meta.sheets.find((s) => s.title.toLowerCase() === 'transaksi')?.title ||
        'Transaksi';
      const invTab =
        meta.sheets.find((s) => s.title.toLowerCase() === 'investasi')?.title ||
        'Investasi';

      const missingTabs: string[] = [];
      if (!meta.sheets.some((s) => s.title === txTab)) missingTabs.push(txTab);
      if (!meta.sheets.some((s) => s.title === invTab)) missingTabs.push(invTab);

      if (missingTabs.length > 0) {
        setIsSyncing(false);
        setPendingConfirm({
          title: 'Siapkan Tab Keuangan di Spreadsheet?',
          description: `Spreadsheet "${meta.title}" belum memiliki tab standar ArusDana. Dengan persetujuan Anda, aplikasi akan menambahkan tab dan baris judul kolom yang diperlukan tanpa menghapus tab lain yang sudah ada.`,
          affectedDetails: missingTabs.map(
            (t) => `Buat tab baru "${t}" beserta baris header kolom`
          ),
          confirmLabel: 'Ya, Siapkan Tab',
          variant: 'primary',
          onConfirm: async () => {
            const activeToken = await requireToken();
            if (!activeToken) return;
            setIsSyncing(true);
            try {
              const updatedSheets = await ensureFinanceTabs(
                activeToken,
                spreadsheetId,
                meta.sheets,
                txTab,
                invTab
              );
              const nextConn: SpreadsheetConnection = {
                spreadsheetId,
                title: meta.title,
                transaksiTab: txTab,
                investasiTab: invTab,
                sheets: updatedSheets,
                lastSyncedAt: new Date().toISOString(),
              };
              setConnection(nextConn);
              saveSpreadsheetConnection(nextConn);
              await syncFromSpreadsheet(activeToken, nextConn);
              showNotice(
                'success',
                `Spreadsheet "${meta.title}" berhasil dihubungkan.`
              );
              setActiveTab('overview');
            } catch (e) {
              handleApiError(e, 'Gagal menyiapkan tab di spreadsheet.');
            } finally {
              setIsSyncing(false);
            }
          },
        });
        return;
      }

      const nextConn: SpreadsheetConnection = {
        spreadsheetId,
        title: meta.title,
        transaksiTab: txTab,
        investasiTab: invTab,
        sheets: meta.sheets,
        lastSyncedAt: new Date().toISOString(),
      };
      setConnection(nextConn);
      saveSpreadsheetConnection(nextConn);
      await syncFromSpreadsheet(token, nextConn);
      showNotice('success', `Spreadsheet "${meta.title}" berhasil dihubungkan.`);
      setActiveTab('overview');
    } catch (err) {
      handleApiError(err, 'Gagal membaca spreadsheet.');
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDisconnectSpreadsheet = () => {
    setConnection(null);
    saveSpreadsheetConnection(null);
    setTransactions([]);
    setInvestments([]);
    showNotice('success', 'Tautan spreadsheet dilepas dari aplikasi.');
  };

  // Portfolio summary for prefill and analytics
  const portfolioSummary = useMemo(
    () => buildPortfolioSummary(investments),
    [investments]
  );

  // Save or edit transaction
  const handleSaveTransaction = async (
    tx: TransactionEntry,
    isEdit: boolean
  ) => {
    if (!connection) {
      showNotice('error', 'Hubungkan spreadsheet terlebih dahulu.');
      return;
    }
    const token = await requireToken();
    if (!token) return;

    if (isEdit && tx.rowIndex) {
      setPendingConfirm({
        title: 'Perbarui Data Transaksi di Google Sheets?',
        description: `Perubahan ini akan menimpa baris ke-${tx.rowIndex} pada tab "${connection.transaksiTab}" di spreadsheet "${connection.title}".`,
        affectedDetails: [
          `${tx.tanggal} · ${tx.tipe} · ${tx.deskripsi} · ${formatIDR(tx.jumlah)}`,
        ],
        confirmLabel: 'Simpan Perubahan',
        variant: 'primary',
        onConfirm: async () => {
          const activeToken = await requireToken();
          if (!activeToken) return;
          await updateTransactionRow(
            activeToken,
            connection.spreadsheetId,
            connection.transaksiTab,
            tx.rowIndex!,
            tx
          );
          await syncFromSpreadsheet(activeToken, connection);
          showNotice('success', 'Transaksi diperbarui di Google Sheets.');
        },
      });
      return;
    }

    await appendTransaction(
      token,
      connection.spreadsheetId,
      connection.transaksiTab,
      tx
    );
    await syncFromSpreadsheet(token, connection);
    showNotice('success', 'Transaksi berhasil dicatat ke Google Sheets.');
  };

  // Save or edit investment
  const handleSaveInvestment = async (
    inv: InvestmentEntry,
    isEdit: boolean
  ) => {
    if (!connection) {
      showNotice('error', 'Hubungkan spreadsheet terlebih dahulu.');
      return;
    }
    const token = await requireToken();
    if (!token) return;

    if (isEdit && inv.rowIndex) {
      setPendingConfirm({
        title: 'Perbarui Data Investasi di Google Sheets?',
        description: `Perubahan ini akan memperbarui baris ke-${inv.rowIndex} pada tab "${connection.investasiTab}" di spreadsheet "${connection.title}".`,
        affectedDetails: [
          `${inv.tanggal} · ${inv.aksi} ${inv.kode} (${inv.unit} unit) · ${formatIDR(inv.totalModal)}`,
        ],
        confirmLabel: 'Simpan Perubahan',
        variant: 'primary',
        onConfirm: async () => {
          const activeToken = await requireToken();
          if (!activeToken) return;
          await updateInvestmentRow(
            activeToken,
            connection.spreadsheetId,
            connection.investasiTab,
            inv.rowIndex!,
            inv
          );
          await syncFromSpreadsheet(activeToken, connection);
          showNotice('success', 'Data investasi diperbarui di Google Sheets.');
        },
      });
      return;
    }

    await appendInvestment(
      token,
      connection.spreadsheetId,
      connection.investasiTab,
      inv
    );
    await syncFromSpreadsheet(token, connection);
    showNotice('success', 'Investasi berhasil dicatat ke Google Sheets.');
  };

  // Delete transaction with mandatory confirmation dialog
  const handleDeleteTransaction = (tx: TransactionEntry) => {
    if (!connection || !tx.rowIndex) return;
    const sheetInfo = connection.sheets.find(
      (s) => s.title === connection.transaksiTab
    );
    if (!sheetInfo) {
      showNotice('error', 'Metadata tab Transaksi tidak ditemukan.');
      return;
    }

    setPendingConfirm({
      title: 'Hapus Transaksi dari Google Sheets?',
      description: `Tindakan ini akan menghapus baris ke-${tx.rowIndex} secara permanen dari tab "${connection.transaksiTab}" di spreadsheet "${connection.title}".`,
      affectedDetails: [
        `${tx.tanggal} · ${tx.tipe} · ${tx.deskripsi || tx.kategori} · ${formatIDR(tx.jumlah)}`,
      ],
      confirmLabel: 'Hapus dari Sheets',
      variant: 'danger',
      onConfirm: async () => {
        const token = await requireToken();
        if (!token) return;
        await deleteSheetRow(
          token,
          connection.spreadsheetId,
          sheetInfo.sheetId,
          tx.rowIndex!
        );
        await syncFromSpreadsheet(token, connection);
        showNotice('success', 'Baris transaksi dihapus dari Google Sheets.');
      },
    });
  };

  // Delete investment with mandatory confirmation dialog
  const handleDeleteInvestment = (inv: InvestmentEntry) => {
    if (!connection || !inv.rowIndex) return;
    const sheetInfo = connection.sheets.find(
      (s) => s.title === connection.investasiTab
    );
    if (!sheetInfo) {
      showNotice('error', 'Metadata tab Investasi tidak ditemukan.');
      return;
    }

    setPendingConfirm({
      title: 'Hapus Catatan Investasi dari Google Sheets?',
      description: `Tindakan ini akan menghapus baris ke-${inv.rowIndex} secara permanen dari tab "${connection.investasiTab}" di spreadsheet "${connection.title}".`,
      affectedDetails: [
        `${inv.tanggal} · ${inv.aksi} ${inv.kode} (${inv.unit} unit) · ${formatIDR(inv.totalModal)}`,
      ],
      confirmLabel: 'Hapus dari Sheets',
      variant: 'danger',
      onConfirm: async () => {
        const token = await requireToken();
        if (!token) return;
        await deleteSheetRow(
          token,
          connection.spreadsheetId,
          sheetInfo.sheetId,
          inv.rowIndex!
        );
        await syncFromSpreadsheet(token, connection);
        showNotice('success', 'Baris investasi dihapus dari Google Sheets.');
      },
    });
  };

  // Update asset market price in Sheets with mandatory confirmation dialog
  const handleUpdateAssetPrice = (
    holding: PortfolioHolding,
    newPrice: number
  ) => {
    if (!connection || holding.rowIndices.length === 0) return;

    setPendingConfirm({
      title: `Perbarui Harga Pasar ${holding.kode} di Sheets?`,
      description: `Harga terkini untuk ${holding.namaAset} (${holding.kode}) akan diperbarui di ${holding.rowIndices.length} baris pada tab "${connection.investasiTab}".`,
      affectedDetails: [
        `${holding.kode}: ${formatIDR(holding.currentPrice)} -> ${formatIDR(newPrice)}`,
      ],
      confirmLabel: 'Perbarui Harga',
      variant: 'primary',
      onConfirm: async () => {
        const token = await requireToken();
        if (!token) return;
        await updateAssetMarketPrices(
          token,
          connection.spreadsheetId,
          connection.investasiTab,
          holding.rowIndices,
          newPrice
        );
        await syncFromSpreadsheet(token, connection);
        showNotice(
          'success',
          `Harga pasar ${holding.kode} diperbarui ke ${formatIDR(newPrice)}.`
        );
      },
    });
  };

  const openNewEntry = (mode: EntryMode) => {
    if (!connection) {
      setActiveTab('sheets');
      showNotice(
        'error',
        'Buat atau hubungkan Google Sheets terlebih dahulu sebelum mencatat.'
      );
      return;
    }
    setEditingTx(null);
    setEditingInv(null);
    setEntryModalMode(mode);
    setEntryModalOpen(true);
  };

  // Unauthenticated onboarding screen with official Sign in with Google button
  if (needsAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="border-b border-slate-200 bg-white px-6 py-4">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-8">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              ArusDana
            </span>
            <div className="shrink-0">
              <GoogleSignInButton
                onClick={handleLogin}
                disabled={isLoggingIn}
                label={isLoggingIn ? 'Menghubungkan...' : 'Sign in with Google'}
              />
            </div>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-6 py-12">
          <div className="grid w-full grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold tracking-wide text-teal-700">
                Pelacak Keuangan &amp; Portofolio Investasi
              </p>
              <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
                Catat pemasukan, pengeluaran, dan portofolio langsung ke Google
                Sheets Anda.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                Semua transaksi harian dan kepemilikan aset investasi Anda
                tersimpan rapi di spreadsheet milik Anda sendiri—mudah dipantau,
                transparan, dan siap dianalisis kapan saja.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <GoogleSignInButton
                  onClick={handleLogin}
                  disabled={isLoggingIn}
                  label={
                    isLoggingIn
                      ? 'Menghubungkan Akun...'
                      : 'Sign in with Google'
                  }
                />
                <PWAInstallButton variant="header" />
                {user && (
                  <span className="text-xs text-slate-500">
                    Sesi untuk {user.email} perlu izin akses Sheets ulang.
                  </span>
                )}
              </div>

              {banner && (
                <div
                  className={`mt-5 rounded-lg border px-4 py-3 text-xs ${
                    banner.type === 'error'
                      ? 'border-red-200 bg-red-50 text-red-700'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {banner.message}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Alur Kerja Terintegrasi
              </h2>
              <div className="mt-4 divide-y divide-slate-100">
                <div className="py-3.5">
                  <p className="text-sm font-medium text-slate-900">
                    01. Catat Arus Kas Harian
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Pisahkan pemasukan dan pengeluaran berdasarkan kategori dan
                    dompet/rekening secara rapi.
                  </p>
                </div>
                <div className="py-3.5">
                  <p className="text-sm font-medium text-slate-900">
                    02. Pantau Portofolio Investasi
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Lacak saham, reksa dana, obligasi, emas, dan kripto lengkap
                    dengan modal rata-rata serta untung/rugi mengambang.
                  </p>
                </div>
                <div className="py-3.5">
                  <p className="text-sm font-medium text-slate-900">
                    03. Tersimpan di Google Sheets Anda
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Buat spreadsheet baru dalam satu klik atau hubungkan file
                    Google Sheets yang sudah Anda miliki.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </main>
        <OfflineIndicator />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Workspace Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            ArusDana
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {(
            [
              { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
              {
                id: 'transactions',
                label: 'Transaksi',
                icon: ArrowLeftRight,
              },
              { id: 'portfolio', label: 'Portofolio', icon: PieChart },
              {
                id: 'sheets',
                label: 'Google Sheets',
                icon: FileSpreadsheet,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-teal-700' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Connected Spreadsheet & User Footer */}
        <div className="border-t border-slate-100 p-4 space-y-3">
          {connection ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-slate-500">
                Spreadsheet Aktif
              </p>
              <p className="mt-0.5 truncate text-xs font-semibold text-slate-900">
                {connection.title}
              </p>
              <a
                href={getSpreadsheetUrl(connection.spreadsheetId)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:underline"
              >
                Buka Spreadsheet
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setActiveTab('sheets');
                setMobileMenuOpen(false);
              }}
              className="w-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              Belum terhubung ke Sheets
            </button>
          )}

          <PWAInstallButton variant="sidebar" />

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-900">
                {user?.displayName || 'Pengguna Google'}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {user?.email}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              title="Keluar"
              aria-label="Keluar dari akun Google"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb on left, primary actions on right */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-8 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Buka navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm whitespace-nowrap truncate">
              <span className="text-slate-400 hidden sm:inline">ArusDana</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-semibold text-slate-900">
                {TAB_LABELS[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton variant="header" />
            {connection && (
              <button
                type="button"
                onClick={async () => {
                  const token = await requireToken();
                  if (token) await syncFromSpreadsheet(token, connection);
                }}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 disabled:opacity-60"
                title="Muat ulang data dari Google Sheets"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">
                  {isSyncing ? 'Sinkronisasi...' : 'Sinkronkan'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                openNewEntry(
                  activeTab === 'portfolio' ? 'investment' : 'transaction'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Catat
            </button>
          </div>
        </header>

        {/* Feedback Banner */}
        {banner && (
          <div className="mx-auto mt-4 w-full max-w-6xl px-4 sm:px-6">
            <div
              className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
                banner.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{banner.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="rounded p-1 hover:bg-black/5"
                aria-label="Tutup pemberitahuan"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          {!connection && activeTab !== 'sheets' ? (
            <SheetsSyncView
              connection={null}
              isSyncing={isSyncing}
              onCreateNewSpreadsheet={handleCreateNewSpreadsheet}
              onConnectExistingSpreadsheet={handleConnectExistingSpreadsheet}
              onSyncNow={async () => {}}
              onDisconnect={handleDisconnectSpreadsheet}
            />
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  transactions={transactions}
                  investments={investments}
                  isLoading={isSyncing && transactions.length === 0 && investments.length === 0}
                  onOpenNewEntry={openNewEntry}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === 'transactions' && (
                <TransactionsView
                  transactions={transactions}
                  isLoading={isSyncing && transactions.length === 0}
                  onAddTransaction={() => openNewEntry('transaction')}
                  onEditTransaction={(tx) => {
                    setEditingInv(null);
                    setEditingTx(tx);
                    setEntryModalMode('transaction');
                    setEntryModalOpen(true);
                  }}
                  onDeleteTransaction={handleDeleteTransaction}
                />
              )}

              {activeTab === 'portfolio' && (
                <PortfolioView
                  investments={investments}
                  isLoading={isSyncing && investments.length === 0}
                  onAddInvestment={() => openNewEntry('investment')}
                  onEditInvestment={(inv) => {
                    setEditingTx(null);
                    setEditingInv(inv);
                    setEntryModalMode('investment');
                    setEntryModalOpen(true);
                  }}
                  onDeleteInvestment={handleDeleteInvestment}
                  onUpdateAssetPrice={handleUpdateAssetPrice}
                />
              )}

              {activeTab === 'sheets' && (
                <SheetsSyncView
                  connection={connection}
                  isSyncing={isSyncing}
                  onCreateNewSpreadsheet={handleCreateNewSpreadsheet}
                  onConnectExistingSpreadsheet={handleConnectExistingSpreadsheet}
                  onSyncNow={async () => {
                    if (!connection) return;
                    const token = await requireToken();
                    if (token) await syncFromSpreadsheet(token, connection);
                  }}
                  onDisconnect={handleDisconnectSpreadsheet}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Add / Edit Transaction & Investment Modal */}
      <EntryDrawerModal
        isOpen={entryModalOpen}
        initialMode={entryModalMode}
        editingTransaction={editingTx}
        editingInvestment={editingInv}
        existingHoldings={portfolioSummary.holdings}
        onClose={() => {
          setEntryModalOpen(false);
          setEditingTx(null);
          setEditingInv(null);
        }}
        onSaveTransaction={handleSaveTransaction}
        onSaveInvestment={handleSaveInvestment}
      />

      {/* Mandatory Explicit Confirmation Modal for Google Sheets Mutations */}
      <ConfirmActionModal
        pending={pendingConfirm}
        onCancel={() => setPendingConfirm(null)}
      />

      <OfflineIndicator />
    </div>
  );
}
