// The design sync's library entry: one explicit list of everything the sync's bundle
// (window.SorrelAndSalt) exposes. It replaces a script that wrote `export *` lines
// into dist/ after the build, because `export *` drops, without a word, a name that two
// modules both export, so a story found `undefined` (StockIcon, IconTip's glyph and
// StockBadge's component). Here a repeated name is a TypeScript error (TS2300, TS2308), and
// the `index` entry in .design-sync/vite.config.ts builds it with the components so they
// share chunks. A new component needs a line here (.design-sync/NOTES.md, "Re-sync risks").
// Value exports are named so a clash cannot hide; `export type *` carries the types.
export { default as AccountMenu } from '../src/components/AccountMenu';
export type * from '../src/components/AccountMenu';
export { default as AddIcon, ADDED_HOLD_MS } from '../src/components/AddIcon';
export type * from '../src/components/AddIcon';
export { default as AdminInvitations, InviteAdmin } from '../src/components/AdminInvitations';
export type * from '../src/components/AdminInvitations';
export { default as AdminNav, AdminContents } from '../src/components/AdminNav';
export type * from '../src/components/AdminNav';
export { default as AppShell } from '../src/components/AppShell';
export type * from '../src/components/AppShell';
export { default as Backdrop } from '../src/components/Backdrop';
export type * from '../src/components/Backdrop';
export { default as BusyButton } from '../src/components/BusyButton';
export type * from '../src/components/BusyButton';
export { default as CardDensitySwitch } from '../src/components/CardDensitySwitch';
export { default as CategoryChips, CATEGORY_CHIP_LIMIT } from '../src/components/CategoryChips';
export type * from '../src/components/CategoryChips';
export { default as CategoryPicker } from '../src/components/CategoryPicker';
export type * from '../src/components/CategoryPicker';
export { default as ChipColorField } from '../src/components/ChipColorField';
export type * from '../src/components/ChipColorField';
export { useClickFeedback } from '../src/components/ClickFeedback';
export type * from '../src/components/ClickFeedback';
export {
  default as Combobox,
  ComboboxEntry,
  ComboboxMultiSelect,
  ComboboxSelect,
} from '../src/components/Combobox';
export { ComboboxSortableEntries } from '../src/components/Combobox/sortable';
export type * from '../src/components/Combobox';
export { default as CompendiumCards } from '../src/components/CompendiumCards';
export type * from '../src/components/CompendiumCards';
export { default as CompendiumList } from '../src/components/CompendiumList';
export type * from '../src/components/CompendiumList';
export { default as ContextRow } from '../src/components/ContextRow';
export type * from '../src/components/ContextRow';
export { default as CovenCards } from '../src/components/CovenCards';
export type * from '../src/components/CovenCards';
export { default as CovenNav } from '../src/components/CovenNav';
export type * from '../src/components/CovenNav';
export { default as CovenSwitchTargets } from '../src/components/CovenSwitchTargets';
export type * from '../src/components/CovenSwitchTargets';
export { default as CreateWorkspaceForm } from '../src/components/CreateWorkspaceForm';
export type * from '../src/components/CreateWorkspaceForm';
export { default as CupboardEntryForm } from '../src/components/CupboardEntryForm';
export type * from '../src/components/CupboardEntryForm';
export { default as DataTable, GroupChip, updatedColumn } from '../src/components/DataTable';
export type * from '../src/components/DataTable';
export { default as DeleteWorkspaceButton } from '../src/components/DeleteWorkspaceButton';
export type * from '../src/components/DeleteWorkspaceButton';
export {
  default as EmailForm,
  CHANGE_STATUS,
  NO_EMAIL_STATUS,
  RESEND_DELAY_SECONDS,
  UNVERIFIED_STATUS,
  VERIFIED_STATUS,
} from '../src/components/EmailForm';
export type * from '../src/components/EmailForm';
export { default as EntryMarks, RecencyMark } from '../src/components/EntryMarks';
export type * from '../src/components/EntryMarks';
export { default as ErrorPage } from '../src/components/ErrorPage';
export type * from '../src/components/ErrorPage';
export { default as FacetCombobox } from '../src/components/FacetCombobox';
export type * from '../src/components/FacetCombobox';
export { default as FacetPanel, WIDE } from '../src/components/FacetPanel';
export type * from '../src/components/FacetPanel';
export {
  EditedFieldsContext,
  FieldError,
  FieldShell,
  FilterSelectField,
  FormActions,
  FormHistoryButtons,
  FormHistoryContext,
  RadioGroupField,
  ReasonField,
  Required,
  SearchField,
  SelectField,
  SwitchField,
  TextField,
  errorShown,
  fieldDescription,
  useEditedFields,
  useEditedFieldsContext,
  useField,
  useFormHistory,
  useFormHistoryContext,
  usePointerHeld,
  useSettledWhilePressed,
} from '../src/components/Field';
export type * from '../src/components/Field';
export { default as FilterForm, useApplyFilter } from '../src/components/FilterForm';
export type * from '../src/components/FilterForm';
export { default as FormIcon, SPOON } from '../src/components/FormIcon';
export type * from '../src/components/FormIcon';
export { default as GroupForm } from '../src/components/GroupForm';
export type * from '../src/components/GroupForm';
export { default as GroupList } from '../src/components/GroupList';
export type * from '../src/components/GroupList';
export { default as GroupedValueForm } from '../src/components/GroupedValueForm';
export type * from '../src/components/GroupedValueForm';
export { default as GroupedValueList } from '../src/components/GroupedValueList';
export type * from '../src/components/GroupedValueList';
export {
  default as IconTip,
  AnnotateButton,
  AnnotateIcon,
  AnnotateLink,
  BinButton,
  BinIcon,
  BookIcon,
  CauldronIcon,
  CheckIcon,
  ChevronIcon,
  CloseIcon,
  CompendiumEditLink,
  CompleteIcon,
  CopyIcon,
  CrossIcon,
  DotsIcon,
  EditButton,
  EditLink,
  IconButton,
  KeyIcon,
  LiddedEyeIcon,
  LinkIcon,
  MoreMenu,
  MysticEyeIcon,
  PencilIcon,
  PlusIcon,
  PreviewButton,
  PreviewIcon,
  PrintIcon,
  QuickLookButton,
  QuickLookLink,
  RecordButton,
  RedoIcon,
  SigilIcon,
  UndoIcon,
} from '../src/components/IconTip';
export type * from '../src/components/IconTip';
export { default as ImpersonationBanner } from '../src/components/ImpersonationBanner';
export type * from '../src/components/ImpersonationBanner';
export { default as InfoTip } from '../src/components/InfoTip';
export type * from '../src/components/InfoTip';
export { default as IngredientCard } from '../src/components/IngredientCard';
export type * from '../src/components/IngredientCard';
export { default as IngredientCardList } from '../src/components/IngredientCardList';
export type * from '../src/components/IngredientCardList';
export { default as IngredientEntry } from '../src/components/IngredientEntry';
export type * from '../src/components/IngredientEntry';
export { default as IngredientForm } from '../src/components/IngredientForm';
export type * from '../src/components/IngredientForm';
export {
  default as IngredientSearch,
  IngredientSearchForm,
  useSearchText,
} from '../src/components/IngredientSearch';
export type * from '../src/components/IngredientSearch';
export { default as InvitationAcceptance } from '../src/components/InvitationAcceptance';
export type * from '../src/components/InvitationAcceptance';
export { default as InviteDialog } from '../src/components/InviteDialog';
export type * from '../src/components/InviteDialog';
export { default as JarLines } from '../src/components/JarLines';
export type * from '../src/components/JarLines';
export {
  default as JarShelf,
  JarDrawing,
  pickJarShape,
  ONE_OFF_HELD,
  BANDS_FULL,
} from '../src/components/JarShelf';
export type * from '../src/components/JarShelf';
export { default as LastEdit } from '../src/components/LastEdit';
export type * from '../src/components/LastEdit';
export { default as LeaveWorkspaceButton } from '../src/components/LeaveWorkspaceButton';
export type * from '../src/components/LeaveWorkspaceButton';
export { default as LinkHint, LinkIconHint } from '../src/components/LinkHint';
export type * from '../src/components/LinkHint';
export {
  default as ListFrame,
  ListBody,
  ListNavigationContext,
  useListNavigation,
} from '../src/components/ListFrame';
export type * from '../src/components/ListFrame';
export { default as MemberList } from '../src/components/MemberList';
export type * from '../src/components/MemberList';
export { default as MenuButton } from '../src/components/MenuButton';
export type * from '../src/components/MenuButton';
export {
  default as Modal,
  ConfirmOverlay,
  ConfirmQuestion,
  DiscardQuestion,
  HeaderNoteContext,
  HeaderSlotContext,
  ModalButton,
  ModalLink,
  OpenModalLink,
  RouteModal,
  RouteModalProvider,
  UNSAVED_CHANGES_LOST,
  useDiscardGuard,
  useModalHeaderNote,
  useModalHeaderSlot,
  useOpenModalClick,
} from '../src/components/Modal';
export type * from '../src/components/Modal';
export { default as NameForm } from '../src/components/NameForm';
export type * from '../src/components/NameForm';
export { default as NotAuthorized } from '../src/components/NotAuthorized';
export type * from '../src/components/NotAuthorized';
export { default as Notice } from '../src/components/Notice';
export type * from '../src/components/Notice';
export { default as PageHeader } from '../src/components/PageHeader';
export type * from '../src/components/PageHeader';
export { default as PageColumn } from '../src/components/PageColumn';
export type * from '../src/components/PageColumn';
export { default as PageFrame } from '../src/components/PageFrame';
export type * from '../src/components/PageFrame';
export { default as PageWithNav } from '../src/components/PageWithNav';
export type * from '../src/components/PageWithNav';
export { default as PageNav } from '../src/components/PageNav';
export type * from '../src/components/PageNav';
export { default as Pager } from '../src/components/Pager';
export type * from '../src/components/Pager';
export { default as PendingInvitations } from '../src/components/PendingInvitations';
export type * from '../src/components/PendingInvitations';
export { default as PrivilegeLedger } from '../src/components/PrivilegeLedger';
export type * from '../src/components/PrivilegeLedger';
export { default as ProviderMark } from '../src/components/ProviderMark';
export type * from '../src/components/ProviderMark';
export { default as PublicFrame } from '../src/components/PublicFrame';
export type * from '../src/components/PublicFrame';
export { default as ReceivedInvitations } from '../src/components/ReceivedInvitations';
export type * from '../src/components/ReceivedInvitations';
export {
  default as SafetyNote,
  CautionMark,
  SafetyMark,
  SafetyNoteWithDisclaimer,
  ToxicMark,
} from '../src/components/SafetyNote';
export type * from '../src/components/SafetyNote';
export { default as SearchSentence } from '../src/components/SearchSentence';
export type * from '../src/components/SearchSentence';
export { default as SectionBody } from '../src/components/SectionBody';
export type * from '../src/components/SectionBody';
export { default as SectionNav } from '../src/components/SectionNav';
export type * from '../src/components/SectionNav';
export { default as SignInMethods } from '../src/components/SignInMethods';
export type * from '../src/components/SignInMethods';
export { default as SignInPanel } from '../src/components/SignInPanel';
export type * from '../src/components/SignInPanel';
export { default as Skeleton } from '../src/components/Skeleton';
export type * from '../src/components/Skeleton';
export {
  SkeletonCover,
  SkeletonOverlay,
  heldPage,
  skeletonFadeHost,
  useLeavingSkeleton,
} from '../src/components/SkeletonFade';
export type * from '../src/components/SkeletonFade';
export { default as Spinner } from '../src/components/Spinner';
export type * from '../src/components/Spinner';
export { StockBadge, StockIcon, StockTip, stockState } from '../src/components/StockBadge';
export type * from '../src/components/StockBadge';
export {
  default as StockDialog,
  StockDialogModal,
  StockJarButton,
} from '../src/components/StockDialog';
export type * from '../src/components/StockDialog';
export {
  default as StockFields,
  EMPTY_STOCK,
  UNIT_OPTIONS,
  stockAmountsOf,
  stockFormValues,
  unitLabel,
} from '../src/components/StockFields';
export type * from '../src/components/StockFields';
export { default as TabbedPage } from '../src/components/TabbedPage';
export type * from '../src/components/TabbedPage';
export { default as ThemeToggle, applyTheme } from '../src/components/ThemeToggle';
export { default as UserDetail } from '../src/components/UserDetail';
export type * from '../src/components/UserDetail';
export { default as UserList, PauseControl } from '../src/components/UserList';
export type * from '../src/components/UserList';
export { default as Welcome } from '../src/components/Welcome';
export type * from '../src/components/Welcome';
export { default as WorkspaceSwitcher } from '../src/components/WorkspaceSwitcher';
export type * from '../src/components/WorkspaceSwitcher';
export type * from '../scripts/library-tokens';

