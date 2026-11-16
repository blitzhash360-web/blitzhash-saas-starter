import type { NextRequest } from 'next/server';

/** Reject cross-site form posts (CSRF) to routes that act on the signed-in user. */
export function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  return !origin || origin === request.nextUrl.origin || origin === process.env.NEXT_PUBLIC_SITE_URL;
}
