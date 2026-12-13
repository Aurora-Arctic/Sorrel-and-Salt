import type { ReactElement } from 'react';
import PageFrame from '../PageFrame';
import PageHeader from '../PageHeader';
import type { NarrowPanelPageProps } from './types';
import { cx } from '@/lib/class-names';

// A page and its skeleton both draw it, so the skeleton's heading lands where the page's does.
const NarrowPanelPage = ({
  as,
  frameClassName,
  contextRow,
  title,
  lede,
  className,
  back,
  align,
  children,
}: NarrowPanelPageProps): ReactElement => (
  <>
    {contextRow}
    <PageFrame as={as} narrow className={frameClassName}>
      <div
        className={cx(
          'page-frame__section panel narrow-panel-page',
          align === 'start' && 'narrow-panel-page--start',
          className,
        )}
      >
        {back && <p className="narrow-panel-page__back">{back}</p>}
        <PageHeader
          className="card-page-header"
          headingClassName="auth-title"
          title={title}
          lede={lede}
        />
        {children}
      </div>
    </PageFrame>
  </>
);

export default NarrowPanelPage;
