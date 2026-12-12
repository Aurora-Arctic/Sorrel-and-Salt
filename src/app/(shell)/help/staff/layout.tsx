import AdminNav from '@/components/AdminNav';
import AdminAreaLayout from '@/app/(shell)/_admin/area-layout';
import { countSupportViews } from '@/modules/support';
import { requireStaffHelpSession } from '@/lib/request-session';
import type { AdminLayoutProps } from '@/app/(shell)/_admin/types';

// Drawn in the Keepers frame, since the Keepers nav links here; its pages share this `main`, where each `/keepers` page draws its own.
export default async function StaffHelpLayout({ children }: AdminLayoutProps) {
  const session = await requireStaffHelpSession();
  // The support read refuses an account held back for a second step, so its count is left out.
  const needsStaff = session.awaitingSecondFactor
    ? undefined
    : (await countSupportViews(session, {})).needs_staff;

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
