# Our inspiration: 
For this hackathon, we wanted to build around the theme of "Back to the Future". None of us had actually seen the movie, so we used the project as a reason to learn about the franchise. What we learned ended up shaping the whole app, and we hid easter eggs throughout for fans.

The idea came from a simple "what if": what if you could travel back in time and get help from a coding assistant that only knows what people knew in that year? That became Back to the Bot, a retro chat app where each bot fully plays its era but still does real coding work on your files. 

# Back to the Bot

A retro-themed agent harness that runs on your own machine. You chat in the browser with a bot
that talks like it is from another era (an 1885 Old West cowboy robot by default, or 1085,
1999 or 2248), and behind the scenes it is a real coding agent powered by your existing
**Claude** or **ChatGPT** subscription.

## The welcome screen

The app opens on a plain, modern chat page ("Where should we begin?"). It is only a decoy:
what is typed there is thrown away, never sent to a model or saved as a chat. Sending a
prompt, or clicking any of its buttons, plays a short intro (about ten seconds) and then
opens a new, empty chat in the oldest era on the time dial:

1. The page starts to shake, and the heading turns into the pixel font and types out "Wait
   what is going on?".
2. A pixel-art speedometer comes up under it and climbs to 88 mph, where it rattles and
   puffs pixel smoke.
3. A portal opens in the middle of the screen. The time car drives in from the left trailing
   smoke, as if to pass by, but the portal's pull bends it off course and draws it into the
   eye while the portal keeps growing.
4. The portal swallows the screen into a white flash, behind which the chat screen appears.

"Oldest" is the era with the smallest year in `server/personas.js` (1085 today), so an
earlier era added there becomes the starting point with no other change. If no model is
signed in yet, the sign-in screen comes first. If your system asks for reduced motion, the
intro is skipped and the chat opens straight away.

**Sound.** The intro plays `public/assets/time-travel.mp3`, fading it in at the start and out
at the flash; without that file it is silent. To use another sound, put it in
`public/assets/` and change `TRIP_SOUND` in `public/js/welcome.js` (MP3, WAV, OGG and M4A are
served). The server only learns new file types when it starts, so restart it after changing
`server/static.js`.

The screen's markup is in `public/index.html`, its styles in `public/welcome.css` and its
behaviour, including the intro's timeline, in `public/js/welcome.js`. The car is
`public/assets/time-car.svg`.

## The four eras

The time dial in the chat screen picks the year the bot lives in: 1085 (文機先生, Song
Dynasty), 1885 (Deputy Rivets, Old West), 1999 (Rollover, Y2K) or 2248 (Curator Vellum,
Orbital Age). Everything per-era is defined in `server/personas.js`.

- **Voice and knowledge.** The bot speaks in its era's voice and only knows what was known
  in its year: ask the 1885 deputy about aeroplanes and he has never heard of one. It still
  does any job you give it, treating your code and files as a time traveller's contraptions,
  and keeps code, file names and commands exact.
- **Look.** The screen is laid out like a regular chat app: a sidebar with your chats, the
  conversation in a centred column, the message box at the bottom. Each era has its own
  palette and a few small details (same fonts and layout), its own thinking indicator (a
  telegraph key, brush strokes, trickling green characters or an orrery; a wait of more
  than five seconds shows a seconds counter beside it) and its own bot: the era's `mascot`
  image from `public/assets/`, shown on the sign-in screen, on an empty chat and in the
  portal.
- **Backdrop.** Behind the conversation each era has an animated pixel-art scene, drawn on a
  canvas in the era's palette (`public/js/backdrop.js` runs it; each scene is a module in
  `public/js/backdrops/`): the Great Wall with banners bearing 宋 waving along it (1085),
  a shootout between cowboy bots outside the saloon (1885), glitchy characters raining
  down the screen (1999) and rocket ships crossing a starfield (2248).
  The scenes are faint so the text over them stays readable, and stand still if your
  system asks for reduced motion.
