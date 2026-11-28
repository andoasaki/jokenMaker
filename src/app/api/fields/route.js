import { NextResponse } from 'next/server';
import { loadConfig } from '@/lib/config/load.js';
import { sanitizeConfig } from '@/lib/config/sanitize.js';
import { toErrorResponse } from '@/lib/errors.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const config = await loadConfig();
    return NextResponse.json(sanitizeConfig(config), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
