import NarrowPanelPage from '@/components/NarrowPanelPage';
import Skeleton from '@/components/Skeleton';
import { SECOND_FACTOR_TITLE } from './head';

export const SecondFactorRequiredSkeleton = () => (
  <NarrowPanelPage as="div" title={SECOND_FACTOR_TITLE}>
    <Skeleton shape="line" count={2} quiet />
  </NarrowPanelPage>
);
