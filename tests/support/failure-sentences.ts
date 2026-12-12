// The approved sentence for each action whose request can fail with no usable answer, as the task's
// issue lists them. A component builds its sentence with `notDone`; a test reads the expected words
// from here, so a reworded sentence changes one line in the tests.

export const NOT_DONE = {
  // Account and sign-in
  passkeyListAfterAdd: 'The passkey was added, but the list was not loaded. Reload the page.',
  passkeyRenamed: 'The passkey was not renamed. Try again.',
  passkeyRemoved: 'The passkey was not removed. Try again.',
  signInMethodRemoved: 'The sign-in method was not removed. Try again.',
  signedOut: 'You were not signed out. Try again.',
  termsAgreed: 'Your agreement was not recorded. Try again.',
  emailChanged: 'The email address was not changed. Try again.',
  passwordSet: 'The password was not set. Try again.',
  nameSaved: 'The name was not saved. Try again.',

  // Covens, members and invitations
  covenCreated: 'The coven was not created. Try again.',
  covenRenamed: 'The coven was not renamed. Try again.',
  covenDeleted: 'The coven was not deleted. Try again.',
  covenLeft: 'You did not leave the coven. Try again.',
  successorMade: 'The member was not made a Steward. Try again.',
  leftAfterSuccessor: (name: string) =>
    `${name} is now a Steward, but you did not leave the coven. Try again.`,
  roleChanged: 'The role was not changed. Try again.',
  memberRemoved: 'The member was not removed. Try again.',
  invitationSent: 'The invitation was not sent. Try again.',
  invitationAccepted: 'The invitation was not accepted. Try again.',
  invitationDeclined: 'The invitation was not declined. Try again.',
  invitationRevoked: 'The invitation was not revoked. Try again.',
  invitationRemoved: 'The invitation was not removed. Try again.',

  // Ingredients and the Compendium
  ingredientAdded: 'The ingredient was not added. Try again.',
  annotationSaved: 'The annotation was not saved. Try again.',
  ingredientRemoved: 'The ingredient was not removed. Try again.',
  ingredientMadeOurs: "The ingredient was not made your coven's own. Try again.",
  ingredientDeleted: 'The ingredient was not deleted. Try again.',
  ingredientSaved: 'The ingredient was not saved. Try again.',
  reviewMarkAfterSave: 'The ingredient was saved, but the review mark was not. Try again.',
  reviewMarkSaved: 'The review mark was not saved. Try again.',
  folkNamePromoted: 'The folk name was not made the display name. Try again.',
  referenceSaved: 'The reference was not saved. Try again.',
  ingredientLoaded: 'The ingredient was not loaded. Try again.',
  stockSaved: 'The stock was not saved. Try again.',
  entryShown: 'The entry was not shown. Try again.',
  entryHidden: 'The entry was not hidden. Try again.',

  // Grimoire
  spellSaved: 'The spell was not saved. Try again.',
  spellDuplicated: 'The spell was not duplicated. Try again.',
  spellDeleted: 'The spell was not deleted. Try again.',
  workingFormLoaded: 'The form was not loaded. Close this and open it again.',
  stockPreviewLoaded: 'The stock preview was not loaded. Go back, then try again.',
  workingSaved: 'The working was not saved. Try again.',
  workingDeleted: 'The working was not deleted. Try again.',

  // Support
  supportFormLoaded: 'The support form was not loaded. Close this and open it again.',
  requestSent: 'The request was not sent. Try again.',
  replySent: 'The reply was not sent. Try again.',
  noteAdded: 'The note was not added. Try again.',
  requestResolved: 'The request was not resolved. Try again.',
  issueLinkSaved: 'The issue link was not saved. Try again.',
  requestAssigned: 'The request was not assigned. Try again.',
  requestVisibilityChanged: "The request's visibility was not changed. Try again.",
  requestLoaded: 'The request was not loaded. Try again.',

  // Keepers and Curators
  cardsMinted: 'The cards were not minted. Try again.',
  batchRevoked: 'The batch was not revoked. Try again.',
  attemptsLoaded: 'The attempts were not loaded. Reload the page.',
  csvDownloaded: 'The CSV was not downloaded. Try again.',
  draftPublished: 'The draft was not published. Try again.',
  publishedRestored: 'The published version was not restored. Try again.',
  draftSaved: 'The draft was not saved. Try again.',
  mailingResumed: 'The mailing was not resumed. Try again.',
  emailSent: 'The email was not sent. Try again.',
  accessPaused: 'The access was not paused. Try again.',
  pauseLifted: 'The pause was not lifted. Try again.',
  creationApproved: 'Coven creation was not approved. Try again.',
  creationRevoked: 'Coven creation was not revoked. Try again.',
  keeperChangesPaused: 'Keeper changes were not paused. Try again.',
  keeperChangesResumed: 'Keeper changes were not resumed. Try again.',
  impersonationStarted: 'The impersonation was not started. Try again.',
  articleSaved: 'The article was not saved. Try again.',
  articleDeleted: 'The article was not deleted. Try again.',
  articleShown: 'The article was not shown. Try again.',
  articleHidden: 'The article was not hidden. Try again.',
  groupSaved: 'The group was not saved. Try again.',
  /** One per grouped-value kind, by the noun its page shows. */
  groupedValueSaved: {
    category: 'The category was not saved. Try again.',
    form: 'The form was not saved. Try again.',
    deity: 'The deity was not saved. Try again.',
    celestialBody: 'The celestial body was not saved. Try again.',
    zodiacSign: 'The zodiac sign was not saved. Try again.',
  },
  groupedValueDeleted: {
    category: 'The category was not deleted. Try again.',
    form: 'The form was not deleted. Try again.',
    deity: 'The deity was not deleted. Try again.',
    celestialBody: 'The celestial body was not deleted. Try again.',
    zodiacSign: 'The zodiac sign was not deleted. Try again.',
  },
} as const;
