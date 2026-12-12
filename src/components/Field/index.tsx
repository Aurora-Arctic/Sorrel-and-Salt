// One field's shell: label, required mark, hint tip, note, control and error, wired by id. It knows
// no form library, so react-hook-form fields and plain-state controls share it
// (claude-docs/components/field.md).

export { FieldError, FieldShell, Required } from './shell';
export { CharacterCount } from './character-count';
export { describedByWithCount } from './text-control';
export { fieldDescription } from './description';
export { TextField, WatchedCount } from './text-field';
export { PlainTextField } from './plain-text-field';
export { EmailField } from './email-field';
export { CodeField } from './code-field';
export { DateFieldShell, PlainDateField } from './plain-date-field';
export { SelectField } from './select-field';
export { PlainSelectField } from './plain-select-field';
export { RadioGroupField } from './radio-group-field';
export { SwitchField } from './switch-field';
export { VisibilitySwitch } from './visibility-switch';
export { SearchField } from './search-field';
export { SearchCutProvider, useSearchCutNote } from './search-cut';
export { SuggestField } from './suggest-field';
export { FilterSelectField } from './filter-select-field';
export { errorShown, useField } from './use-field';
export { EditedFieldsContext, useEditedFields, useEditedFieldsContext } from './edited-fields';
export { usePointerHeld, useSettledWhilePressed } from './pointer-held';
export { FormActions } from './form-actions';
export { FormErrorSummary } from './form-error-summary';
export { ReasonField, useReasonNote } from './reason-field';
export { usePlainProblems } from './use-plain-problems';
export type { PlainProblems } from './types';
export { useFormHistory } from './use-form-history';
export { useEntityForm } from './use-entity-form';
export { FormHistoryContext, useFormHistoryContext } from './form-history-context';
export { FormHistoryButtons } from './form-history-buttons';
export type { FormHistory } from './types';
