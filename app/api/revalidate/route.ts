import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { clearApiCache } from '@/lib/api';

const ADMIN_ORIGIN = 'https://admin.thridhavarnam.com';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': ADMIN_ORIGIN,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Revalidate-Secret',
  };
}

// Handle the CORS preflight the browser sends before the real POST.
export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-revalidate-secret');
  if (!process.env.REVALIDATE_SECRET || secret !== process.env.REVALIDATE_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders() });
  }

  // Wipe the server-side in-memory response cache so the very next render
  // fetches live data instead of replaying a cached (now-stale) response.
  clearApiCache();

  // Revalidate every page in the app — covers home, category pages, etc.
  revalidatePath('/', 'layout');
  // Explicitly flush all /shop/[id] slugs, including any that were cached
  // as 404 after a deletion and now need to serve a new product.
  revalidatePath('/shop/[id]', 'page');

  return NextResponse.json({ revalidated: true, timestamp: Date.now() }, { headers: corsHeaders() });
}
