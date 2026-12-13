// The story's own JSX, with the two pictures inlined as data URLs: the story's `src` and `dark` are
// `public/` files Storybook serves and the preview page does not.
import * as React from 'react';
import { HelpScreenshot } from 'sorrel-and-salt';
import src from '../../public/help/screens/spell-builder.png';
import dark from '../../public/help/screens/spell-builder.dark.png';

export const Default = (): React.ReactElement => (
  <figure className="figure" style={{ margin: '2rem' }}>
    <HelpScreenshot
      src={src}
      dark={dark}
      alt="The spell builder over a draft, every section open"
    />
    <figcaption>The spell builder, every section open.</figcaption>
  </figure>
);
