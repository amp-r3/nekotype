// The strings of the profile screen (`/profile`): a chunk of their own, loaded with the screen.
export const profileEn = {
  'profile.reset.description': 'Erases learning progress stored in this browser.',

  'profile.learn.title': 'Learning',
  'profile.learn.strictness': 'learning strictness',
  'profile.learn.strictnessHint':
    'Relaxed also accepts «o» for を, a single «n» for ん and «ji», «zu» for ぢ, づ. Strict IME takes only what a Japanese input method (IME) turns into kana.',
  'profile.learn.relaxed': 'relaxed',
  'profile.learn.strictIme': 'strict IME',
  'profile.data.title': 'Data',
  'profile.data.reset': 'reset progress',
  'profile.data.resetAction': 'reset',

  'profile.account.title': 'Account',
  'profile.sync.synced': 'synced',
  'profile.sync.pending': 'pending',
  'profile.sync.offline': 'offline',
  'profile.sync.expired': 'session expired',
  'profile.sync.blocked': 'sync is paused until the next app update',
  // A guest's "you" block (design decision 191).
  'profile.guest.name': 'guest',
  'profile.guest.where': 'progress lives in this browser only',
  'profile.guest.why': 'Sign in to sync your progress across devices.',
  'profile.account.google': 'sign in with Google',
  'profile.account.github': 'sign in with GitHub',
  'profile.account.viaGoogle': 'via Google',
  'profile.account.viaGithub': 'via GitHub',
  'profile.account.noName': 'account',
  'profile.account.signInAgain': 'sign in again',
  'profile.account.signOut': 'sign out',
  'profile.account.needsConnection': 'Needs a connection.',
  'signOut.title': 'Sign out?',
  'signOut.progress': 'Some progress has not been sent yet. If you sign out now, it will be lost.',
  'signOut.cancel': 'cancel',
  'signOut.action': 'sign out',
  'signOut.busy': 'signing out…',
  'signOut.failed': 'failed to sign out. check the connection and try again.',
  'profile.account.delete': 'delete account',
  'profile.account.deleteAction': 'delete',
  'profile.account.signInToDelete': 'Sign in again to delete the account.',
  'delete.title': 'Delete account?',
  'delete.text': 'Your account and learning progress will be deleted on every device.',
  'delete.label': 'Type "delete" to confirm',
  // The word to type; compared without case and surrounding spaces.
  'delete.word': 'delete',
  'delete.cancel': 'cancel',
  'delete.action': 'delete forever',
  'delete.busy': 'deleting…',
  'delete.failed': 'failed to delete. check the connection and try again.',

  // The "another account" dialog of the sync chunk (design decision 118), shown on `/`: it
  // loads this part first.
  'account.other.title': 'Sign in to another account?',
  'account.other.text':
    'This browser holds data of another account that has not been sent. If you continue, it will be lost.',
  'account.other.cancel': 'cancel',
  'account.other.discard': 'discard and continue',

  'dialog.close': 'close',
  'reset.done': 'progress is reset',
  'reset.failed': 'failed to reset. try again.',
  'reset.title': 'Reset progress?',
  'reset.confirm': 'Learning progress in this browser will be erased. This cannot be undone.',
  'reset.action': 'reset',
  'reset.cancel': 'cancel',
} as const satisfies Record<string, string>;
