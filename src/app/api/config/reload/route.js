import { NextResponse } from 'next/server';
import { reloadConfig } from '@/lib/config/load.js';
import { clearOptionCache } from '@/lib/db/optionCache.js';
import { clearPairwiseCache } from '@/lib/api/pairwiseCache.js';
import { toErrorResponse } from '@/lib/errors.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    await reloadConfig();
    clearOptionCache();
    clearPairwiseCache();
    return NextResponse.json(
      { ok: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