// IconTip's glyph and StockBadge's component are both called StockIcon. The library carries
// StockBadge's, because a story-side module (SpellRecipe's aside) reaches it through the
// library; IconTip's story imports the glyph from its own file, so it needs no library name.

export * from './context-modules';
export { default as __providers } from '../src/app/providers';

// The grimoire: the spell list, card, builder, recipe, workings and the parts they share.
export {
  CollapsibleSection,
  FoldAll,
  FoldFlag,
  useFoldIds,
} from '../src/components/CollapsibleSection';
export type * from '../src/components/CollapsibleSection';
export { default as DateField } from '../src/components/DateField';
export type * from '../src/components/DateField';
export { default as GrimoireList } from '../src/components/GrimoireList';
export type * from '../src/components/GrimoireList';
export { default as JarLine } from '../src/components/JarLine';
export type * from '../src/components/JarLine';
export { default as MoonPhaseIcon } from '../src/components/MoonPhaseIcon';
export type * from '../src/components/MoonPhaseIcon';
export {
  default as RecordWorking,
  RecordWorkingDialog,
  CompleteWorkingAction,
} from '../src/components/RecordWorking';
export type * from '../src/components/RecordWorking';
export { default as SaveStatus, BURST_GAP_MS, RecoveryNotice } from '../src/components/SaveStatus';
export type * from '../src/components/SaveStatus';
export { default as SpellBuilder } from '../src/components/SpellBuilder';
export type * from '../src/components/SpellBuilder';
export {
  default as SpellCard,
  SpellCardFilters,
  SPELL_LOOK_PLACE,
} from '../src/components/SpellCard';
export { UNTITLED_SPELL } from '../src/components/SpellCard/untitled';
export type * from '../src/components/SpellCard';
export { default as SpellMarks } from '../src/components/SpellMarks';
export type * from '../src/components/SpellMarks';
export { default as SpellPreview } from '../src/components/SpellPreview';
export type * from '../src/components/SpellPreview';
export { default as SpellRecipe } from '../src/components/SpellRecipe';
export type * from '../src/components/SpellRecipe';
export { default as SpellWorkings } from '../src/components/SpellWorkings';
export type * from '../src/components/SpellWorkings';
export { default as StepRow, amountOf } from '../src/components/StepRow';
export type * from '../src/components/StepRow';

