import { NextResponse, type NextRequest } from 'next/server';
import { createAuthClient, isAdminUser } from '@/lib/supabase/auth';

/** Magic-link landing: exchange the one-time code for a session cookie, then go to the admin home. */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  if (code) {
    const supabase = await createAuthClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && isAdminUser(data.user)) return NextResponse.redirect(`${origin}/admin`);
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(`${origin}/admin/login`);
}
