export type TransactionType = 'Pemasukan' | 'Pengeluaran';

export interface TransactionEntry {
  id: string;
  rowIndex?: number; // 1-based row number in Google Sheet
  tanggal: string; // YYYY-MM-DD
  tipe: TransactionType;
  kategori: string;
  deskripsi: string;
  akun: string;
  jumlah: number;
  catatan: string;
}

export type AssetClass =
  | 'Emas'
  | 'Saham'
  | 'Surat Berharga'
  | 'Tabungan Cash'
  | 'Reksadana'
  | 'Kripto';

export type InvestmentAction = 'Beli' | 'Jual';

export interface InvestmentEntry {
  id: string;
  rowIndex?: number; // 1-based row number in Google Sheet
  tanggal: string; // YYYY-MM-DD
  kode: string;
  namaAset: string;
  jenis: AssetClass;
  aksi: InvestmentAction;
  unit: number;
  hargaPerUnit: number;
  totalModal: number;
  hargaTerkini: number;
}

export interface PortfolioHolding {
  kode: string;
  namaAset: string;
  jenis: AssetClass;
  totalUnit: number;
  avgBuyPrice: number;
  totalCostBasis: number;
  currentPrice: number;
  marketValue: number;
  unrealizedPL: number;
  returnPct: number;
  allocationPct: number;
  rowIndices: number[];
  latestEntries: InvestmentEntry[];
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
  index: number;
}

export interface SpreadsheetConnection {
  spreadsheetId: string;
  title: string;
  transaksiTab: string;
  investasiTab: string;
  sheets: SheetTabInfo[];
  lastSyncedAt: string | null;
}

export interface PendingConfirmation {
  title: string;
  description: string;
  affectedDetails?: string[];
  confirmLabel: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => Promise<void>;
}
