import {
  AssetClass,
  InvestmentEntry,
  PortfolioHolding,
  SpreadsheetConnection,
  TransactionEntry,
} from '../types/finance';

const CONNECTION_STORAGE_KEY = 'arusdana_spreadsheet_connection_v1';

export const EXPENSE_CATEGORIES = [
  'Makan/Belanja Dapur',
  'Transportasi',
  'Tagihan Rutin (listrik, pdam, wifi)',
  'Pendidikan Anak',
  'Kesehatan',
  'ZIS',
  'Cicilan',
  'Hiburan dan Hobi',
  'Lain-lain',
];

export const INCOME_CATEGORIES = [
  'Gaji',
  'Tunjangan',
  'Usaha Tambahan',
  'Lain-lain',
];

export const WALLET_ACCOUNTS = [
  'BCA',
  'Mandiri',
  'BNI',
  'BRI',
  'Jago',
  'GoPay',
  'OVO',
  'Tunai',
];

export const ASSET_CLASSES: AssetClass[] = [
  'Emas',
  'Saham',
  'Surat Berharga',
  'Tabungan Cash',
  'Reksadana',
  'Kripto',
];

export function formatIDR(amount: number, showSign = false): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(abs);

  if (showSign && amount > 0) return `+${formatted}`;
  if (amount < 0) return `-${formatted}`;
  return formatted;
}

