import { HelpArticleSkeleton } from '@/components/HelpArticleView/skeleton';
import { HelpIndexSkeleton } from '@/components/HelpIndex/skeleton';

// The staff help pages stand in the Keepers frame, whose body draws these skeletons.
export const StaffHelpSkeleton = () => <HelpIndexSkeleton heading="Staff Help" back="Keepers" />;
export const StaffHelpArticleSkeleton = () => <HelpArticleSkeleton heading="Staff Help" />;
export const StaffHelpSubPageSkeleton = () => <HelpArticleSkeleton heading="Staff Help" parent />;