- **Wording.** Status lines, tool results, error headings and the like are worded per era.
- **Vertical writing (1085).** The Song era bot writes only in Traditional Chinese, and the
  conversation is laid out like a classical book: each message is a column read top to
  bottom, and the columns run from right to left, so each reply and each of your messages
  is a new column to the left of the last. The transcript scrolls sideways (a mouse wheel
  pages through the columns). English in the transcript, such as a chat from before the dial
  was turned to 1085, runs down the columns turned on its side, as in a Chinese book; code
  blocks stay horizontal.
- **All in Chinese (1085).** While the dial is on 1085 the whole app is in Chinese: buttons,
  labels, the chat list, the sign-in screen. The app's fixed text is in `public/js/lines.js`,
  in English; an era's `lines` can reword any of it, and a test checks that 1085 rewords all
  of it.
- **Time travel.** Turning the dial, or opening a past chat from another era, plays a
  portal transition of about two seconds (skipped if your system asks for reduced motion).
  A swirl winds up on the middle of the screen and the old era's bot is pulled along a
  spiral into its eye; at the peak there is a flash, behind which the colours change to
  the new era's; the swirl unwinds and the new era's bot spirals back out to exactly where
  it stands on the page, so nothing moves when the portal closes. The years of the trip
  ("1885 >> 1085") show near the bottom, outlined straight over the swirl with no box
  behind them. The swirl is played
  frame by frame from `public/assets/sparkle-frames.png` (the frames of
  `sparkle-loop.gif` side by side) so that it keeps time with the trip. The four bots
  share one framing (a square image, the bot filling its height, body on the centre line),
  so they are the same size everywhere. A reply already under way
  finishes in the era it started in; the next message uses the new one.
- **Switching model.** The Claude / ChatGPT picker next to the time dial switches in place.
  A chat belongs to the model that started it, so switching with a chat open starts a new
  one (the old one stays in the sidebar). Picking a model that is not signed in takes you
  to the sign-in screen.

## The minigame

Now and then, while you are in a chat, the screen glitches and the era's bot asks (in its own
words) whether you would like to go back to your own time. Yes opens **Back to the Road**, a
three-lane arcade runner in `public/game/`, starting in the chat's current year. Grab the era's
tokens to reach 88 mph and the screen glitches out: you land in the chat one era further on
(1085 → 1885 → 1999 → 2248 → 1085), through the usual portal from the old year's bot to the new
one's. Three bumps and you land back in the year you started in. The game takes all its colours
from the era's palette, copied from `public/styles.css` into `public/game/game.css`. Add
`?glitch` to the address to have the glitch come within a couple of seconds.

## Prerequisites

- Node.js 22 or newer (no npm dependencies).
- At least one of the official CLIs, installed and signed in:
  - Claude Code: `claude` (sign in with `claude auth login --claudeai`)
  - Codex CLI: `codex` (sign in with `codex login`)

## Run

```sh
npm install   # nothing to download; kept for convention
npm start     # http://localhost:1985
npm test      # unit tests, no CLI calls
```

| Env var | Default | Meaning                          |
| ------- | ------- | -------------------------------- |
| `PORT`  | `1985`  | Port to listen on (127.0.0.1 only) |

## How login works

The harness never implements OAuth and never sees a token. It drives the two official CLIs,
which own your subscription login:

- Status comes from `claude auth status --json` and `codex login status`. Only "logged in" and
  the plan type are passed to the browser, never the account email or organization.
- The "log in" button runs the CLI's own login command (`claude auth login --claudeai` or
  `codex login`), which opens the official sign-in page in your browser. If that does not work,
  run the command in a terminal yourself; the app picks up the result.