export function formatCompactIDR(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${(abs / 1_000).toFixed(0)} rb`;
  }
  return formatIDR(amount);
}

export function formatNumberID(value: number, maxDecimals = 4): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

export function formatDateID(isoDate: string): string {
  if (!isoDate) return '-';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function formatMonthShortID(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const date = new Date(y, m - 1, 1);
  return new Intl.DateTimeFormat('id-ID', {
    month: 'short',
    year: '2-digit',
  }).format(date);
}

export function generateEntryId(prefix: 'TX' | 'INV'): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `${prefix}-${stamp}-${rand}`;
}

export function saveSpreadsheetConnection(conn: SpreadsheetConnection | null) {
  if (!conn) {
    localStorage.removeItem(CONNECTION_STORAGE_KEY);
    return;
  }
  localStorage.setItem(CONNECTION_STORAGE_KEY, JSON.stringify(conn));
}

export function loadSpreadsheetConnection(): SpreadsheetConnection | null {
  try {
    const raw = localStorage.getItem(CONNECTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SpreadsheetConnection;
    if (!parsed.spreadsheetId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildPortfolioSummary(investments: InvestmentEntry[]): {
  holdings: PortfolioHolding[];
  totalCostBasis: number;
  totalMarketValue: number;
  totalUnrealizedPL: number;
  totalReturnPct: number;
  byAssetClass: Array<{ jenis: AssetClass; value: number; pct: number }>;
} {
  // Sort chronologically so buy/sell average cost basis computes accurately
  const sorted = [...investments].sort((a, b) =>
    a.tanggal.localeCompare(b.tanggal)
  );

  const map = new Map<
    string,
    {
      kode: string;
      namaAset: string;
      jenis: AssetClass;
      totalUnit: number;
      totalCostBasis: number;
      currentPrice: number;
      latestDate: string;
      rowIndices: number[];
      entries: InvestmentEntry[];
    }
  >();

  for (const inv of sorted) {
    const key = (inv.kode || inv.namaAset).toUpperCase();
    const existing = map.get(key) || {
      kode: inv.kode || key,
      namaAset: inv.namaAset || inv.kode,
      jenis: inv.jenis,
      totalUnit: 0,
      totalCostBasis: 0,
      currentPrice: inv.hargaTerkini || inv.hargaPerUnit,
      latestDate: inv.tanggal,
      rowIndices: [],
      entries: [],
    };

    if (inv.aksi === 'Beli') {
      existing.totalUnit += inv.unit;
      existing.totalCostBasis += inv.totalModal;
    } else {
      const avgCost =
        existing.totalUnit > 0 ? existing.totalCostBasis / existing.totalUnit : 0;
      const unitsSold = Math.min(inv.unit, existing.totalUnit);
      existing.totalUnit = Math.max(0, existing.totalUnit - inv.unit);
      existing.totalCostBasis = Math.max(
        0,
        existing.totalCostBasis - unitsSold * avgCost
      );
    }

    if (inv.tanggal >= existing.latestDate && inv.hargaTerkini > 0) {
      existing.currentPrice = inv.hargaTerkini;
      existing.latestDate = inv.tanggal;
    }
    if (inv.namaAset) existing.namaAset = inv.namaAset;
    existing.jenis = inv.jenis;
    if (inv.rowIndex) existing.rowIndices.push(inv.rowIndex);
    existing.entries.push(inv);
    map.set(key, existing);
  }

  let totalMarketValue = 0;
  let totalCostBasis = 0;

  const rawHoldings: PortfolioHolding[] = [];
  for (const item of map.values()) {
    if (item.totalUnit <= 0.000001) continue;
    const avgBuyPrice =
      item.totalUnit > 0 ? item.totalCostBasis / item.totalUnit : 0;
    const marketValue = item.totalUnit * item.currentPrice;
    const unrealizedPL = marketValue - item.totalCostBasis;
    const returnPct =
      item.totalCostBasis > 0 ? (unrealizedPL / item.totalCostBasis) * 100 : 0;

    totalMarketValue += marketValue;
    totalCostBasis += item.totalCostBasis;

    rawHoldings.push({
      kode: item.kode,
      namaAset: item.namaAset,
      jenis: item.jenis,
      totalUnit: item.totalUnit,
      avgBuyPrice,
      totalCostBasis: item.totalCostBasis,
      currentPrice: item.currentPrice,
      marketValue,
      unrealizedPL,
      returnPct,
      allocationPct: 0,
      rowIndices: item.rowIndices,
      latestEntries: [...item.entries].reverse(),
    });
  }

  const holdings = rawHoldings
    .map((h) => ({
      ...h,
      allocationPct:
        totalMarketValue > 0 ? (h.marketValue / totalMarketValue) * 100 : 0,
    }))
    .sort((a, b) => b.marketValue - a.marketValue);

  const classMap = new Map<AssetClass, number>();
  for (const h of holdings) {
    classMap.set(h.jenis, (classMap.get(h.jenis) || 0) + h.marketValue);
  }

  const byAssetClass = Array.from(classMap.entries())
    .map(([jenis, value]) => ({
      jenis,
      value,
      pct: totalMarketValue > 0 ? (value / totalMarketValue) * 100 : 0,
    }))
    .sort((a, b) => b.value - a.value);

  const totalUnrealizedPL = totalMarketValue - totalCostBasis;
  const totalReturnPct =
    totalCostBasis > 0 ? (totalUnrealizedPL / totalCostBasis) * 100 : 0;

  return {
    holdings,
    totalCostBasis,
    totalMarketValue,
    totalUnrealizedPL,
    totalReturnPct,
    byAssetClass,
  };
}

export function buildMonthlyCashflow(transactions: TransactionEntry[], monthsCount = 6) {
  const now = new Date();
  const months: string[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.push(ym);
  }

  const bucket = new Map<string, { income: number; expense: number }>();
  for (const m of months) bucket.set(m, { income: 0, expense: 0 });

  for (const tx of transactions) {
    const ym = tx.tanggal.slice(0, 7);
    const entry = bucket.get(ym);
    if (!entry) continue;
    if (tx.tipe === 'Pemasukan') entry.income += tx.jumlah;
    else entry.expense += tx.jumlah;
  }

  return months.map((ym) => {
    const val = bucket.get(ym)!;
    return {
      month: ym,
      label: formatMonthShortID(ym),
      income: val.income,
      expense: val.expense,
      net: val.income - val.expense,
    };
  });
}

export function buildExpenseBreakdown(transactions: TransactionEntry[]) {
  const map = new Map<string, number>();
  let total = 0;

  for (const tx of transactions) {
    if (tx.tipe !== 'Pengeluaran') continue;
    map.set(tx.kategori, (map.get(tx.kategori) || 0) + tx.jumlah);
    total += tx.jumlah;
  }

  return Array.from(map.entries())
    .map(([kategori, amount]) => ({
      kategori,
      amount,
      pct: total > 0 ? (amount / total) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

function escapeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  // Guard against spreadsheet formula injection on string values
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsToCSV(
  transactions: TransactionEntry[],
  filenamePrefix = 'arusdana-transaksi'
): void {
  const headers = [
    'ID',
    'Tanggal',
    'Tipe',
    'Kategori',
    'Deskripsi',
    'Akun/Dompet',
    'Jumlah (IDR)',
    'Catatan',
  ];

  const rows = transactions.map((tx) => [
    tx.id,
    tx.tanggal,
    tx.tipe,
    tx.kategori,
    tx.deskripsi,
    tx.akun,
    tx.jumlah,
    tx.catatan,
  ]);

  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const today = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filenamePrefix}-${today}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

