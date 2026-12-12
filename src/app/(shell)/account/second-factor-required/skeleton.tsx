import NarrowPanelPage from '@/components/NarrowPanelPage';
import Skeleton from '@/components/Skeleton';
import { SecondFactorTitle } from './title';

export const SecondFactorRequiredSkeleton = () => (
  <NarrowPanelPage as="div" align="start" title={<SecondFactorTitle />}>
    <Skeleton shape="line" count={2} quiet />
  </NarrowPanelPage>
);
