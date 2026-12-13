# UX research: choosing the kind of a record

Access date for every source: 12 December 2026. No design is recommended here.

Caveat: WebFetch returns a model-written digest of each page, not its raw text. Every quotation and figure below is secondhand through that digest. Strength labels: **NN/g** and **Baymard** = usability research with some stated evidence (mostly qualitative); **guidance** = government or platform design-system text; **standard** = W3C; **doc** = a product's own documentation; **forum** = user reports; **opinion** = no stated evidence. "my inference" marks my own reading.

## Part 1: flow types

### 1. Wizard or stepper before the form

- Recommended when: novices or infrequent tasks; later steps depend on earlier answers; users lack the knowledge to make the choices (S1). A stepper suits long forms where earlier choices change later options (S12). USWDS favours small chunks, one micro-topic at a time, with save and resume (S13).
- Warned against when: repeated use (clicking through outweighs the benefit), tasks needing comparison across steps, creative or flexible work, any order of steps, interdependent steps that force back-and-forth (S1). Mirakl: steppers are awkward for viewing or editing an existing object, so a single-page view is also needed (S12).
- Changing an earlier choice: S1 asks for "previous" buttons and a step list but does not say what happens to later steps. USWDS says to tell the person the likely impact and confirm before clearing entries (S13).
- Examples in use (S1): TurboTax, Fidelity, Mint, Expensify (NN/g observations, not product documentation).
- Strength: NN/g (qualitative, no quantified results). Source numbers: S1, S12, S13.

### 2. Chooser screen first, then one form shaped by the choice

- Recommended when: a documented example exists, not a rule. GitHub shows a chooser listing the templates, with a "Blank issue" option on it; setting `blank_issues_enabled: false` is "the recommended way to encourage contributors to use templates", and maintainers still see the blank option (S14). Templates are ordered by filename prefix (S14).
- Warned against when: no source gave a warning specific to a chooser. S1's repeat-use warning for wizards is the nearest (my inference: a chooser is a one-step wizard, so the cost of an extra screen repeats on every new record).
- Examples: GitHub issue-template chooser (S14, doc). Notion's template picker on a database item (S15, doc).
- Strength: doc only; no research found. Source numbers: S14, S15.

### 3. Menu or split button on the "new" action

- Recommended when: a split button, when one option is clearly the common default and the rest are related variants; for repeat-use desktop applications with menus under about 10 to 12 items (S3 NN/g). A plain menu button when there is no strong default (S3, S16).
- Warned against when: touchscreens, "because of the fat-finger problem", unless both parts reach 1 cm by 1 cm (S3). Persistent last-used defaults confuse mixed user groups (S3). The arrow is easy to miss; its separation must always be visible (S3 observed veteran Photoshop users failing to find it). Amex guidance suggests rethinking above eight options (S16, search digest only).
- ARIA: the menu button needs `aria-haspopup`, `aria-expanded`, Enter or Space to open and arrow keys inside; the APG page gives no "when to use" advice (S5). The APG notes a menu button has a name but no value, so its collapsed state cannot say which item was last chosen (S4).
- Examples: Notion's dropdown beside its New button lists templates (S15, doc).
- Strength: NN/g for split buttons; standard for ARIA. Source numbers: S3, S4, S5, S15, S16.

### 4. Kind picked inside the form; fields revealed or hidden in place

- Recommended when: fields are relevant only to some answers (S6 NN/g; S10 Appian; S12 Mirakl). GOV.UK: reveal a related question only when relevant, keep it simple, and put complex or multi-part follow-ups on a next page (S7).
- Warned against when: more than two disclosure levels ("designs that go beyond 2 disclosure levels typically have low usability because users often get lost") (S6). GOV.UK testing: screen-reader users handled a simple revealed question well but were confused by complex ones; reveals can fail WCAG 4.1.2 if not announced (S7). Appian says hide for conditional fields but disable (not hide) fields in a known sequential flow (S10). Mirakl: hidden content must not be reachable by keyboard or screen reader (S12). Hidden fields still submit values unless the code discards them (S11).
- Examples: GOV.UK radios with conditional reveal (S7, guidance). Native radios with a sibling field reveal need no live region (S11, practitioner source).
- Strength: NN/g and guidance with testing notes. Source numbers: S6, S7, S10, S11, S12.

### 5. Start from a template or example; duplicate an existing record

