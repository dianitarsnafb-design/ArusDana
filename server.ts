import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';

interface CategoryItem {
  kategori: string;
  amount: number;
  pct: number;
  count: number;
}

interface TopExpenseItem {
  deskripsi: string;
  kategori: string;
  jumlah: number;
  tanggal: string;
}

interface AnalyzeExpensesRequest {
  monthLabel: string;
  totalIncome: number;
  totalExpense: number;
  categories: CategoryItem[];
  topExpenses: TopExpenseItem[];
}

function loadFirebaseApiKey(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return parsed.apiKey || null;
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(idToken: string, apiKey: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { users?: Array<{ localId?: string }> };
    return Boolean(data.users && data.users.length > 0 && data.users[0].localId);
  } catch {
    return false;
  }
}

function sanitizeText(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function validatePayload(body: unknown): AnalyzeExpensesRequest | null {
  if (!body || typeof body !== 'object') return null;
  const raw = body as Record<string, unknown>;

  const monthLabel = sanitizeText(raw.monthLabel, 40);
  const totalIncome = Number(raw.totalIncome);
  const totalExpense = Number(raw.totalExpense);

  if (
    !monthLabel ||
    !Number.isFinite(totalIncome) ||
    totalIncome < 0 ||
    !Number.isFinite(totalExpense) ||
    totalExpense <= 0 ||
    !Array.isArray(raw.categories) ||
    raw.categories.length === 0
  ) {
    return null;
  }

  const categories: CategoryItem[] = raw.categories.slice(0, 30).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      kategori: sanitizeText(obj.kategori, 80) || 'Lain-lain',
      amount: Math.max(0, Number(obj.amount) || 0),
      pct: Math.min(100, Math.max(0, Number(obj.pct) || 0)),
      count: Math.max(0, Math.round(Number(obj.count) || 0)),
    };
  });

  const topExpensesRaw = Array.isArray(raw.topExpenses) ? raw.topExpenses : [];
  const topExpenses: TopExpenseItem[] = topExpensesRaw.slice(0, 8).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      deskripsi: sanitizeText(obj.deskripsi, 100) || 'Pengeluaran',
      kategori: sanitizeText(obj.kategori, 80) || 'Lain-lain',
      jumlah: Math.max(0, Number(obj.jumlah) || 0),
      tanggal: sanitizeText(obj.tanggal, 20),
    };
  });

  return {
    monthLabel,
    totalIncome,
    totalExpense,
    categories,
    topExpenses,
  };
}

function formatIdrServer(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const firebaseApiKey = loadFirebaseApiKey();

  app.use(express.json({ limit: '100kb' }));

  app.post('/api/analyze-expenses', async (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

    if (!token || !firebaseApiKey) {
      res.status(401).json({
        error: 'Autentikasi diperlukan untuk menganalisis pengeluaran.',
      });
      return;
    }

    const isAuthed = await verifyFirebaseIdToken(token, firebaseApiKey);
    if (!isAuthed) {
      res.status(401).json({
        error: 'Sesi pengguna tidak valid. Silakan masuk kembali.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi pada server.',
      });
      return;
    }

    const payload = validatePayload(req.body);
    if (!payload) {
      res.status(400).json({
        error: 'Data pengeluaran bulan ini tidak valid atau masih kosong.',
      });
      return;
    }

    const categoryLines = payload.categories
      .map(
        (c, idx) =>
          `${idx + 1}. ${c.kategori}: ${formatIdrServer(c.amount)} (${c.pct.toFixed(1)}%, ${c.count} transaksi)`
      )
      .join('\n');

    const topLines =
      payload.topExpenses.length > 0
        ? payload.topExpenses
            .map(
              (t) =>
                `- ${t.tanggal}: ${t.deskripsi} [${t.kategori}] = ${formatIdrServer(t.jumlah)}`
            )
            .join('\n')
        : 'Tidak ada rincian tambahan.';

    const prompt = [
      `Periode: ${payload.monthLabel}`,
      `Total Pemasukan Bulan Ini: ${formatIdrServer(payload.totalIncome)}`,
      `Total Pengeluaran Bulan Ini: ${formatIdrServer(payload.totalExpense)}`,
      '',
      'Rincian Pengeluaran per Kategori (diurutkan dari terbesar):',
      categoryLines,
      '',
      'Pengeluaran Nominal Terbesar:',
      topLines,
    ].join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Anda adalah analis keuangan pribadi yang ringkas, objektif, dan membantu dalam Bahasa Indonesia. Analisis kategori pengeluaran yang paling membebani keuangan pengguna pada bulan berjalan berdasarkan data yang diberikan. Gunakan format mata uang Rupiah yang jelas dan bahasa sehari-hari yang profesional tanpa markdown atau emoji.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description:
                  'Satu kalimat ringkas (maksimal 18 kata) yang merangkum beban pengeluaran utama bulan ini.',
              },
              burdenCategory: {
                type: Type.STRING,
                description: 'Nama persis kategori dengan beban pengeluaran terbesar.',
              },
              analysis: {
                type: Type.STRING,
                description:
                  'Ringkasan 2 sampai 3 kalimat yang menjelaskan proporsi kategori terbesar terhadap total pengeluaran dan pemasukan bulan ini serta pola belanjanya.',
              },
              actionableTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  'Dua sampai tiga saran praktis dan spesifik sesuai nominal pengeluaran pengguna bulan ini.',
              },
            },
            required: ['headline', 'burdenCategory', 'analysis', 'actionableTips'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Model AI tidak mengembalikan ringkasan analisis.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        headline: string;
        burdenCategory: string;
        analysis: string;
        actionableTips: string[];
      };

      res.json({
        headline: String(parsed.headline || ''),
        burdenCategory: String(parsed.burdenCategory || payload.categories[0].kategori),
        analysis: String(parsed.analysis || ''),
        actionableTips: Array.isArray(parsed.actionableTips)
          ? parsed.actionableTips.slice(0, 3).map((tip) => String(tip))
          : [],
      });
    } catch (err) {
      console.error('Gemini expense analysis error:', err);
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat menganalisis pengeluaran.';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`ArusDana server running on http://0.0.0.0:${port}`);
  });
}

startServer();
