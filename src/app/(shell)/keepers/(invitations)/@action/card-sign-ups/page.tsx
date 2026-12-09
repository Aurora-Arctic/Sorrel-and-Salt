import { ArrivalsActions } from '@/components/AdminCards/arrivals';
import { readArrivalsFilter } from '@/components/AdminCards/filter-params';
import { requireAdminSession } from '@/lib/request-session';
import { countCardArrivals } from '@/modules/identity';
import type { ArrivalsPageProps } from '../../invitation-cards/types';

// Download CSV waits while the list it would download is empty: the count is the list's own, at the filter in the address.
export default async function ArrivalsAction({ searchParams }: ArrivalsPageProps) {
  const session = await requireAdminSession();
  const filter = readArrivalsFilter(await searchParams);
  const { totalCount } = await countCardArrivals(session, filter, undefined);
  return <ArrivalsActions filter={filter} empty={totalCount === 0} />;
}
