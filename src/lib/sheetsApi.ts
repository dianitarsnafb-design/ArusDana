import {
  AssetClass,
  InvestmentAction,
  InvestmentEntry,
  SheetTabInfo,
  TransactionEntry,
  TransactionType,
} from '../types/finance';

const SHEETS_BASE_URL = 'https://sheets.googleapis.com/v4/spreadsheets';

export const TRANSAKSI_HEADERS = [
  'ID',
  'Tanggal',
  'Tipe',
  'Kategori',
  'Deskripsi',
  'Akun/Dompet',
  'Jumlah (IDR)',
  'Catatan',
];

export const INVESTASI_HEADERS = [
  'ID',
  'Tanggal',
  'Kode/Aset',
  'Nama Aset',
  'Jenis',
  'Aksi',
  'Unit',
  'Harga/Unit (IDR)',
  'Total Modal (IDR)',
  'Harga Terkini (IDR)',
];

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data?.error?.message ||
      `Permintaan Google Sheets gagal (${res.status}).`;
    throw new SheetsApiError(msg, res.status);
  }
  return data as T;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function getSpreadsheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
}

function parseNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val !== 'string') return 0;
  const cleaned = val
    .replace(/Rp/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned) return 0;

  // Handle Indonesian formatting like "1.500.000" or "1.500,50" vs US "1,500,000.50"
  const dotCount = (cleaned.match(/\./g) || []).length;
  const commaCount = (cleaned.match(/,/g) || []).length;

  let normalized = cleaned;
  if (dotCount > 1 && commaCount === 0) {
    normalized = cleaned.replace(/\./g, '');
  } else if (commaCount === 1 && dotCount >= 1) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (commaCount > 1 && dotCount === 0) {
    normalized = cleaned.replace(/,/g, '');
  } else if (commaCount === 1 && dotCount === 0) {
    const parts = cleaned.split(',');
    normalized = parts[1].length === 3 ? cleaned.replace(',', '') : cleaned.replace(',', '.');
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeDate(val: unknown): string {
  const str = String(val ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function quoteSheetName(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

export async function createFinanceSpreadsheet(
  accessToken: string,
  title = 'ArusDana — Keuangan & Portofolio'
): Promise<{
  spreadsheetId: string;
  title: string;
  sheets: SheetTabInfo[];
}> {
  const created = await sheetsFetch<{
    spreadsheetId: string;
    properties: { title: string };
    sheets: Array<{ properties: SheetTabInfo }>;
  }>(SHEETS_BASE_URL, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title,
      },
      sheets: [
        {
          properties: {
            title: 'Transaksi',
            index: 0,
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            title: 'Investasi',
            index: 1,
            gridProperties: { frozenRowCount: 1 },
          },
        },
      ],
    }),
  });

  const sheets = created.sheets.map((s) => s.properties);
  const transaksiSheet = sheets.find((s) => s.title === 'Transaksi');
  const investasiSheet = sheets.find((s) => s.title === 'Investasi');

  // Write headers to both tabs
  await sheetsFetch(
    `${SHEETS_BASE_URL}/${created.spreadsheetId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `${quoteSheetName('Transaksi')}!A1:H1`,
            values: [TRANSAKSI_HEADERS],
          },
          {
            range: `${quoteSheetName('Investasi')}!A1:J1`,
            values: [INVESTASI_HEADERS],
          },
        ],
      }),
    }
  );

  // Format header rows cleanly
  const formatRequests = [transaksiSheet, investasiSheet]
    .filter((s): s is SheetTabInfo => Boolean(s))
    .map((s) => ({
      repeatCell: {
        range: {
          sheetId: s.sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.06, green: 0.46, blue: 0.43 },
            textFormat: {
              foregroundColor: { red: 1, green: 1, blue: 1 },
              bold: true,
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    }));

  if (formatRequests.length > 0) {
    await sheetsFetch(
      `${SHEETS_BASE_URL}/${created.spreadsheetId}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ requests: formatRequests }),
      }
    );
  }

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties.title,
    sheets,
  };
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<{
  spreadsheetId: string;
  title: string;
  sheets: SheetTabInfo[];
}> {
  const meta = await sheetsFetch<{
    spreadsheetId: string;
    properties: { title: string };
    sheets: Array<{ properties: SheetTabInfo }>;
  }>(
    `${SHEETS_BASE_URL}/${spreadsheetId}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title,index)`,
    accessToken
  );

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.properties.title,
    sheets: meta.sheets.map((s) => s.properties),
  };
}