- Each chat turn spawns the CLI (`claude -p ...` or `codex exec ...`) with the prompt on stdin.
  API-key variables (`ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `OPENAI_API_KEY`,
  `CODEX_API_KEY`) and Claude Code session variables are removed from the child environment so
  the subscription login is what gets used.

The harness does not read credential files or the keychain and does not call provider HTTP APIs
directly.

## Attach files to a chat

Use the paperclip next to the message box to pick up to 10 files per message, with a
combined limit of 20 MB. You can send files on their own or add a message telling the
bot what to do with them. The files are copied into the workspace for the bot to read.
Their names stay visible in the conversation after a reload.

## Security model

This server can make an agent write files, so it is locked to this machine and to its own web
page. It is not locked to *you*: there is no password, so any program already running on this
machine can call the API (for example with `curl`) and chat as you. What it keeps out is other
machines and other web sites:

- Binds to `127.0.0.1` only.
- Rejects any request whose `Host` is not `localhost:<port>` or `127.0.0.1:<port>` (DNS
  rebinding).
- API requests with an `Origin` other than the server's own are rejected, non-GET API requests
  must be `Content-Type: application/json`, and no CORS headers are ever sent.
- The page is served with a Content-Security-Policy: scripts, styles and images only from this
  server (plus the two Google Fonts), nothing inline, and no other site may frame it.
- At most 4 replies run at once; further requests get a `429`.

What the agents can touch (both run with `workspace/` as their working directory):

- **Claude is fully confined to `workspace/`.** It runs with `--restricted`: no shell or
  code-running tools, and the file tools (Read, Write, Edit, Glob, Grep) only work inside
  `workspace/`. WebSearch and WebFetch are available. Your personal Claude Code settings, hooks,
  plugins, skills, MCP servers and CLAUDE.md are not loaded (`--safe-mode`).
- **ChatGPT (Codex) can read files outside `workspace/`, but cannot write outside it and has no
  web, connector or browser tools.** Its shell commands run inside Codex's OS sandbox in
  `workspace-write` mode: no network, and writes only in `workspace/` and temp directories.
  The sandbox does not block *reading* elsewhere on disk. So that nothing it reads can leave
  the machine or be acted on through your ChatGPT account, the harness switches off web
  search and the Codex features that would add such tools: apps (your account's connectors
  and their web tool), plugins, browser and computer use, and image generation. (Codex's
  built-in sub-agent tools cannot be switched off and remain; they run under the same
  settings.) Your personal Codex config and rules are not loaded.

Also:

- User text is never passed through a shell; session ids are validated as UUIDs before use.
- Stopping a reply, or the browser disconnecting mid-reply, kills the agent process and
  everything it started. So does shutting the server down. The part of the reply you saw is
  kept and marked as stopped, and the agent is told about it at the start of your next
  message, since the killed process keeps no record of it.

## Data

- `data/sessions/<id>.json`: chat transcripts (gitignored), stored in the same shape the page
  renders, so a reloaded chat looks as it did live. Deleting a chat in the app removes this
  file; the CLI's own copy of the conversation (in its home directory) is left alone.
- `workspace/`: the folder the agents read and write.
  Attachments live in `chat-attachments-*/` directories here and are removed when you delete their chat.

## Layout

```
server/index.js            start-up and shutdown
server/routes.js           HTTP routes
server/security.js         Host / Origin / content-type guard
server/chat.js             one chat turn: validate, run, stream, record
server/sse.js              SSE writer
server/sessions.js         session store
server/personas.js         the four eras: prompts, and every UI line that is worded per era
server/static.js           serves public/ (including the SVG and audio files the welcome intro uses)
server/util.js             small shared helpers
server/providers/          one adapter per CLI plus shared process, NDJSON and login helpers
server/test/               node:test suite and captured CLI output fixtures
public/                    frontend
public/js/welcome.js       the welcome screen and its intro: timeline, speedometer, smoke, sound
public/welcome.css         the welcome screen's and intro's styles
test/                      tests for the frontend's pure modules
design/                    the UI reference image; pixel-bot.mjs, what the drawn bots share,
                           and draw-y2k-bot.mjs and draw-orbital-bot.mjs, which draw the 1999
                           and 2248 bots
```