// Components added for the artifact sync: the help pages, support, account, documents and the
// small shared parts. CovenFacts, CovenSwitchTargets and HashTarget draw nothing and have no story.
// HelpWidget's own index builds a map holding two server widgets that read server-only modules,
// so only its two client widgets are listed, by their own names.
export { default as UnitConverter } from '../src/components/HelpWidget/unit-converter';
export { default as AutosaveStatusWidget } from '../src/components/HelpWidget/autosave-status';
export type * from '../src/components/HelpWidget/types';
export { default as AboutCards } from '../src/components/AboutCards';
export type * from '../src/components/AboutCards';
export { default as AboutPillars } from '../src/components/AboutPillars';
export type * from '../src/components/AboutPillars';
export { default as AboutRoles } from '../src/components/AboutRoles';
export type * from '../src/components/AboutRoles';
export { default as AccessCards } from '../src/components/AccessCards';
export type * from '../src/components/AccessCards';
export { default as ActionFace, ButtonFace } from '../src/components/ActionFace';
export type * from '../src/components/ActionFace';
export { default as AdminCards, MintCards } from '../src/components/AdminCards';
export type * from '../src/components/AdminCards';
export { BackTo } from '../src/components/BackLink';
export type * from '../src/components/BackLink';
export { default as BusinessCards } from '../src/components/BusinessCards';
export type * from '../src/components/BusinessCards';
export { default as CloseButton } from '../src/components/CloseButton';
export type * from '../src/components/CloseButton';
export { default as CompendiumEntryForm } from '../src/components/CompendiumEntryForm';
export type * from '../src/components/CompendiumEntryForm';
export { default as ConfirmDialog } from '../src/components/ConfirmDialog';
export type * from '../src/components/ConfirmDialog';
export { default as ConfirmEmailLink } from '../src/components/ConfirmEmailLink';
export type * from '../src/components/ConfirmEmailLink';
export { default as ConfirmedAction } from '../src/components/ConfirmedAction';
export type * from '../src/components/ConfirmedAction';
export { CovenFactsProvider, useCovenFactsOfDestination } from '../src/components/CovenFacts';
export type * from '../src/components/CovenFacts';
export { default as CovenHome } from '../src/components/CovenHome';
export type * from '../src/components/CovenHome';
export { default as DateRangeField } from '../src/components/DateRangeField';
export type * from '../src/components/DateRangeField';
export { default as Day } from '../src/components/Day';
export type * from '../src/components/Day';
export { default as DemoNotice } from '../src/components/DemoNotice';
export type * from '../src/components/DemoNotice';
export { default as DisclaimerNotice } from '../src/components/DisclaimerNotice';
export type * from '../src/components/DisclaimerNotice';
export { default as DocumentEditor } from '../src/components/DocumentEditor';
export type * from '../src/components/DocumentEditor';
export { default as DocumentMailingPanel } from '../src/components/DocumentMailingPanel';
export type * from '../src/components/DocumentMailingPanel';
export { default as DocumentPage } from '../src/components/DocumentPage';
export type * from '../src/components/DocumentPage';
export { default as EmptyMark } from '../src/components/EmptyMark';
export type * from '../src/components/EmptyMark';
export { default as EmptyState } from '../src/components/EmptyState';
export type * from '../src/components/EmptyState';
export { NotFoundScreen, ErrorScreen } from '../src/components/ErrorScreens';
export type * from '../src/components/ErrorScreens';
export {
  default as ForgotPasswordForm,
  GENERIC_RESET_REQUEST_ERROR,
} from '../src/components/ForgotPasswordForm';
export type * from '../src/components/ForgotPasswordForm';
export { default as GripHandle } from '../src/components/GripHandle';
export type * from '../src/components/GripHandle';
export { default as HashTarget } from '../src/components/HashTarget';
export type * from '../src/components/HashTarget';
export { default as HelpArticleForm, NewHelpArticleForm } from '../src/components/HelpArticleForm';
export type * from '../src/components/HelpArticleForm';
export { default as HelpArticleView } from '../src/components/HelpArticleView';
export type * from '../src/components/HelpArticleView';
export {
  HelpArticleTitle,
  HelpFrame,
  HelpHeading,
  HelpPageHead,
  WhenHelpFramed,
} from '../src/components/HelpChrome';
export type * from '../src/components/HelpChrome';
export { default as HelpFront } from '../src/components/HelpFront';
export type * from '../src/components/HelpFront';
export { default as HelpGlossary } from '../src/components/HelpGlossary';
export type * from '../src/components/HelpGlossary';
export { default as HelpIndex } from '../src/components/HelpIndex';
export type * from '../src/components/HelpIndex';
export { default as HelpOutline, AudienceBadge } from '../src/components/HelpOutline';
export type * from '../src/components/HelpOutline';
export { default as HelpScreenshot } from '../src/components/HelpScreenshot';
export type * from '../src/components/HelpScreenshot';
export { default as HelpSearchForm } from '../src/components/HelpSearchForm';
export type * from '../src/components/HelpSearchForm';
export { default as HelpSearchResults } from '../src/components/HelpSearchResults';
export type * from '../src/components/HelpSearchResults';
export { default as HelpTerm } from '../src/components/HelpTerm';
export type * from '../src/components/HelpTerm';
export { default as LocalTime } from '../src/components/LocalTime';
export type * from '../src/components/LocalTime';
export { default as MemberDetail } from '../src/components/MemberDetail';
export type * from '../src/components/MemberDetail';
export { default as NarrowPanelPage } from '../src/components/NarrowPanelPage';
export type * from '../src/components/NarrowPanelPage';
export { default as PanelSection } from '../src/components/PanelSection';
export type * from '../src/components/PanelSection';
export { default as Passkeys, ADD_FAILED } from '../src/components/Passkeys';
export type * from '../src/components/Passkeys';
export { default as PasswordField } from '../src/components/PasswordField';
export type * from '../src/components/PasswordField';
export {
  default as PasswordSection,
  WRONG_CURRENT_PASSWORD,
  GENERIC_CHANGE_ERROR,
} from '../src/components/PasswordSection';
export type * from '../src/components/PasswordSection';
export { default as QrCode } from '../src/components/QrCode';
export type * from '../src/components/QrCode';
export { default as RenameWorkspaceForm } from '../src/components/RenameWorkspaceForm';
export type * from '../src/components/RenameWorkspaceForm';
export { ReorderMode, ReorderToggle } from '../src/components/ReorderMode';
export type * from '../src/components/ReorderMode';
export { default as ReportThis } from '../src/components/ReportThis';
export type * from '../src/components/ReportThis';
export {
  default as ResetPasswordForm,
  GENERIC_RESET_ERROR,
} from '../src/components/ResetPasswordForm';
export type * from '../src/components/ResetPasswordForm';
export {
  default as RichTextEditor,
  useRichTextEditor,
  markdownOf,
} from '../src/components/RichTextEditor';
export type * from '../src/components/RichTextEditor';
export { default as RoleTip } from '../src/components/RoleTip';
export type * from '../src/components/RoleTip';
export { default as ShownSwitch } from '../src/components/ShownSwitch';
export type * from '../src/components/ShownSwitch';
export { default as SignInDialog } from '../src/components/SignInDialog';
export type * from '../src/components/SignInDialog';
export { default as SignedOutSupportForm } from '../src/components/SignedOutSupportForm';
export type * from '../src/components/SignedOutSupportForm';
export { default as SiteFooter } from '../src/components/SiteFooter';
export type * from '../src/components/SiteFooter';
export { framed, SkeletonContextRow } from '../src/components/SkeletonFrame';
export type * from '../src/components/SkeletonFrame';
export { default as SourcingScore } from '../src/components/SourcingScore';
export type * from '../src/components/SourcingScore';
export { default as SupportDialog } from '../src/components/SupportDialog';
export type * from '../src/components/SupportDialog';
export { default as SupportForm } from '../src/components/SupportForm';
export type * from '../src/components/SupportForm';
export { default as SupportLink } from '../src/components/SupportLink';
export type * from '../src/components/SupportLink';
export { default as SupportList } from '../src/components/SupportList';
export type * from '../src/components/SupportList';
export { default as SupportPanel } from '../src/components/SupportPanel';
export type * from '../src/components/SupportPanel';
export { default as SupportRequestByLink } from '../src/components/SupportRequestByLink';
export type * from '../src/components/SupportRequestByLink';
export { default as SupportRequests } from '../src/components/SupportRequests';
export type * from '../src/components/SupportRequests';
export { default as SupportSenderRequest } from '../src/components/SupportSenderRequest';
export type * from '../src/components/SupportSenderRequest';
export { default as SupportViewReplyForm } from '../src/components/SupportViewReplyForm';
export type * from '../src/components/SupportViewReplyForm';
export { default as TableFrame } from '../src/components/TableFrame';
export type * from '../src/components/TableFrame';
export { default as TermsAgreement } from '../src/components/TermsAgreement';
export type * from '../src/components/TermsAgreement';
