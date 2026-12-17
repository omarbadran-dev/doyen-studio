// Vercel serverless function. Runs on the server, so the CRM key never reaches the browser.

interface Req {
  method?: string;
  body?: unknown;
}

interface Res {
  status: (code: number) => Res;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const CRM_URL = 'https://crm.example.test/v1/leads';

function field(body: unknown, key: string, max: number): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const value = (body as Record<string, unknown>)[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

export default async function handler(req: Req, res: Res): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ ok: false });
    return;
  }

  // Never trust the browser: validate again here before spending a CRM call.
  const name = field(req.body, 'name', 120);
  const phone = field(req.body, 'phone', 30);
  if (!name || !phone || !/^[+\d][\d\s-]{6,}$/.test(phone)) {
    res.status(400).json({ ok: false, error: 'invalid_input' });
    return;
  }

  const key = process.env.CRM_API_KEY;
  if (!key) {
    console.error('CRM_API_KEY is not set');
    res.status(500).json({ ok: false });
    return;
  }

  try {
    const crm = await fetch(CRM_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, phone }),
      signal: AbortSignal.timeout(8000),
    });
    if (!crm.ok) {
      console.error(`CRM responded ${crm.status}`);
      res.status(502).json({ ok: false });
      return;
    }
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('CRM request failed', error instanceof Error ? error.name : 'unknown');
    res.status(502).json({ ok: false });
  }
}
