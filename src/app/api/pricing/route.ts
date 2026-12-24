import { NextResponse } from 'next/server';
import { fetchPricingFromSheets, isGoogleOAuthConfigured } from '@/lib/google';
import { isEmailConfigured } from '@/lib/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const { config, source, warning } = await fetchPricingFromSheets();

  return NextResponse.json({
    pricing: config,
    source,
    warning,
    driveConfigured: isGoogleOAuthConfigured(),
    emailConfigured: isEmailConfigured(),
  });
}
