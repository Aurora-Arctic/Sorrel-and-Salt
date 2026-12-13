'use client';

import { useEffect } from 'react';
import type { ReactElement } from 'react';
import { useAnnounce } from '../ClickFeedback/status-region';
import Skeleton from '../Skeleton';

// What a route modal holds while the page that fills it is on its way: a few blocks of
// the shared `Skeleton`, one per field. The open dialog already holds the page's one status
// region, so "Loading" is said through it and the skeleton draws no second `<output>`.
const ModalLoading = (): ReactElement => {
  const announce = useAnnounce();
  useEffect(() => {
    announce('Loading');
    return () => announce('');
  }, [announce]);
  return <Skeleton shape="block" count={4} quiet />;
};

export default ModalLoading;