export async function ensureFinanceTabs(
  accessToken: string,
  spreadsheetId: string,
  existingSheets: SheetTabInfo[],
  transaksiTabName: string,
  investasiTabName: string
): Promise<SheetTabInfo[]> {
  const requests: unknown[] = [];

  if (!existingSheets.some((s) => s.title === transaksiTabName)) {
    requests.push({
      addSheet: {
        properties: {
          title: transaksiTabName,
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }

  if (!existingSheets.some((s) => s.title === investasiTabName)) {
    requests.push({
      addSheet: {
        properties: {
          title: investasiTabName,
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }

  if (requests.length > 0) {
    await sheetsFetch(`${SHEETS_BASE_URL}/${spreadsheetId}:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ requests }),
    });
  }

  // Check if headers exist on both tabs, write headers only if A1 is empty
  const headerCheck = await sheetsFetch<{
    valueRanges: Array<{ range: string; values?: string[][] }>;
  }>(
    `${SHEETS_BASE_URL}/${spreadsheetId}/values:batchGet?ranges=${encodeURIComponent(
      `${quoteSheetName(transaksiTabName)}!A1:H1`
    )}&ranges=${encodeURIComponent(`${quoteSheetName(investasiTabName)}!A1:J1`)}`,
    accessToken
  );

  const headerUpdates: Array<{ range: string; values: string[][] }> = [];
  const txRow1 = headerCheck.valueRanges?.[0]?.values?.[0];
  if (!txRow1 || txRow1.length === 0) {
    headerUpdates.push({
      range: `${quoteSheetName(transaksiTabName)}!A1:H1`,
      values: [TRANSAKSI_HEADERS],
    });
  }

  const invRow1 = headerCheck.valueRanges?.[1]?.values?.[0];
  if (!invRow1 || invRow1.length === 0) {
    headerUpdates.push({
      range: `${quoteSheetName(investasiTabName)}!A1:J1`,
      values: [INVESTASI_HEADERS],
    });
  }

  if (headerUpdates.length > 0) {
    await sheetsFetch(`${SHEETS_BASE_URL}/${spreadsheetId}/values:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: headerUpdates,
      }),
    });
  }

  const updatedMeta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
  return updatedMeta.sheets;
}

export async function fetchLedgerData(
  accessToken: string,
  spreadsheetId: string,
  transaksiTab: string,
  investasiTab: string
): Promise<{
  transactions: TransactionEntry[];
  investments: InvestmentEntry[];
}> {
  const rangesParam = [
    `ranges=${encodeURIComponent(`${quoteSheetName(transaksiTab)}!A1:H2000`)}`,
    `ranges=${encodeURIComponent(`${quoteSheetName(investasiTab)}!A1:J2000`)}`,
  ].join('&');

  const res = await sheetsFetch<{
    valueRanges: Array<{ values?: unknown[][] }>;
  }>(
    `${SHEETS_BASE_URL}/${spreadsheetId}/values:batchGet?${rangesParam}&valueRenderOption=UNFORMATTED_VALUE`,
    accessToken
  );

  const txRows = res.valueRanges?.[0]?.values || [];
  const invRows = res.valueRanges?.[1]?.values || [];

  const transactions: TransactionEntry[] = [];
  for (let i = 1; i < txRows.length; i++) {
    const row = txRows[i];
    if (!row || row.every((cell) => String(cell ?? '').trim() === '')) continue;

    const rawTipe = String(row[2] ?? '').trim();
    const tipe: TransactionType =
      rawTipe.toLowerCase().includes('masuk') || rawTipe.toLowerCase() === 'income'
        ? 'Pemasukan'
        : 'Pengeluaran';

    transactions.push({
      id: String(row[0] ?? `TX-${i + 1}`),
      rowIndex: i + 1,
      tanggal: normalizeDate(row[1]),
      tipe,
      kategori: String(row[3] ?? 'Lainnya').trim() || 'Lainnya',
      deskripsi: String(row[4] ?? '').trim(),
      akun: String(row[5] ?? 'Utama').trim() || 'Utama',
      jumlah: Math.abs(parseNumber(row[6])),
      catatan: String(row[7] ?? '').trim(),
    });
  }

  const validAssetClasses: AssetClass[] = [
    'Emas',
    'Saham',
    'Surat Berharga',
    'Tabungan Cash',
    'Reksadana',
    'Kripto',
  ];

  const assetClassAliases: Record<string, AssetClass> = {
    'reksa dana': 'Reksadana',
    obligasi: 'Surat Berharga',
    'surat berharga': 'Surat Berharga',
    cash: 'Tabungan Cash',
    'tabungan cash': 'Tabungan Cash',
    tabungan: 'Tabungan Cash',
  };

  const investments: InvestmentEntry[] = [];
  for (let i = 1; i < invRows.length; i++) {
    const row = invRows[i];
    if (!row || row.every((cell) => String(cell ?? '').trim() === '')) continue;

    const rawJenis = String(row[4] ?? 'Saham').trim();
    const rawJenisLower = rawJenis.toLowerCase();
    const jenis =
      validAssetClasses.find((c) => c.toLowerCase() === rawJenisLower) ||
      assetClassAliases[rawJenisLower] ||
      'Saham';

    const rawAksi = String(row[5] ?? 'Beli').trim().toLowerCase();
    const aksi: InvestmentAction =
      rawAksi.includes('jual') || rawAksi === 'sell' ? 'Jual' : 'Beli';

    const unit = Math.abs(parseNumber(row[6]));
    const hargaPerUnit = Math.abs(parseNumber(row[7]));
    const totalModal = Math.abs(parseNumber(row[8])) || unit * hargaPerUnit;
    const hargaTerkini = Math.abs(parseNumber(row[9])) || hargaPerUnit;

    investments.push({
      id: String(row[0] ?? `INV-${i + 1}`),
      rowIndex: i + 1,
      tanggal: normalizeDate(row[1]),
      kode: String(row[2] ?? '').trim().toUpperCase(),
      namaAset: String(row[3] ?? '').trim(),
      jenis,
      aksi,
      unit,
      hargaPerUnit,
      totalModal,
      hargaTerkini,
    });
  }

  return { transactions, investments };
}

export async function appendTransaction(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  tx: TransactionEntry
): Promise<void> {
  const values = [
    [
      tx.id,
      tx.tanggal,
      tx.tipe,
      tx.kategori,
      tx.deskripsi,
      tx.akun,
      tx.jumlah,
      tx.catatan,
    ],
  ];

  await sheetsFetch(
    `${SHEETS_BASE_URL}/${spreadsheetId}/values/${encodeURIComponent(
      `${quoteSheetName(tabName)}!A:H`
    )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values }),
    }
  );
}

export async function updateTransactionRow(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  rowIndex: number,
  tx: TransactionEntry
): Promise<void> {
  const range = `${quoteSheetName(tabName)}!A${rowIndex}:H${rowIndex}`;
  await sheetsFetch(
    `${SHEETS_BASE_URL}/${spreadsheetId}/values/${encodeURIComponent(
      range
    )}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [
          [
            tx.id,
            tx.tanggal,
            tx.tipe,
            tx.kategori,
            tx.deskripsi,
            tx.akun,
            tx.jumlah,
            tx.catatan,
          ],
        ],
      }),
    }
  );
}

export async function appendInvestment(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  inv: InvestmentEntry
): Promise<void> {
  const values = [
    [
      inv.id,
      inv.tanggal,
      inv.kode.toUpperCase(),
      inv.namaAset,
      inv.jenis,
      inv.aksi,
      inv.unit,
      inv.hargaPerUnit,
      inv.totalModal,
      inv.hargaTerkini,
    ],
  ];

  await sheetsFetch(
    `${SHEETS_BASE_URL}/${spreadsheetId}/values/${encodeURIComponent(
      `${quoteSheetName(tabName)}!A:J`
    )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values }),
    }
  );
}

export async function updateInvestmentRow(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  rowIndex: number,
  inv: InvestmentEntry
): Promise<void> {
  const range = `${quoteSheetName(tabName)}!A${rowIndex}:J${rowIndex}`;
  await sheetsFetch(
    `${SHEETS_BASE_URL}/${spreadsheetId}/values/${encodeURIComponent(
      range
    )}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [
          [
            inv.id,
            inv.tanggal,
            inv.kode.toUpperCase(),
            inv.namaAset,
            inv.jenis,
            inv.aksi,
            inv.unit,
            inv.hargaPerUnit,
            inv.totalModal,
            inv.hargaTerkini,
          ],
        ],
      }),
    }
  );
}

export async function updateAssetMarketPrices(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  rowIndices: number[],
  newPrice: number
): Promise<void> {
  if (rowIndices.length === 0) return;

  const data = rowIndices.map((rowIndex) => ({
    range: `${quoteSheetName(tabName)}!J${rowIndex}`,
    values: [[newPrice]],
  }));

  await sheetsFetch(`${SHEETS_BASE_URL}/${spreadsheetId}/values:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data,
    }),
  });
}

export async function deleteSheetRow(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  rowIndex: number
): Promise<void> {
  await sheetsFetch(`${SHEETS_BASE_URL}/${spreadsheetId}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: rowIndex - 1,
              endIndex: rowIndex,
            },
          },
        },
      ],
    }),
  });
}
