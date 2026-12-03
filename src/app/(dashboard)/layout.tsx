import { getCachedUser, getCachedProfile } from '@/lib/auth';
import { Sidebar } from '@/components/Sidebar';
import { BottomNav } from '@/components/BottomNav';

import { AIChatbot } from '@/components/AIChatbot';

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [user, dbUser] = await Promise.all([
    getCachedUser(),
    getCachedProfile(),
  ]);

  const displayName = dbUser?.name ?? user?.user_metadata?.full_name ?? user?.name ?? user?.email?.split('@')[0] ?? 'Khách';
  const avatarUrl = dbUser?.avatar_url ?? user?.user_metadata?.avatar_url ?? user?.image ?? null;
  const email = user?.email ?? '';
  const role = dbUser?.role ?? 'USER';

  return (
    <>
      <Sidebar displayName={displayName} avatarUrl={avatarUrl} email={email} role={role} />
      <main className="pl-0 lg:pl-64 min-h-dvh pb-28 lg:pb-0 safe-area-top overflow-x-clip">
        <div className="mx-auto max-w-7xl p-4 sm:p-8">
          {children}
        </div>
      </main>
      <BottomNav displayName={displayName} avatarUrl={avatarUrl} email={email} role={role} />
      <AIChatbot />
    </>
  );
}

