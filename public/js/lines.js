// The app's fixed UI text, in English. An era's `lines` (server/personas.js) can word any
// of these its own way; say() in store.js falls back to these, which is also all the login
// screen has before the eras have loaded. {name}-style blanks are filled in by sayWith().

export const DEFAULT_LINES = {
  lang: 'en', // the page's lang attribute, and the locale dates are written in

  // Login screen
  loginNote: 'Sign-in is handled by the official Claude Code and Codex CLIs on this machine. This app never sees your password or tokens.',
  loading: "Saddlin' up…",
  loginOffline: "Can't raise the telegraph office — the server ain't answerin'.",
  loginRetry: "I'll keep tryin', or give it a kick yerself:",
  tryAgain: 'Try again',
  loginUnreachable: "Can't reach the server to start sign-in.",
  loginWith: 'Login with {name}',
  ready: '● Ready',
  needsSignIn: '○ Needs sign-in',
  signingIn: '◌ Sign-in underway…',
  signInOpened: 'Sign-in page opened in yer browser…',
  signInWaiting: "Waitin' on {name} sign-in…",
  openSignIn: 'Open sign-in page',
  quitWaiting: "Quit waitin'",
  cliMissing: '{name}: {cli} CLI not found',
  cliInstall: 'Install {tool} in a terminal, then check again:',
  installGuide: 'Install guide',
  checkAgain: 'Check again',

  // Chat screen
  appTitle: 'Back to the Bot',
  newChat: '+ New chat',
  menu: 'Toggle sidebar',
  model: 'Model',
  timeDial: 'Time dial',
  eras: {}, // each era's name on the dial, by year; an era left out keeps the name in its label
  signIn: 'sign in',
  dialSet: 'Time dial set to {era}',
  latest: '▼ Latest',
  message: 'Message',
  attach: 'Attach files',
  attachLimit: 'Attach up to {max} files, {mb} MB total.',
  unreadable: 'Could not read “{name}”. Remove it or select it again.',
  remove: 'Remove {name}',
  send: 'Send message',
  stop: 'Stop reply',
  you: 'You:',
  attached: 'Attached files',
  notSignedIn: "This chat belongs to {name}, which isn't signed in.",
  backToLogin: 'Back to login',

  // The time machine that glitches into the chat now and then (glitch.js)
  glitchTitle: "Hey! Don'tcha wanna go back to yer own time?",
  glitchNote: "A runaway time machine just busted through the telegraph wire. Get her up to 88 and she'll carry ye one era on; take a tumble and ye stay put.",
  glitchGo: 'Saddle up',
  glitchStay: "Nah, I'll stay put",

  // Chat list
  untitled: 'Untitled',
  del: 'Del',
  deleteChat: 'Delete chat: {title}',
  confirmDelete: 'Delete?',
  yes: 'Yep',
  no: 'Nope',
  deleteFailed: "Couldn't delete that one: {error}",
};