- Recommended when: Notion copies a template's properties and content into the new page, with no live link afterwards (S15, doc). A chooser can offer templates (S14).
- Warned against when: no source found.
- Duplication: could not source (Notion's duplicate page said only that content "can be duplicated ... with a couple clicks", S17).
- Strength: doc only. Source numbers: S14, S15, S17.

### 6. Start untyped and classify later; suggest from what was typed

- Recommended when: no usability research found. Product documentation shows the pattern: ServiceNow fills an empty category only above a confidence threshold (default 80), shows a banner, lets the user pick another value, and logs overrides (S18, doc, from a search digest, not opened). BMC Remedyforce marks each record automatic, suggested or blank (S18). Both are search-result digests; the pages were not opened.
- Warned against when: no source found.
- Strength: doc, not opened (S18). Treat as unsourced.

### 7. One control that is both pick-list and free text

- Recommended when: the list is long or not predefined; the person can pick a suggestion or type a custom value (S8 Carbon, search digest only). Fluent: a combobox suits very long lists; free-form submission is opt-in (S9, doc). Baymard: autocomplete suits validated inputs with many options (S19).
- Warned against when: for short or fixed lists use a dropdown or select (S9). Nord (search digest only) separates an option-committing combobox from a free-text autocomplete (S18b, not opened).
- ARIA: editable combobox may accept any value or restrict to a list; four autocomplete types; the typed text stays the value unless a suggestion is picked, in the "list with manual selection" type (S4).
- Strength: standard (ARIA), guidance (Fluent). Source numbers: S4, S9, S19.

### Other flow types the sources name

- Staged disclosure: a linear sequence of steps, good when steps barely interact (S1, S6). Same family as flow 1.
- Disabling a field instead of hiding it, with a reason, when people should know it exists (S10, S12).
- Replacing a dropdown with open text when options are many and need no validation (S19, S2b).

## Part 2: the picker control

| Control                      | Option count the sources name                                                                                                                                                                                                                               | Pictures, touch, phones                                                                                                                                                                                                                                                                            | Keyboard and screen reader                                                                                                                                                                                                                         | Source / strength                   |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Radio buttons                | Fewer than 7 (USWDS), 6 (Material), 3 (Carbon), as cited by NN/g (S2b). Qld standard: under 7; a visible list over 6 "will appear intimidating" (search digest, S20 not opened). GOV.UK gives no maximum (S7).                                              | Stack vertically on mobile (S7). Each needs a 24 by 24 CSS px target, or spacing, under WCAG 2.2 AA (S21); 1 cm physical is NN/g's touch minimum (S22). Pictures: no source found.                                                                                                                 | Group in a `fieldset` with a `legend`; screen readers vary in how they read it, so keep it short or make labels self-explanatory (S23). APG: role `radiogroup`, `radio` with `aria-checked`; one tab stop; arrows move and check (S24).            | S7, S2b guidance/NN/g; S24 standard |
| Radio cards or tiles         | Not stated. Carbon single-select tiles: whole tile clickable; radio icon visible when the feature flag is on; Tab and Enter (S25).                                                                                                                          | Carbon gives no mobile guidance for tiles (S25). Pictures: none stated.                                                                                                                                                                                                                            | Carbon: visible radio icon in the enabled state "to improve accessibility". APG radio pattern still applies if built as a radio group (my inference).                                                                                              | S25 guidance (partial)              |
| Segmented control            | Apple HIG page not opened; no source.                                                                                                                                                                                                                       | Not sourced.                                                                                                                                                                                                                                                                                       | Not sourced.                                                                                                                                                                                                                                       | Could not source                    |
| Dropdown or select           | Baymard: "generally a poor choice for offering fewer than 5 or more than 10 options", rough guide, e-commerce checkout (S19). NN/g: avoid below about 7, and above about 15 prefer a combobox (S2b). GOV.UK: "last resort in public-facing services" (S26). | GOV.UK testing: users tried to pinch-zoom select options on small devices and missed that the list scrolled (S26). NN/g: higher interaction cost on mobile (S2b). 55% of Baymard users opened an optional dropdown only to read it (S19). Pictures: native select cannot show them (my inference). | GOV.UK: users struggled to close it, typed into it, confused focus with selection (S26).                                                                                                                                                           | S19, S2b, S26                       |
| Combobox with typeahead      | Long lists (S9); about 15 or more (S2b). Baymard: autocomplete for validated, many-option inputs (S19).                                                                                                                                                     | Fluent: `inlinePopup` helps VoiceOver on iOS (S9).                                                                                                                                                                                                                                                 | APG: role `combobox`, `aria-expanded`, `aria-controls`, `aria-autocomplete`; Down Arrow opens; Enter accepts; Escape closes; focus stays on the input and `aria-activedescendant` conveys the option (S4). Select-only variant for no typing (S4). | S4 standard; S9 guidance            |
| Chips                        | Material chips page not opened; no source.                                                                                                                                                                                                                  | Not sourced.                                                                                                                                                                                                                                                                                       | Not sourced.                                                                                                                                                                                                                                       | Could not source                    |
| Menu button (for comparison) | Items under about 10 to 12 for split buttons (S3).                                                                                                                                                                                                          | See flow 3.                                                                                                                                                                                                                                                                                        | See flow 3.                                                                                                                                                                                                                                        | S3, S5                              |

Notes on the table:

- NN/g says a dropdown is "a tradeoff, not a default" and that product variants work better as buttons that show availability at a glance (S2b).
- Baymard says not to "get hung up" on an exact count (S19).
- A 10 to 14 option list sits between the radio ceiling (6 to 7) and the combobox floor (about 15) in S2b and S19. My inference: no source addresses that band directly, so the sources do not name a control for it.
- Touch: NN/g wants 1 cm by 1 cm and about 2 mm between targets, with size first and spacing second (S22). Large dense layouts risk accidental touches (S27).
- Pictures on options: no opened source gives guidance. The only adjacent evidence is NN/g's note that variant buttons, not dropdowns, work for size and colour (S2b).

## Part 3: hard cases

### Changing the kind after fields are filled in

- Jira (forum and bug reports, S28): custom fields limited to one issue type lose their values when the type changes. The Jira Server bug proposes warning users or saving values first. One report says editing the type clears out-of-scope values while Move clears them correctly. A bulk move warned that fields would be cleared. These are user reports, not Atlassian guidance. Atlassian's documentation page returned 404, not opened.
- USWDS: "If a change could affect steps already completed, tell the user about the likely impact and confirm before clearing previous entries" (S13, guidance).
- NN/g wizards article: "doesn't address downstream effects" of changing an earlier answer (S1).
- GOV.UK conditional reveal: the field is hidden; Roselli notes the hidden value still submits unless discarded (S11, practitioner source). Qualtrics forum question: the Other box should clear when another option is chosen (S29, forum, search digest).
- NN/g touch article: Undo matters more on touch devices (S27).
- Could not source: a design-system page that says to keep, hide or discard the value of a field the new type does not show.

### An "other" or "something else" option, and whether it reveals a text box

- GOV.UK: add "None of the above" or "I do not know" when valid; separate a differing option with "or" (S7).
- Reveal: GOV.UK allows a revealed question for a chosen radio, only if simple (S7). Roselli: give the revealed field its own label, keep it in the same fieldset, place it after the "Other" radio in DOM order; no live region needed; do not use it for complex logic (S11, practitioner source).
- Vendor how-tos describe the pattern as standard (search digest, not opened).
- No research found on whether revealing a box raises or lowers use of "other".

### Optional against forced choice

- NN/g defaults article: leaving all radios blank leaves people unsure whether a choice is required, and radios cannot be unset (S30). GOV.UK: also cannot return to no selection without refreshing (S7).
- NN/g form-structure article does not discuss optional fields (S31).
- Zapier: when making an input required where records exist, keep it optional with help text, or set a default, or add a new version and hide the old (S32, doc).
- Baymard: 55% of users opened an optional dropdown anyway (S19).
- Could not source: research comparing optional with required classification.

### Records that existed before the choice was added

- Zapier (S32, doc): a newly required input is a breaking change for existing records; three options, listed under "Optional against forced choice" above.
- Gainsight community idea (S33, forum): make a field mandatory with null legacy records prompting on next edit, or an admin-set default filling them. No vendor reply.
- GitLab migration guidance (search digest, not opened): backfill, then validate, then add a constraint in a later release.
- BMC Remedyforce marks records automatic, suggested or blank (S18, search digest, not opened).
- Could not source: a design-system "not set" empty state.

### Showing a default

- NN/g: preselect one radio in most cases; defaults can pressure or mislead and should be tested; evidence is anecdotal (Care.com, EDF, Dropbox) (S30).
- GOV.UK: do not preselect; preselection makes people likelier to miss a question or submit the wrong answer. For selects, preselect only for settings, not questions (S7, S26).
- The two sources disagree. my inference: they differ because GOV.UK's pages are for answers the person must think about, and NN/g's examples are for choices with a likely common answer.
- USWDS: avoid asking the same thing twice; pre-populate or carry answers forward (S34).
- Baymard: if only one option remains, preselect it or show text (S19).

## Could not source

- Segmented control and chip guidance: Apple HIG pages and the Material chips page returned only titles.
- Pictures or icons on options in any picker.
- Radio-card ARIA guidance as its own pattern (only Carbon's partial page).
- What to do with a value in a field the new kind does not show (only Jira user reports, USWDS general advice).
- Whether an "other" reveal helps or harms (no research).
- Duplicating a record as a starting point (S17 gave nothing).
- Classify-later and suggestion flows: documentation digests only, pages not opened.
- Optional against required classification: no comparative research.
- A "not set" empty state for old records.
- Atlassian split-button and Jira "change type" documentation: both 404.
- Visa Design System radio page: truncated, no content.

## Sources

Opened means the page was fetched and a digest read. Not opened means only a search-result digest.

1. Nielsen Norman Group. "Wizards: Definition and Design Recommendations." https://www.nngroup.com/articles/wizards/. Opened.
2. Nielsen Norman Group. "Progressive Disclosure." (S6) https://www.nngroup.com/articles/progressive-disclosure/. Opened. S2 = same site's wizards page cited twice; S2b = Nielsen Norman Group. "Dropdown Lists" https://www.nngroup.com/articles/dropdown-list. Opened.
3. Nielsen Norman Group. "Split Buttons." https://www.nngroup.com/articles/split-buttons/. Opened.
4. W3C WAI. "Combobox Pattern", ARIA Authoring Practices Guide. https://www.w3.org/WAI/ARIA/apg/patterns/combobox/. Opened.
5. W3C WAI. "Menu Button Pattern", APG. https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/. Opened.
6. See 2 (Progressive Disclosure).
7. GOV.UK Design System. "Radios." https://design-system.service.gov.uk/components/radios/. Opened.
8. IBM Carbon Design System. "Dropdown usage." https://carbondesignsystem.com/components/dropdown/usage/. Opened. (The combobox statement quoted from search digest only.)
9. Microsoft. "Combobox usage", Fluent 2. https://fluent2.microsoft.design/components/web/react/core/combobox/usage. Opened.
10. Appian. "Progressive Disclosure." https://docs.appian.com/suite/help/26.3/sail/ux-progressive-disclosure.html. Opened.
11. Roselli, Adrian. "Under-Engineered Dependency Questions." 2021. https://adrianroselli.com/2021/12/under-engineered-dependency-questions.html. Opened. Practitioner source.
12. Mirakl. "Progressive disclosure." https://design.mirakl.com/design/patterns/progressive-disclosure. Opened.
13. U.S. Web Design System. "Progress easily." https://designsystem.digital.gov/patterns/complete-a-complex-form/progress-easily/. Opened.
14. GitHub Docs. "Configuring issue templates for your repository." https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/configuring-issue-templates-for-your-repository. Opened.
15. Notion. "Database templates." https://www.notion.com/help/database-templates. Opened.
16. Split-button guidance from Vivid, Hightouch, ServiceNow Horizon, Vercel Geist, Maersk, American Express (one search digest). Not opened.
17. Notion. "Duplicate, delete and restore content." https://www.notion.com/help/duplicate-delete-and-restore-content. Opened; no duplication detail.
18. ServiceNow, BMC Remedyforce, SuperOffice, Solo auto-categorisation docs (one search digest). Not opened. Nord Health combobox note, same status (18b).
19. Baymard Institute. "Drop-Down Usability." https://baymard.com/blog/drop-down-usability. Opened.
20. Queensland Government. Consistent User Experience Standard, radio button checkpoints (search digest). Not opened.
21. W3C. "Understanding SC 2.5.8 Target Size (Minimum)." https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html. Opened.
22. Nielsen Norman Group. "Touch Target Size." https://www.nngroup.com/articles/touch-target-size/. Opened.
23. W3C WAI. "Grouping Controls." https://www.w3.org/WAI/tutorials/forms/grouping/. Opened.
24. W3C WAI. "Radio Group Pattern", APG. https://www.w3.org/WAI/ARIA/apg/patterns/radio/. Opened.
25. IBM Carbon. "Tile usage." https://carbondesignsystem.com/components/tile/usage/. Opened.
26. GOV.UK Design System. "Select." https://design-system.service.gov.uk/components/select/. Opened.
27. Nielsen Norman Group. "Mobile UX." https://www.nngroup.com/articles/mobile-ux/. Opened.
28. Atlassian Jira bug reports JRASERVER-40622 (opened; closed duplicate, no remedy) and search digest of related threads (not opened).
29. Qualtrics community thread on Other box (search digest). Not opened.
30. Nielsen Norman Group. "Radio Buttons: Default Selection." https://www.nngroup.com/articles/radio-buttons-default-selection/. Opened.
31. Nielsen Norman Group. "Form Design: White Space and Grouping." https://www.nngroup.com/articles/form-design-white-space/. Opened.
32. Zapier. "Required input." https://docs.zapier.com/integrations/manage/required-input. Opened.
33. Gainsight Community. Idea 14128. https://communities.gainsight.com/ideas/ability-to-make-a-field-mandatory-even-when-legacy-records-have-null-values-14128. Opened. Forum.
34. GOV.UK Design System. "Question pages." https://design-system.service.gov.uk/patterns/question-pages/. Opened.
35. W3C. "Understanding SC 4.1.3 Status Messages." https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html. Opened; no claim above relies on it.
36. Apple Human Interface Guidelines, "Pickers" and "Segmented controls"; Material Design 3 "Chips"; Visa "Radio"; Shopify Polaris. Not opened (titles only, truncated or redirected).
