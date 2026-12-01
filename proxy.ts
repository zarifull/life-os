import { createServerClient } from '@supabase/ssr'
import createIntlMiddleware from 'next-intl/middleware'
import { NextResponse, type NextRequest } from 'next/server'

const intlMiddleware = createIntlMiddleware({
  locales: ['en', 'kg', 'ru'],
  defaultLocale: 'en',
  localePrefix: 'always'
});

export async function proxy(request: NextRequest) {
  let response = intlMiddleware(request);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const segments = pathname.split('/');
  const locale = ['en', 'kg', 'ru'].includes(segments[1]) ? segments[1] : 'en';
  const pathWithoutLocale = '/' + segments.slice(2).join('/');

  const protectedPrefixes = ['/dashboard', '/vision', '/settings'];
  const authPrefixes = ['/login', '/register', '/reset-password'];

  const isDashboardRoute = protectedPrefixes.some(
    (prefix) => pathWithoutLocale === prefix || pathWithoutLocale.startsWith(`${prefix}/`)
  );
  const isAuthRoute = authPrefixes.some(
    (prefix) => pathWithoutLocale === prefix || pathWithoutLocale.startsWith(`${prefix}/`)
  );

  if (!user && isDashboardRoute) {
    const loginUrl = new URL(`/${locale}/login`, request.url);
    const requestedPath = `${pathname}${request.nextUrl.search}`;

    if (requestedPath.startsWith('/')) {
      loginUrl.searchParams.set('redirectTo', requestedPath);
    }

    const redirectResponse = NextResponse.redirect(loginUrl);

    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  }

  const hasResetCode = request.nextUrl.searchParams.has('code');

  if (user && isAuthRoute && !hasResetCode) {
    const url = new URL(`/${locale}/dashboard`, request.url);
    const redirectResponse = NextResponse.redirect(url);

    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  }

  return response;
}

export default proxy;

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|icon.png|apple-touch-icon.png|.*\\..*).*)']
};