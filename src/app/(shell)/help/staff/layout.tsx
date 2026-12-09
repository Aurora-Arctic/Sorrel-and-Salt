import AdminNav from '@/components/AdminNav';
import AdminAreaLayout from '@/app/(shell)/_admin/area-layout';
import { countSupportViews } from '@/modules/support';
import { requireCuratorSession } from '@/lib/request-session';
import type { AdminLayoutProps } from '@/app/(shell)/_admin/types';

// Drawn in the Keepers frame, since the Keepers nav links here; its pages share this `main`, where each `/keepers` page draws its own.
export default async function StaffHelpLayout({ children }: AdminLayoutProps) {
  const session = await requireCuratorSession();
  const { needs_staff: needsStaff } = await countSupportViews(session, {});

  return (
    <AdminAreaLayout
      name="Keepers"
      href="/keepers"
      nav={<AdminNav managesPeople={session.role === 'admin'} needsStaff={needsStaff} />}
    >
      <main>{children}</main>
    </AdminAreaLayout>
  );
}
