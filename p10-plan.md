# P10 plan: sound

Working file of phase P10 ([phases.md](docs/spec/phases.md#p10--sound)), written by the [phase plans guide](docs/guides/phase-plans.md). Where it and the spec disagree, the spec wins until the pull request named here changes the spec. The last pull request of the phase moves it to `docs/archive/`.

## 1. Goal and scope

P10 lets the learner hear every kana from its introduction on and asks for it by ear, in one of two voices; then the words of the set and the sentences are heard too. Its rules are in [Learning: sound](docs/spec/learning-sound.md), "the spec" below; its scope and acceptance items are in [phases.md](docs/spec/phases.md#scope). The plan says how they are built:

- **The ground:** the names of the sounds (D1), their files in the app (D2) and the budget (D3), the formats (D4), the statistics by ear (D5), the voice and the switch (D6).
- **Sound in the app:** the player (D7), the sounds of a voice (D8), what is loaded ahead (D9), the session core (D10), the controls (D11).
- **Listening:** in the plan (D12) and on the screen (D13).
- **The other screens and texts of part A:** the kana details (D14), the profile (D15), `/about` (D16), the mnemonics (D17).
- **The tests by ear** (D18).
- **Part B,** only after [the trial](docs/spec/phases.md#the-trial-of-the-voices) (D19): the files (D20), where words are heard (D21), the wrong spellings (D22), `Which one did you hear?` in the plan (D23) and on the screen (D24), the round by ear (D25).

Not in the phase: what phases.md [leaves out](docs/spec/phases.md#not-in-p10). The description of the stored data on `/about` comes with the release (P14), after this phase.

## 2. What was checked

Against commit c9cc2ea, on 2026-12-29, most of it on a throwaway prototype of the engine, the plan, the player and the listening task:

- **The names of D1** are those of the 122 files of each voice, and the only kana that share a `heardAs` are the ones the spec names.
- **Decoding needs no press** in Chromium and in WebKit. All 122 files of a voice are decoded in about a second at 4× CPU throttling, and starting a sound that is ready takes at most 1 ms there.
- **WebKit stays silent** unless the audio is opened by code of the first load, inside the press that starts the session: a lazy chunk comes too late.
- **The files end with silence.** A sound is heard for at most 0.43 s (`calm`) and 0.52 s (`male`), so after the pause of 0.4 s the next one waits for 0.12 s at most, as the spec says.
- **Whole sessions** were played by a script in both browsers with a fake sound: introductions, listening right and wrong, `can't listen now`.
- **Acceptance 3** holds on the simulator: a mean of 2.9 listening tasks a session on days 1–30 and 2.7 on days 14–30, with the lines of P9 met.
- **Budgets** (KB gzip): initial JavaScript 31.16 of 35, first load 100.97 of 160, `session-runtime` 21.38 of 25. The prototype has 31.35 and 22.30, and one chunk of 1.63 with the addresses of the files for each voice.
- **The log:** no client has written `pair` or `dictation`.
- **The settings:** the API checks a document only when a batch brings it and hands out what is stored. Old documents are read by `readSettings`, on the client alone.
- **The set:** its 372 words give 372 different names by D20. Three words outside it have the name of another word inside (まま and ママ, ハイ and はい, ホット and ほっと), so a name does not tell which word has a sound. By D22 282 of the 372 have at least two wrong spellings.
- **The accents:** [Kanjium](https://github.com/mifunetoshiro/kanjium) (CC BY-SA 4.0) has 345 of the 372 words and all 30 of the trial.
- **The code the phase builds on:**
  - `Answered.key` is already what the spec's table plays at the end of an answer, but for an introduction, which plays at its end what has to be heard at its start;
  - `KanaTask` makes a new controller only when its kind, kana, romaji, `step` or number changes;
  - a word session and a reading ask for a kana in their round, so they have sound in part A too;
  - `Segmented` reports only a change; `Switch` is there and no screen uses it;
  - "Reset progress" removes the keys of `localStorage` it names, no other;
  - in Playwright the `storageState` of a configuration reaches a context made by hand too, and an init script runs later and wins.

## 3. Decisions

### D1. The name of a sound

In `packages/engine`:

- **`SoundedEntry`** = `KanaEntry & { readonly sound: string }`, exported. `KanaRow.entries` becomes `readonly SoundedEntry[]`; the rows of small kana keep `KanaEntry`.
- **The text of an entry** (`data/notation.ts`) may have a third field after a space, its sound. Without it the sound is `ime[0]`. Three entries have it: `をヲ wo/o o`, `ぢヂ di/ji,zi,dzi ji` and `づヅ du/zu,dzu zu`. ん is `nn`.
- **`data/sounds.ts`,** exported by the package:

```ts
/** The name of the sound of a kana; null for one that has none (a small kana). */
export function soundOf(kana: string): string | null;
/** One name for the kana that the ear cannot tell apart: a leading `v` is `b`, as ヴ is said ブ. */
export function heardAs(kana: string): string | null;
```

- The matcher reads neither. The accepted-input table does not change; the fixture of the kana table gains `sound`.

### D2. The files in the app

- **`generate --sounds`** of `packages/content` copies `kana-sounds/mp3/<voice>/<sound>.mp3` to `apps/web/src/entities/prompt/content/sounds/<voice>/`. It needs no `.cache/`, and every other mode does it too. git stores two equal files once.
- **It stops** when a sound of the kana table has no file in a voice, and when a folder holds a file that no kana names; the message names the file.
- **A test** of the package compares the committed copies with the source, byte for byte.
- **`contentVersion` does not change:** it stands in the reports of the learners, which are about texts.

### D3. The budget of the files

`check-budget.mjs` gets `kanaSoundKb: 10` in `BUDGETS`:

- It measures every file of the manifest whose source is under `content/sounds/`, by its size on the disk, and prints one line for a voice: the number of files and the largest.
- An `.mp3` among the `assets` of an initial chunk fails.
- From PR 5, which plays the first sound, a manifest without one fails too, so the check cannot pass on nothing.
- PR 11 adds `wordSoundKb: 20` and `sentenceSoundKb: 40`, or the limits the trial has confirmed.

### D4. The formats

- **Numbers:** `SYNC_FORMAT_VERSION` and `SyncRequest.v` are 7, `SCHEMA_VERSION` is 11.
- **The voice:** `Voice` = `'calm' | 'male'` in `packages/shared/src/types.ts`. `ValidSettings.learn` is `{ strictness, track, voice }`, by default `'calm'`; `sound` goes out.
- **`readSettings`** drops `targetMs` and `sound`, and gives a document without a voice the default. It reads the local document, one of an `outbox` and one of a pulled page. The API stays strict and passes on what it holds.
- **The tasks of the log:** `dictation` leaves `TaskKind`. An answer of the task `pair` has the kana or the rule in which the spellings differ as `k` and the text of the word as `w`, so `isAnswerKey` allows a rule for `word` and for `pair`.
- **`pair` moves nothing.** `grade.ts` gives it no effect, as it gives `script`. `applyNew` of the fold has a branch for it before those of a kana and of a rule: `beginTask`, `noteWord`, then `noteAnswer` without a kana. So it is a task and an answer of the day, and its word is a recent one.
- **The facts of a session** (O21, decided on 2026-12-30): `start`, `words` and `test` take `facts?: { sound: boolean; lang: string; touch: boolean }`, three fields at the end of the event. The store reads them through `LearnStoreDeps.facts()` when a session starts, for a test with its first row. An `intro` of a kana takes `mnemonic?: boolean`, whether its introduction had one. No rule reads them. `sound` is false until PR 6, which gives the store the switch.
- **No D1 migration:** a page of format 6 is a page of format 7.
- **ADR 143,** a short one, amends [ADR 139](docs/adr/139-log-and-sync-format-6-and-the-meaning-event.md).

### D5. The statistics by ear

- **`LogStats.byEar`** is `ReadonlyMap<LearnKanaKey, { readonly answers: number; readonly errors: number }>`, filled by `noteAnswer` for the task `listening`. It stands beside `LogStats.kana`, not in it, so `fold.digest.test.ts` keeps its input.
- **`KanaView`** gains `listenings` and `listeningErrors`, as it has `recognitions` and `recognitionErrors`.

### D6. The voice and the switch

In `entities/settings`:

- **`learnVoice: ReadonlySignal<Voice>`** comes with D4; `setLearnVoice(voice)`, made as `setLearnStrictness`, with the row that calls it (D15).
- **`soundOn: ReadonlySignal<boolean>`** and **`setSoundOn(on: boolean)`** stand over `STORAGE_KEYS.SOUND` = `'nekotype:sound'`, `'on'` or `'off'`. Any other value, and none, is on. Without `localStorage` the switch holds for the page load.
- "Reset progress", sign-out and the deletion of an account keep the key. Another open tab follows from its next load, as it does with the language.

### D7. The player

`apps/web/src/shared/lib/audio/`, imported as `@/shared/lib/audio`; `@/shared/lib` does not export it.

**`context.ts`** is in the first load:

- `openAudio(): void` is called inside a press. The first call sets `navigator.audioSession.type` to `'ambient'` where the browser has it, makes the one `AudioContext` of the page, and listens on the document to `touchend`, `click` and `keydown` (capture, passive), each of which resumes a context that is not running: a phone stops it after a call or in the background. Every call resumes it. In a browser without `AudioContext` it does nothing.
- `audioContext(): AudioContext | null` gives it to the player.

**`player.ts`** is lazy:

```ts
export type Player = {
  /** One request for a url. A failure rejects and is not kept: the next call asks again. */
  readonly load: (url: string) => Promise<void>;
  /** The sound is in. */
  readonly has: (url: string) => boolean;
  /** The sound is in and the page may play: `play` starts it at once. */
  readonly ready: (url: string) => boolean;
  /**
   * Stops the sound before and starts this one. One that cannot start now is skipped, or with
   * `late` starts as soon as it can, if `late()` is still true then.
   */
  readonly play: (url: string, late?: () => boolean) => void;
  /** The ms until the last sound is no longer heard. */
  readonly left: () => number;
  readonly stop: () => void;
};
export function createPlayer(): Player;
```

- **`load`** decodes with `new OfflineAudioContext(1, 1, 24_000)`, which needs no press, so the first sound is ready before it.
- **The end of a sound** is its last sample over 1% of its peak (−40 dB), found once after decoding. `left()` counts to it, not to the end of the file.
- **A sound that is stopped** fades in 10 ms (`setTargetAtTime`), or it clicks.
- **What waits by `late`** is tried again when its file is in and when the context starts to run (`statechange`). The next `play` or `stop` drops it.

### D8. The sounds of a voice

`entities/prompt/model/sounds/`, exported by the slice as `loadSounds` and the type `Sounds`:

- **`calm.ts` and `male.ts`** hold the addresses of a voice, a chunk each: `import.meta.glob<string>('../../content/sounds/calm/*.mp3', { eager: true, query: '?url', import: 'default' })`.
- **`vite.config.ts`:** `assetsInlineLimit: (file) => (file.endsWith('.mp3') ? false : undefined)`, or files under 4 KB would go into the JavaScript.
- **`index.ts`:**

```ts
export type Sounds = {
  /** Asks for them, 4 at once and each file once; never rejects. */
  readonly load: (keys: readonly LearnKanaKey[]) => Promise<void>;
  readonly has: (key: LearnKanaKey) => boolean;
  readonly canPlay: (key: LearnKanaKey) => boolean;
  readonly play: (key: LearnKanaKey, late?: () => boolean) => void;
  readonly left: () => number;
  readonly stop: () => void;
};
export function loadSounds(voice: Voice): Promise<Sounds>;
```

- **One player for the app,** whatever the voice, so one sound at a time everywhere.
- **`loadSounds`** rejects when its chunk does not load, and the next call asks again. Whoever called it stays silent until then.
- **`play` with `late`** also asks for a file that is not in. Without `late` it never does, because it runs in a key handler.

### D9. What is loaded ahead

- **Which:** `soundGroups(view: LearnView, track: Track, now: number): { next; rest }` in `pages/learn/lib/sound-groups.ts`.
  - `next`: the kana of both tracks that are learning or due (`KanaView.dueFrom` ≤ `now`), then the first `SOUNDS_AHEAD` = 5 locked ones of `track`.
  - `rest`: the other introduced kana of both tracks.
- **`askForSounds()`** of the session runtime loads `next` and then `rest` in `learnVoice`. It waits for the learn store to be ready, as `prefetchWords` does. It does nothing while the switch is off, and leaves `rest` out with `navigator.connection.saveData`.
- **It is called** by `prefetchSessionRuntime()` after the runtime, by `openSession`, `openReading` and `openWords`, because a session can start before the idle time, and when the switch is turned on.
- **Nothing waits for it:** a session starts with the sounds that are in.
- **The runtime imports `loadSounds` statically,** not by `import()` as the rest of `entities/prompt`: the bundler then merged the chunks around it, and the report dialog loaded 27 KB in place of 5.

### D10. The sound in the session core

- **`AudioProvider`** (`packages/shared/src/types.ts`):

```ts
export interface AudioProvider {
  /** Never throws. A sound that cannot start now is skipped, or with `late` starts once it can. */
  play(key: LearnKanaKey, late?: () => boolean): void;
  /** The sound is in and the page may play. */
  canPlay(key: LearnKanaKey): boolean;
  /** The ms until the last sound is no longer heard. */
  left(): number;
  stop(): void;
}
```

- **The provider of a session** is `voiceAudio(voice)` of `pages/learn/lib/audio.ts`, made for `learnVoice` when the session opens, so the session keeps its voice. Until the chunk of the voice is in nothing can be played, and a `play` with `late` waits for it. The kana session, the reading and the word session have it; the placement test keeps `silentAudio`.
- **The log** learns of the switch: `facts()` of the learn store (D4) gives `soundOn`. The two are slices of one layer, so the switch reaches the store from above, not by an import.
- **`LearnSessionDeps`** gains `soundOn: ReadonlySignal<boolean>` and `setSound: (on: boolean) => void`.
- **`BuiltTask.sound?: LearnKanaKey`** is what a task plays when it is shown and on `listen again`: an introduction has its kana, a listening task the kana asked.
- **When it starts.** The first `attach()` of a task with a sound, while the switch is on, takes `wait = audio.left()` and plays the sound after `wait` through the `Scheduler`, with a `late` that is true until this task is answered. An answer before that drops it. `TaskRun.attach(port, wait?)` passes the time on: the answer time of a listening task runs from the start of its sound.
- **`Answered.key`** stays what is played when the answer ends, with the switch on and without `late`. It is null after an introduction, which was heard already, and after a right listening.
- **Leaving a session** stops the sound and what waits.
- **The press.** `startSession`, `startReading` and `startWords` of the learn page call `openAudio()` beside the focus of the field, if the switch is on.

### D11. The controls in a session

- **`LearnSession`** gains `hears: ReadonlySignal<boolean>`, `listen(): void` and `toggleSound(): void`.
- **`hears`** is true while the switch is on and the task on the screen has a `BuiltTask.sound` and no answer yet. Then `Space` (`lib/use-session-input.ts`, the phase `task`) and the `listen` of the frame call `listen()`; the default of the key is prevented, and a repeat does nothing. Elsewhere `Space` stays what it is.
- **`listen()`** plays the sound of the task again, with `late` as at first: its `BuiltTask.sound`, or without one the last `Answered.key` under its number, which the later steps of a sentence keep (D21).
- **`can't listen now`** is `reveal()` of a task by ear, so `Esc` and the button of the key line reach it as they reach `I don't know`. The core sets `muted`, stops the sound, takes `plan.instead()` (D12) and shows it under the same number. Nothing is recorded.
- **`heard`,** what the plan is told: `(key) => !muted && soundOn.value && audio.canPlay(key)`. `muted` lasts until the session ends.
- **The switch.** Turned off, it stops the sound; during a task by ear it also does what `can't listen now` does, and then none comes in this session even after it is turned on. Turned off at another moment, tasks by ear come back with it. Turned on, it calls `openAudio()` and `askForSounds()` inside the press.
- **With the switch off** no task has `listen again`, and `Space` does nothing in an introduction: a key pressed by chance must not sound in a bus.
- **Where the switch stands:** in the line of every session but the placement test, which has no sound. It is a speaker without a word, crossed when off; its state in words (`sound is on`) shows under the pointer and with the focus of the keyboard.
- **`listen again` has no line of its own among the keys,** because on a phone it did not fit above the keyboard. In an introduction it is a speaker beside the romaji, in a task by ear the large button, in the steps of a sentence a speaker without a key (D21).
- **The frame** (`KanaTask`) gains two props: `barEnd?: ComponentChildren`, what stands in the session line beside `leave`, and `listen?: { hint, label, onClick }`, the speaker of an introduction: `label` is its name, and the key `hint` stands after it but on a touch screen.
- **The speaker of an introduction** is `shared/ui/listen-again.tsx`, which `KanaParts` draws too, in the stage of a kana with parts. Its `listen` has `hidden`, a signal of the switch, so neither the switch nor an answer renders the screen; the button stays through the pause after the answer and does nothing there.
- **The signs** are `SoundIcon` and `SoundOffIcon` of `shared/ui/icons.tsx`, drawn as on the approved cards.

### D12. Listening in the plan

In `@nekotype/model/session`:

- **`PlanFeature`** and **`SessionTask`** gain `listening`: `{ kind: 'listening', key }`. `LISTENING_SHARE` = 0.5 stands with the constants.
- **`SessionPlanDeps.heard?: (key: LearnKanaKey) => boolean`:** the sound can be heard now. Without it none can.
- **Its place** in `recognitionTask` is after the contrast and "hiragana or katakana?" and before the build. It is given when the feature is on, `heard(key)` is true, the introduced kana of its track have at least `CHOICE_OPTIONS` different `heardAs`, its own among them, and `rng.next() < LISTENING_SHARE`. The draw comes last, so a plan that hears nothing gives the tasks of today, draw for draw.
- **`SessionPlan.instead(input: PlanInput, now: number): SessionTask | null`** gives the task in place of the last one, when that was by ear: `recognitionTask` again for the same kana. It counts no task. The caller first makes `heard` say no. It is null after any other task, and in the plans of the placement test and of the reading.
- **`run p10`** (`packages/sim/src/p10.ts`, script `p10`): the production plan with every sound heard and a listening answered as a recognition. It prints the mean number of listening tasks a session on days 1–30 and 14–30, each at least 2, and the lines of P9. Beside them, with no line to meet, it prints what two [open items](docs/spec/open-items.md#after-p10) ask:
  - O10: the share of kana with a difficulty of 9 or more and the number of reviews by day 90, with listening and without, because a right listening is graded "hard";
  - O23: the listening tasks a session of a learner with one sitting a day, for which the harness gets the routine as an option.

### D13. The listening task

- **The view** is `{ kind: 'listening', n, round, key, options }`; `SESSION_FEATURES` gains `listening`.
- **The options:** `listeningOptions` of `lib/distractors.ts`, with the input of `recognitionOptions` without the strictness, takes the wrong ones in [the order of the spec](docs/spec/learning-sound.md#listening). "Differs only by ゛ or ゜" is: equal to the asked kana after `normalize('NFD')` without U+3099 and U+309A; of two such kana one is drawn. Each option has a `heardAs` of its own. With fewer than three wrong ones the task is a recall (`asRecall`).
- **The run** is a `pickRun` of `model/choice.ts`. The event is `{ task: 'listening', key, ok, ms, hint: false, wrong, alt: null, misses: 0 }`; `ms` runs from the start of the sound and is never below 0.
- **After a wrong choice** the answer is held, and `Answered.key` plays the right kana. The error is `choiceError(key, chosen)`, the line on how the two differ included.
- **Comparing.** While it is held, the card chosen and the right one stay enabled, and `choose(index)` of either, by its number, a click or a tap, plays its kana, also with the switch off, because the learner asks for it. The other two cards do nothing. A speaker beside the romaji of a card says that it plays, so no line explains it. `use-session-input.ts` passes the digits on in `waiting` for this task.
- **The screen** is `KanaTask` with the kind `recognition`:
  - its `stage` is the button that plays, a speaker alone, with the test id `task-listen`; under the speaker stands `space` but on a touch screen;
  - after a right choice the button stays, and after a wrong one the romaji of the right kana takes its place, as after a recognition;
  - below 640px the notice line is not shown, or a held answer would not fit above the keyboard;
  - `step` is `'ear'`, or the task that takes its place would keep its controller;
  - `options.ear` keeps `labels.show` and `showTouch`, here `can't listen now`, in the key line until the answer, as `options.meaning` keeps `I don't know`.
- **Before the answer** nothing in the page names the kana asked: no text, name, attribute or address.

### D14. The kana details

- **`listen`** is `ui/kana-listen.tsx` of `features/kana-details`, in a slot of `StrokeOrder` before `draw`, a secondary button of the same size with `SoundIcon` (D11). It is there also when the strokes did not load.
  - Both buttons stand under the mnemonic. Below 640px, and at any width for a kana of two characters, which has two boxes, they stand in a row of their own under the boxes and the mnemonic. This also repairs `draw` of such a kana on a phone in Russian: it needs 126px, has 90, and the edge of the dialog cuts it.
  - When the dialog opens: `loadSounds(learnVoice.peek())`, then `load([key])`. The button is enabled once `has(key)`.
  - A press: `openAudio()`, then `play(key, () => true)`, because the audio may start to run a moment after the press.
  - Closing the dialog stops the sound.
- **The row `by ear`** has the id `listening` and follows the recognition in `detailsRows`, with `listenings`, `listeningErrors` and the texts of that row (`details.recognition`, `details.noRecognition`).

### D15. The profile

- **The rows** stand in `Learning()` after the strictness: `sound`, a `Switch` over `soundOn`, and `voice`, a `Segmented` over `learnVoice`. The voice can be chosen while the switch is off. Each voice has `SoundIcon` before its name (`content` of the option), which says that a press is heard, so the hint does not.
- **`Switch`** grows to 44px on a touch screen, knob and frame, where only its target should. No screen shows it yet, so it is repaired with its first use.
- **`Segmented`** gains `onPress?: (value: T) => void`, called after `onChange` with the option of every click and arrow key, the chosen one too.
- **A press on a voice:** `openAudio()`, `loadSounds(voice)`, `load(['hiragana:か'])`, then `play` with a `late` that is true while this voice is the last one pressed. A failure is silent. All but `openAudio()` is in `pages/profile/ui/voice-sample.ts`, a chunk the press loads: a static import of `loadSounds` brought the model into the chunk of the profile, and `import()` of the content slice made the report dialog load 27 KB in place of 5.

### D16. The voices on `/about`

A section between the sources and the terms, `ui/voices-section.tsx`, with the texts of §4: one sentence and three of the `Row`s that the sources have. A model is a link by its name, with its licence as text: [Irodori-TTS](https://huggingface.co/Aratako/Irodori-TTS-v4-Small) (MIT) and [Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base) (Apache-2.0). The sounds have a link to [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). It comes with the first sound the app plays ([ADR 140](docs/adr/140-kana-sounds-from-designed-voices-under-cc0.md)).

### D17. The mnemonics

- **The agent** reads the 184 texts (46 basic kana, two scripts, two languages) against the sounds and the [rules of a mnemonic](docs/spec/content.md#mnemonics), and lists the doubtful ones: the text, the sound it suggests, a new text. The texts of し, ち, つ, ふ and of the ら row stand first in the list, doubtful or not.
- **The maintainer** hears each one beside its text, on a page made for it, and decides (M4).

### D18. The tests by ear

`apps/web/e2e/lib/sound.ts`:

- **`soundOff(origin)`** is the `storageState` that holds `nekotype:sound` = `off`. The four Playwright configurations (`playwright.config.ts`, `.latency`, `.sync` and `design/`) use it, so the tests of today play the tasks of today.
- **`fakeSound(page, sound: 'on' | 'off' = 'on')`** is called before the first `goto`:
  - an init script, given as text, because a function carries helpers of the compiler into the page, sets the switch and replaces `AudioContext` and `OfflineAudioContext`;
  - a route answers every `.mp3` with the name of its file, and the fake writes each name that starts to `window.__played`;
  - it returns `played(): Promise<readonly string[]>`, the names in their order.

  The bundle knows nothing of it.

- **`answer()`** of `e2e/lib/learn.ts` and the driver of `design/app.ts`, on a screen with `task-listen`, take the option whose `soundOf` is the last name played. Without a fake `answer()` presses `Escape`, and so does the latency test; the design scenarios have the sound off but for the one that plays by ear. `fakeSound()` of the unit tests is off unless asked, because a task by ear changes the draws of a session.
- **`fakeAudio()`** of `pages/learn/lib/test-util.ts`, an `AudioProvider` of mocks that can play everything, takes the place of the literals `{ play: vi.fn() }`.
- **The latency test** plays its sessions as today, and once more with the switch on (`soundOn(page)`) and the real player, whose starts it counts. `LATENCY_PATHS` of `scripts/latency-gate.mjs` gains `shared/lib/audio/` and `entities/prompt/model/sounds/`, which a key now runs.

### D19. The trial of the voices

- **30 words:** ちょっと, もっと, やっぱり, ゆっくり, がっかり, サッカー, ベッド, コップ, キッチン, マッチ, コーヒー, ビール, ビル, ゲーム, ケーキ, タクシー, ありがとう, おいしい, おはよう, どうぞ, パン, ごめん, たくさん, すみません, もちろん, パソコン, シャツ, シャワー, ニュース, チョコレート: 10 with っ, 13 with ー or a long vowel, 7 with ん, 5 with a small ゃ, ゅ or ょ.
- **5 sentences:** 7930640 この コーヒーは おいしい。 · 432825 これは いくらですか。 · 9475685 わかった！ ありがとう。 · 202178 テニスを しませんか。 · 3491573 ここは どこ？
- **How they are read:** with the engine and the samples `calm_q` and `male_q` of [kana-sounds](packages/content/kana-sounds/README.md); the longer `_q14` leave no room in 8 GB of video memory. A reading is five words, each with `。`, or one sentence; five seeds each. The words are cut apart at the four longest silences, not at every one, because っ is a silence too; a wrong cut shows in the recogniser. Each piece is levelled as a kana is.
- **The first choice** is the agent's: of the five the one that the recogniser writes down with the right phonemes and whose pitch falls where the accent says; of several, the one nearest to the usual pitch of the voice.
- **The accent** comes from `data/source_files/raw/accents.txt` of Kanjium at commit `9ebca45`, downloaded into the work folder. Any accent it lists for the word will do. Nothing of it is committed. A sentence is judged by ear alone.
- **The page,** made in the work folder and opened from the disk, plays each item in both voices, shows the accent as a line over the kana, takes `good` or `bad`, and writes the result as text to paste into the chat.
- **A second reading:** what was refused is read once more with five new seeds and heard again. Then the result stands, by [the rule of the spec](docs/spec/phases.md#the-trial-of-the-voices).
- **What is committed:** the scripts, in `kana-sounds/tools/words/`, which leave with the other tools; and a note `docs/research/<date>-p10-word-voices.md` with the result for each item and voice, the mean and the largest size of a file, and what a reading of words has to respect. No sound of the trial is committed: a seed gives the same reading again.

### D20. The files of the words and the sentences

- **`packages/content/word-sounds/`** holds `mp3/<voice>/`, `sounds.tsv` and `readings.tsv` as `kana-sounds` does, and a README. A word is there under its main spelling, a sentence under its `id`.
- **The name** of a word is `soundName(text)` of `data/sounds.ts` in the engine: the sounds of its kana joined, っ as `q`, ー as `-` (ちょっと `choqto`, コーヒー `ko-hi-`); null when the table does not have a kana of it. That of a sentence is `s<id>`.
- **The build** copies them to `content/word-sounds/<voice>/` and `content/sentence-sounds/<voice>/` as in D2. It stops on a missing file, an extra one, two words of one name, and a row of `sounds.tsv` that is not `accepted`.
- **The keys:** `SentenceKey` = `` `s:${number}` `` and `SoundKey` = `LearnKanaKey | WordKey | SentenceKey` in `packages/shared/src/types.ts`; `Sounds`, `AudioProvider`, `BuiltTask.sound` and `Answered.key` take a `SoundKey`.
- **The addresses** are four more chunks beside those of D8, words and sentences of each voice, loaded with the first key of their kind.
- **A word has a sound only if the set holds it.** Its key is that of `LoadedSet.byText`, which knows both spellings; the name of a file never decides it.

### D21. Where words are heard

- **`TaskContext.soundOf: (text: string) => WordKey | null`** gives a mechanic the sound of a word; `openSession`, `openReading` and `openWords` build it from the loaded set. Without the set the words are silent.
- **A word** that is typed has its sound as `Answered.key`, in every session; in a word session its question follows at once, as today.
- **A sentence** has `s:<id>` as the `Answered.key` of its line. In both steps that follow `listen again` is a speaker beside the romaji of the last word, which calls `listen()` (D11). It moves nothing and has no key, because `Space` stays what it is there. On a phone three notes hide the romaji at the answer: then it stands after the last kana.
- **A rule introduction** has the word of its example as `BuiltTask.sound`, and beside its romaji the speaker of an introduction, with `Space` (D11). `SessionPlanDeps.sounding?: ReadonlySet<string>` holds the texts with a sound, both spellings; `dueRule` draws from the examples in it, and from all when there is none.
- **Loading.** `AudioProvider` gains `prepare(key)`, which asks for a file, and `BuiltTask` gains `after?: SoundKey`, the sound its answer will play. The core prepares it when the task is shown. One that is still not in when the answer ends is skipped.
- **The line on a long or a silent vowel** ([the rule](docs/spec/learning-sound.md#long-and-silent-vowels)) is found in the text by its kana, so the content build marks nothing: う after a kana whose romaji ends in `o`, い after one in `e`, です and ます in a sentence. In no word of the set and in no sentence are these kana said otherwise. What was told is a key of `STORAGE_KEYS` beside `READ_SENTENCES`, written after the answer and never in the key handler.
  - Its words are in §4. The う, い or す it speaks of, the first in the text that was not told yet, stands in `eye` in the text and in the line.
  - Under a word it is the last line, after the meaning and the hint; in a sentence it is the last of the notes.
  - In a word session it comes with the meaning of a new word, and after a wrong choice. A right choice goes on by itself, so it leaves the line to the next such word.
- **The word card** has `listen` once the reading is shown, for a word of the set: on the line of the reading, without a key, disabled until the sound is in. The button of D14 moves to `entities/prompt/ui/listen-button.tsx`, for both cards.

### D22. The wrong spellings of a word

`packages/model/src/spellings.ts`, exported by `@nekotype/model/session`:

```ts
export type WrongSpelling = {
  readonly text: string;
  readonly kind: 'length' | 'voicing';
  /** The kana or the rule of the one place where it differs from the word. */
  readonly key: LearnKanaKey | RuleKey;
  /**
   * What the line on the difference names. `voicing`: the kana of the word and of the spelling, ビ
   * and ピ. `length`: the kana after っ or the one whose vowel is long, コ of コーヒー, twice.
   */
  readonly at: readonly [string, string];
};
export function wrongSpellings(text: string): readonly WrongSpelling[];
```

**`length`,** in the order of the word's places:

- っ or ー taken out (`rule:sokuon`, `rule:choon`): ビール → ビル;
- in hiragana, the vowel that makes the kana before it long taken out: a vowel repeated, おう, えい (its key is that vowel): さようなら → さよなら;
- っ put in (`rule:sokuon`) before a kana of the か, さ, た and ぱ rows and their yōon, in katakana also of the が, ざ, だ and ば rows; not after ん, っ, ー or a long vowel, and not at the start;
- ー put in (`rule:choon`), in katakana only, between two kana: not after ン or a vowel kana that follows a kana, not before ン or a vowel kana, never at the end.

**`voicing`:** a kana for its partner of the か/が, さ/ざ, た/だ or は/ば/ぱ row, yōon included, and ティ/ディ, トゥ/ドゥ, テュ/デュ, シェ/ジェ (its key is the word's own kana): ビール → ピール. ち and つ have no partner here, because ぢ and づ sound as じ and ず. None that would leave っ before a kana it cannot stand before.

**Left out:** a spelling heard as the word or as one made before it, compared by `heardAs` with every long vowel written one way; and one with fewer than two kana.

### D23. `Which one did you hear?` in the plan

- **`PlanFeature`** and **`SessionTask`** gain `pair`: `{ kind: 'pair', word: WordEntry, wrong: readonly [WrongSpelling, WrongSpelling] }`.
- **`SessionPlanDeps.pairs?: readonly WordEntry[]`** are the words it may ask: those of the set in their main spelling, of the session's track, without a reading hint, because は in こんにちは is not said as it is written. `heard` takes a `SoundKey`, here `word:<text>`.
- **Its place** is a word slot, after the rule and before the word: when fewer than `PAIRS_MAX` = 2 were given in the session, a word can be asked and `rng.next() < PAIR_SHARE` = 0.5. The closing word and the slots kept for the words of a new rule stay theirs.
- **A word can be asked** when its sound can be heard, it is neither recent nor given in this session, and it has two wrong spellings such that every kana and rule of the three is introduced. One of each kind is drawn when there is one, else two of the same. A word left to the word session may be asked.
- **It counts** as the word of its slot, and its kana are not `seen`.
- **`instead()`** after it takes that count back and plans the slot again: a word, else a task of the planner.
- **The sounds:** `pairWords(state, pairs)`, exported beside the plan, gives the words that could be asked if all were heard. `openSession` draws `PAIR_SOUNDS` = 4 of them and loads their sounds, so the plan has only these to choose from.

### D24. `Which one did you hear?` on the screen

- **The task** is built in `model/choice.ts` as the listening task is: three spellings in a drawn order, `1`–`3`, the button that plays, `step: 'ear'`, `can't listen now`, and no reading before the answer. `SESSION_FEATURES` gains `pair`.
- **The event:** `task: 'pair'`, `w` the word, `ok`, `ms` as in D13, `wrong` and `alt` null; `k` is the `key` of the spelling chosen, and after a right choice that of the first wrong one. `AnswerInput` gains `word`, and its `key` may be a rule for this task alone.
- **The result:** the tick turns `miss` by the choice, not by the verdict. `Judged.wrong` stays empty, so nothing comes back and there is no promise.
- **The screen** is that of D13, with the spellings in three rows, one under another, on every screen, so that the place where they differ is seen at once:
  - the three have one size, by the longest of them, and none breaks or is cut. From 640px it is `text-jp-test-sm` for up to five kana, else `text-jp-cell`; below 640px `text-jp-test-sm` for up to five, `text-jp-cell` for up to seven, else `text-jp-cell-sm`;
  - below 640px the question stands beside the button that plays, in place of the caption, and `can't listen now` under the question, because the rows leave no room for the key line. That place is kept after the answer, so nothing moves.
- **After a wrong choice** it is held. The spelling chosen and the right one have their readings at the end of the row, and one line of §4 names the difference by the spelling chosen (`rule:sokuon`, any other `length`, `voicing`), with its `at`.
  - The button that plays stays in its place, without `space`, as `Space` goes on; nothing plays by itself. Unlike the cards of D13 the rows do not play: a wrong spelling has no sound.
  - Below 640px the third row goes, and the line on the difference stands in the key line, left of `next`.

### D25. The round of a word session by ear

- **The plan:** the task `again` gains `of: 'new' | 'missed'`, what its round item already says.
- **The question:** for a new word whose sound can be heard, `questionTask` builds the view `meaning` with `ear: true`: `BuiltTask.sound` is the word, its text and reading are hidden until the answer, and the button that plays stands in their place, below 640px with the question beside it. `TaskContext.heard` is the function the plan gets.
- **The keys:** `Space` plays it again, and `Esc` stays `I don't know`.
- **`can't listen now`** is a button on every device, without a key, at the end of the key line (`footEnd` of the frame): `LearnSession.cantListen()`. `BuiltTask.silent?: () => BuiltTask` is the same question with its text and the same options; the core sets `muted` and shows it under the same number.
- **After the answer** the text of the word takes the place of the button, and the rest looks as today.
- **What is recorded** does not change. A missed word comes with its text.

## 4. Design brief

The design session (M2) is over, and both its parts are approved. The cards of the pull requests that build a screen link its cards in the [workbench](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA). A card is also a file there, `frames/<card>/<variant>.<desktop or phone>.<en or ru>.html`, and `css/draft-b.css` holds what part B adds to the app.

**Two states there are not.** Listening "with no sound", which phases.md lists, looks as any other: the task is given only when its sound is in, and a page cannot find out that a phone is silent, so `can't listen now` is always in sight. And nothing tells the screen that a sound is playing now.

The texts the spec does not have; `{kana}` of the line on a vowel is う or い, its `{vowel}` `o` or `e`:

| Where                                                | English                                                                      | Russian                                                                           |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Session line, the state of the switch                | `sound is on`, `sound is off`                                                | `звук включён`, `звук выключен`                                                   |
| Profile, hint of `sound`                             | `Only on this device. Off also leaves out the tasks by ear.`                 | `Только на этом устройстве. Если выключить, не будет и заданий на слух.`          |
| Profile, hint of `voice`                             | `A session already begun keeps its own voice.`                               | `Начатое занятие сохраняет прежний голос.`                                        |
| Live region, listening                               | `which kana do you hear? keys 1 to 4, space to listen again`                 | `какую кану вы слышите? клавиши от 1 до 4, пробел — ещё раз`                      |
| Name of a card that plays after a wrong choice       | `{kana}, wrong, listen` and `{kana}, the right answer, listen`               | `{kana}, неверно, послушать` and `{kana}, правильный ответ, послушать`            |
| `/about`, title                                      | `Voices`                                                                     | `Голоса`                                                                          |
| `/about`, text                                       | `The voices are synthetic: no recording of a person is in them.`             | `Голоса синтезированы: записей людей в них нет.`                                  |
| `/about`, under Irodori-TTS                          | `the design of the voices`                                                   | `создание голосов`                                                                |
| `/about`, under Qwen3-TTS                            | `the reading of the kana`                                                    | `чтение каны`                                                                     |
| `/about`, the row of the sounds and what is under it | `sounds`, `free for any use`                                                 | `звуки`, `можно использовать как угодно`                                          |
| Live region, `Which one did you hear?`               | `which one did you hear? keys 1 to 3, space to listen again`                 | `что вы услышали? клавиши от 1 до 3, пробел — ещё раз`                            |
| Its line for っ                                      | `{long} doubles the consonant of {kana}, {short} does not`                   | `в {long} согласная {kana} удвоена, в {short} — нет`                              |
| Its line for a long vowel                            | `{long} has a long {kana}, {short} a short one`                              | `в {long} — долгая {kana}, в {short} — короткая`                                  |
| Its line for the voicing                             | `{word} has {kana}, {chosen} has {other}`                                    | `в {word} — {kana}, в {chosen} — {other}`                                         |
| Live region, the question by ear                     | `what does the word you hear mean? keys 1 to {count}, space to listen again` | `что значит слово, которое вы слышите? клавиши от 1 до {count}, пробел — ещё раз` |
| Line on おう, えい, under a word                     | `{kana} is not read here: it makes the {vowel} long`                         | `{kana} здесь не читается, а удлиняет {vowel}`                                    |
| The same as a note of a sentence, beside `{kana}`    | `not read: it makes the {vowel} long`                                        | `не читается, а удлиняет {vowel}`                                                 |
| Note of a sentence, beside です or ます              | `the u is hardly heard`                                                      | `u почти не слышно`                                                               |
| Name of the speaker of a sentence                    | `listen again`                                                               | `послушать ещё раз`, because `ещё раз` is an answer there                         |

## 5. Rules of the phase

- **Who builds what.** A strong model takes the pull requests marked so in §7: the formats, the player, the session core, the plan, the choice of texts and readings. A weaker one takes those whose decisions the plan holds in full.
- **Reviews** before the push are in the table of §7, each in a fresh context ([`AGENTS.md`](AGENTS.md), "Git workflow").
- **Every merge deploys to production.** So a control comes with what it controls, or at once after it: `listen` with the first sound (PR 5), the switch in the session line with the sounds of a session (PR 6), `listen again` and the rows of the profile (PR 7), `can't listen now` with the tasks by ear (PR 8).
- **The first load** gets `openAudio()`, the switch with its key and the voice of the settings, and nothing else of the sound. Every pull request that touches `apps/web` gives the budgets before and after.
- **The hot path:** a key that ends an answer calls `play` without `late` and nothing else of the sound, so its handler never fetches, decodes or makes an audio context.
- **The sounds are not read as text:** a diff and a review leave the `.mp3` files out, and their tests compare names, sizes and bytes.
- **Nothing of the accent dictionary** enters the repository, its text or its accents: its licence is CC BY-SA, that of the sounds CC0.
- **The texts** come from the spec and §4, exactly, in both languages, unless the design session changes them.
- **Spec:** `learning-sound.md` says that none of it is built. Each pull request takes "planned (P10)" from what it built, there and in the files its card names.

## 6. Maintainer's manual steps

### M1. Every device is synced

Open the app on every device where you are signed in, with the network on, and check that the profile says `synced`. After PR 2 each device starts with an empty database and takes everything from the server, so an answer not sent before is lost. Progress without an account is lost in any case. Blocks the merge of PR 2, which stays a draft until then.

### M2. The design session

**Done:** part A on 2026-12-30, part B on 2027-01-02. The approved cards are in the cards of PRs 5–8, 12, 14 and 15.

O22 is answered: [one line after the first such word](docs/spec/learning-sound.md#long-and-silent-vowels).

### M3. The sound on a phone

**Android: passed on 2026-12-31. The iPhone: open,** until the maintainer has one at hand; it blocks no pull request (decided on 2026-12-31). [Acceptance 9](docs/spec/phases.md#acceptance) still asks for it when P10 closes.

Once in iOS Safari and once in Android Chrome, from an empty start, on the preview of PR 6 or, once it is merged, on production:

1. Start the first session: あ is heard as it appears. Go on through three introductions.
2. On the iPhone turn the silent mode on: nothing is heard, and the session goes on. On Android the kana is heard all the same, which is right.
3. Play music in another app, then start a session: the music goes on.
4. Lock the phone during a session and come back: the next sound is heard after the first touch.

Write the result into the chat; the agent records it in the pull request.

Two more things can be learned on the way, and they block nothing:

- **On Android with Gboard:** does a letter ever come twice (O26)?
- **On the iPhone:** open neither the preview nor production in its Safari for 8 days on which Safari is used, then open the same address of the preview. Is the progress still there (O24)? The two count as one site, so this is for a phone you do not learn on.

### M4. The mnemonics by ear

Open the page the agent made from the list of PR 9, from the disk: it plays each kana in both voices beside its old and its new text, because the details of a kana that is still locked do not open. Say for each: keep it, take the new text, or what is wrong with both, and paste the result into the chat. Blocks the merge of PR 9.

### M5. The trial

Before it, say in the chat where the engine, its models and the recogniser are on this computer. Then open the page the agent made, listen to the 35 items in both voices, mark each `good` or `bad`, and paste the result into the chat; once more for what was read again. This can be done at any time. Blocks the merge of PR 10.

Listen for what O22 asks too: is the おう of ありがとう, おはよう and どうぞ one long vowel, and is the `u` of いくらですか silent?

### M6. The words and the sentences by ear

The same page, in parts, for the 372 words and 120 sentences in both voices; what is refused is read again. Every file has to be accepted. Blocks the merge of PR 11.

### M7. The design system

After PR 16 is merged, say yes or no to rebuilding the design system on claude.ai from `main`: the artifact is public.

### M8. The sounds of the kana in doubt

Found on 2027-01-02, while the mnemonics were checked by ear (PR 9). **P10 does not close until each of these is heard again** and either kept or read anew and accepted; it blocks no other pull request.

- **`shi` of calm** is near "си": 91% of the energy of its consonant is above 5 kHz, against 19% in male and 27% in `sha` of calm.
- **`g`, `d` and `b` of calm, and `do` and `gu` of male** may be taken for `k`, `t` and `p`: the voice starts at the release, not about 100 ms before it as in `da` of male. A model that heard `da`, `de` and `do` blind wrote "та", "тэ", "то" for those of calm and "то" for `do` of male, and heard `da` and `de` of male right. The yōon of these rows were not measured. It matters because listening offers か beside が.

Compare each with its voiceless partner (`do` and `to`, `da` and `ta`) in the same voice. What cannot be told apart is read again on the computer with the video card, as the README of [kana-sounds](packages/content/kana-sounds/README.md) says, and heard again.

## 7. Pull requests

| PR  | Branch                  | Depends on                     | Executor | Review before the push (§5) |
| --- | ----------------------- | ------------------------------ | -------- | --------------------------- |
| 1   | `p10-01-kana-sounds`    | —                              | weaker   | `/code-review medium`       |
| 2   | `p10-02-format-7`       | M1 before the merge            | strong   | `/code-review high`         |
| 3   | `p10-03-listening-plan` | PRs 1, 2                       | strong   | `/code-review high`         |
| 4   | `p10-04-player`         | PRs 1, 2                       | strong   | `/code-review high`         |
| 5   | `p10-05-listen`         | PR 4, M2 (part A)              | weaker   | `/code-review medium`       |
| 6   | `p10-06-session-sounds` | PR 5, M3 on Android            | strong   | `/code-review high`         |
| 7   | `p10-07-controls`       | PR 6                           | weaker   | `/code-review medium`       |
| 8   | `p10-08-listening`      | PRs 3, 7                       | strong   | `/code-review high`         |
| 9   | `p10-09-mnemonics`      | PR 5, M4 before the merge      | strong   | none                        |
| 10  | `p10-10-trial`          | M5 before the merge            | strong   | none                        |
| 11  | `p10-11-word-sounds`    | PRs 5, 10, M6 before the merge | strong   | `/code-review medium`       |
| 12  | `p10-12-words-heard`    | PRs 7, 11, M2 (part B)         | strong   | `/code-review high`         |
| 13  | `p10-13-pair-plan`      | PRs 3, 11                      | strong   | `/code-review high`         |
| 14  | `p10-14-pair`           | PRs 8, 12, 13                  | strong   | `/code-review high`         |
| 15  | `p10-15-round-by-ear`   | PRs 8, 12                      | weaker   | `/code-review high`         |
| 16  | `p10-16-close`          | PRs 9, 14, 15, M8              | strong   | none                        |

- **Side by side:** PRs 1 and 2; 3 beside 4–7; 9 beside 6–8; 13 beside 12; 14 and 15. PR 10 can go at any time.

### PR 1 — The sounds of the kana in the app

- **Branch:** `p10-01-kana-sounds`. **Depends on:** nothing.
- **Goal:** D1–D3. Nothing plays yet.
- **Done when:**
  - unit tests (acceptance 1): every learnable kana has a sound with a file in both voices; じ and ぢ, ず and づ, お and を share one; the kana with one `heardAs` are those of the spec; a small kana has none;
  - unit tests of the build: a missing and an extra file stop it by name; the committed copies are those of the source;
  - unit tests of `check-budget.mjs` on a made-up manifest: a file over 10 KB and one in the first load fail;
  - the golden tests of the engine do not change but for the fixture of the table; `generate --sounds` twice changes nothing;
  - preview: a session, the test and the kana details as before.
- **Spec:** `learning-sound.md` ("Architecture notes": the engine, the content), content.md ("Output", "Build checks"), quality.md ("Budgets"), architecture.md (the tree); `docs/architecture/engine.md`; `NOTICE.md` (the copies in the app); `packages/content/README.md` and the README of `kana-sounds`, whose sentence on when the tools leave contradicts phases.md: they stay until the phase closes.
- **Size:** about 450 lines without the sounds.

### PR 2 — Format 7

- **Branch:** `p10-02-format-7`. **Depends on:** M1 before the merge.
- **Goal:** D4, D5 and `learnVoice` of D6.
- **Done when:**
  - unit tests: a document with `sound`, with `targetMs` and without a voice, read from each of the three places; `pair` with a kana and with a rule through the codec, `dictation` refused; a page of format 6 with every kind of event gives the state it gave;
  - unit tests of the fold (acceptance 12, the state): a `pair`, right and wrong, changes no kana, rule, word or confusion, and counts as D4 says; a `listening` counts in `byEar` alone;
  - the API tests in format 7: a batch of format 6 gets `400`, stored documents are passed on as they are;
  - unit tests of the facts: read at the press that starts the session; an introduction with a mnemonic and without one; no rule reads them;
  - the outputs of `fold.digest.test.ts` do not change, and `run p9` prints what it printed;
  - preview: the app opens with an empty database, and a session is recorded.
- **Spec:** ADR 143, the Status line and the index row of ADR 139; `learning-sound.md` ("Data and storage"), metrics.md, storage-sync.md ("Local storage (D18)", "Schema changes", "Settings"), backend.md ("Sync format 7"); `docs/architecture/sync.md` and `model.md`.
- **Size:** about 700 lines.

### PR 3 — Listening in the plan

- **Branch:** `p10-03-listening-plan`. **Depends on:** PRs 1, 2.
- **Goal:** D12. The app does not tell the plan of any sound yet, so its sessions stay as they are.
- **Done when:**
  - unit tests (acceptance 4, the plan): the share; a kana with parts asked by ear in place of a part of its builds; the contrast and "hiragana or katakana?" before it; none with three different sounds; without `heard` the same tasks as before from the same seed;
  - unit tests of `instead()`: the task of today for the same kana, under the same count; null after another task and in the other plans;
  - `run p10` meets its lines (acceptance 3), its output in the description with the figures for O10 and O23; `run p9` prints what it printed.
- **Spec:** `learning-sound.md` ("Listening": when; "Architecture notes": the simulator), learning-session.md ("The session plan"), learning.md ("Constants"); `docs/architecture/model-plans.md`; the README of the simulator and the row of `packages/sim` in `README.md`.
- **Size:** about 550 lines.

### PR 4 — The player

- **Branch:** `p10-04-player`. **Depends on:** PRs 1, 2.
- **Goal:** D7, D8. Nothing calls them yet, so the app does not change.
- **Done when:**
  - unit tests of the player on a fake context: one request for a file and a new one after a failure; the sound before stopped; one that cannot start skipped, or late after its file and after the context; `left()` without the silent end; no `AudioContext`;
  - unit tests of `loadSounds`: an address for every learnable kana in both voices, one for じ and ぢ; four requests at once; a failure does not reject; a sound of one voice stops that of the other;
  - budgets before and after; preview: as before.
- **Spec:** `learning-sound.md` ("Architecture notes": the web app); `docs/architecture/entities.md`; the exception of `scripts/docs-rules.mjs` for `shared/lib/audio` goes.
- **Size:** about 550 lines.

### PR 5 — `listen` in the kana details

- **Branch:** `p10-05-listen`. **Depends on:** PR 4, M2 (part A).
- **Goal:** the first sound of the app: D14 without the row `by ear`, D16, `fakeSound` of D18 and the last check of D3.
- **Approved cards:** [the details](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#details), [of a kana of two characters](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#details-two), [without a mnemonic and after a failure](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#details-others); [`/about`](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#about).
- **Done when:**
  - unit tests of the button: disabled until the sound is in and after a failure, asked again at the next opening, there without the strokes; closing the dialog stops the sound;
  - e2e with `fakeSound` (acceptance 7): `listen` with `Tab`, `Enter` and `Space` from the table, the home, the summary and the word card, the focus staying on it, in the voice of the settings;
  - `check-budget.mjs` fails on a build without sounds; `lazy-chunks.spec.ts`: no first load asks for a sound or an address; budgets before and after; `design:build` with the states of its cards;
  - preview: `listen` in Chromium and Safari, and `/about` names both models (acceptance 10, its first half).
- **Spec:** `learning-sound.md` ("The kana details"), progress.md ("Kana details"), content.md ("Attribution and reporting"), navigation.md ("Screens"), quality.md ("Budgets", "Tests"); the book (a third icon); `docs/architecture/pages.md` and `quality-gates.md`.
- **Size:** about 600 lines.

### PR 6 — The sounds of a session

- **Branch:** `p10-06-session-sounds`. **Depends on:** PR 5, M3 on Android.
- **Goal:** D9, D10, `soundOn` of D6, the switch of D11, and of D18 `soundOff`, `fakeAudio()` and the latency test. Every kana is heard; none is asked by ear.
- **Approved cards:** the switch [in a session](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#session-line) and [in the other ones](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#session-line-elsewhere).
- **Done when:**
  - unit tests with `fakeAudio()` (acceptance 2): each row of the [spec's table](docs/spec/learning-sound.md#what-is-heard-in-a-session) but listening, after a right, a wrong and a revealed answer; the sound of an introduction waits for the end of the last one and for its file, and is dropped by an answer; nothing by itself with the switch off; the test silent; the `start` of the log says whether the switch was on;
  - unit tests (acceptance 8): with a sound that is missing, fails or is late the phases change at the times of a silent session;
  - unit tests of `soundGroups` and `askForSounds`: the order, `saveData`, the switch off and turned on; the switch survives "Reset progress" and changes no document (acceptance 6, the switch);
  - e2e: the first session plays あ as it appears; `listen` of the details sounds with the switch off (acceptance 7); `e2e:latency` with the switch on and off (acceptance 8);
  - budgets before and after; `design:build` with the states of its cards; preview: M3 (acceptance 9), its result in the description.
- **Spec:** `learning-sound.md` ("What is heard in a session", "Loading and playing"), learning.md ("Audio"), storage-sync.md ("Local storage (D18)"), frontend.md ("Loading"), quality.md ("Latency measurement"), architecture.md ("Key technical decisions"); the book (an icon alone); `docs/architecture/learn-session.md`, `learn-screens.md`, `entities.md` and a new `learn-sound.md`, because the first is at its size limit.
- **Size:** about 900 lines.

### PR 7 — The controls of the sound

- **Branch:** `p10-07-controls`. **Depends on:** PR 6.
- **Goal:** D15, `setLearnVoice` of D6, and `listen again` of D11 in an introduction. The hint of `sound` has its first sentence alone; PR 8 adds the second.
- **Approved cards:** [an introduction](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#introduction) and [its other forms](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#introduction-others); [the profile](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#profile) and [the same with the switch off](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#profile-others).
- **Done when:**
  - unit tests (acceptance 6): a press on either voice plays か in it, the chosen one too, by a click and by the arrows, also with the switch off; the last one pressed is heard; the voice goes with the next batch and arrives by a pull; a session that runs keeps its voice;
  - unit tests of an introduction: `Space` and the button play its sound again, a key held down once; neither is there with the switch off; no component renders;
  - budgets before and after; `design:build` with the states of its cards; the box of `Switch` is as high on a touch screen as with a mouse, its target 44px;
  - preview: both voices, then a session in the other one with `Space` in its introductions; the sound off here and on in another browser.
- **Spec:** `learning-sound.md` ("The voice and the switch", "The controls in a session"), navigation.md ("The profile"), learning-tasks.md ("Introductions and mnemonics"), frontend.md ("Keyboard"); the book (the speaker beside a romaji stands alone); the guides of `Switch` and `Segmented`; `docs/architecture/pages.md`, `entities.md` and `learn-screens.md`.
- **Size:** about 650 lines.

### PR 8 — Listening

- **Branch:** `p10-08-listening`. **Depends on:** PRs 3, 7.
- **Goal:** D13, `can't listen now` of D11, the row `by ear` of D14 and `answer()` of D18: the tasks by ear are on.
- **Approved cards:** [before the answer](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#listening), [right](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#listening-right), [wrong](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#listening-wrong), [wrong with the line on how the two differ](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#listening-wrong-line); the row `by ear` in [the details](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#details).
- **Done when:**
  - unit tests of the options (acceptance 4): their order, か among those of が, no two that sound the same, in either strictness, a recall when there are too few;
  - unit tests of the task (acceptance 2, its row): the event and its time from the start of the sound; after a wrong choice the right kana plays and each of the two cards plays its own; nothing in the page names the kana before the answer, in both languages;
  - unit tests of `can't listen now` (acceptance 5) by `Esc`, by the button and by the switch: no event, no error, the build か + ゛ in place of が under the same number, none by ear afterwards; the row `by ear` with answers and without;
  - e2e with `fakeSound`: a session by the keyboard alone, and one by taps (`@mobile`), each with a right, a wrong and a refused listening; both states of the held answer above 280px at 360px, in both languages;
  - budgets and `e2e:latency` before and after; `design:build` with the states of its cards;
  - preview: the first session asks by ear once four kana are introduced; in it `can't listen now`, and the switch turned off during a task by ear.
- **Spec:** `learning-sound.md` ("Listening", "The controls in a session"), learning-tasks.md ("Choices"), learning.md ("Recognition options"), learning-session.md ("The course of a session"), progress.md ("Kana details"); the book (the largest thing of a task by ear, and the speaker on a card that plays); `docs/architecture/learn-session.md`, `learn-screens.md` and `pages.md`.
- **Size:** about 900 lines.

### PR 9 — The mnemonics by ear

- **Branch:** `p10-09-mnemonics`. **Depends on:** PR 5, M4 before the merge.
- **Goal:** D17.
- **Done when:**
  - the description has the list with the decision on each text (acceptance 10, its second half);
  - the tests of the mnemonics pass, in both languages;
  - preview: the changed texts in the kana details.
- **Spec:** content.md ("Mnemonics"), if a rule comes out of it.
- **Size:** about 150 lines.

### PR 10 — The trial of the voices

- **Branch:** `p10-10-trial`. **Depends on:** M5 before the merge.
- **Goal:** D19.
- **Done when:**
  - the note has the result of every item in both voices, before and after the second reading, and says whether the trial has passed (acceptance 11, its first half);
  - the scripts make the same files again from the seeds of the note;
  - no sound and nothing of the dictionary is in the diff.
- **Spec:** the row of the note in the index of `docs/research/`; phases.md ("The trial of the voices": the result); quality.md and `learning-sound.md` ("Architecture notes") when a limit of D3 changes. If it fails, `learning-sound.md` and the backlog as well: part B goes there.
- **Size:** about 600 lines.

### PR 11 — The files of the words and the sentences

- **Branch:** `p10-11-word-sounds`. **Depends on:** PR 5, PR 10 with a trial that has passed, M6 before the merge.
- **Goal:** D20 and the limits of D3. No word is heard yet.
- **Done when:**
  - every row of `sounds.tsv` is `accepted` by the maintainer (acceptance 11);
  - unit tests of the build: a missing file, an extra one, two words of one name and a row not accepted stop it; the committed copies are those of the source;
  - unit tests: the names of the set; a word outside the set has no key, though its name is that of one inside (まま and ママ);
  - `check-budget.mjs` with the two limits; budgets before and after; the first load as before.
- **Spec:** content.md ("Output", "Build checks"), quality.md ("Budgets"), `learning-sound.md` ("Architecture notes"); `NOTICE.md`; `packages/content/README.md` and the README of `word-sounds`.
- **Size:** about 500 lines without the sounds and their tables.

### PR 12 — Words and sentences are heard

- **Branch:** `p10-12-words-heard`. **Depends on:** PRs 7, 11, M2 (part B).
- **Goal:** D21.
- **Approved cards:** [a rule introduction](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#rule); [the word card](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#word-card) and [its other states](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#word-card-others); [the line on a vowel](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#vowel) and [its other cases](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#vowel-others); a sentence at [its recall](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#sentence-recall), [its answer](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#sentence-answer) and [in other states](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#sentence-others), with [the line on a vowel](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#sentence-vowel).
- **Done when:**
  - unit tests for each line of ["Where words are heard"](docs/spec/learning-sound.md#where-words-are-heard): a word in the three sessions, in a word session before its question; both spellings; a word without a sound silent; the sound asked for when the task is shown, and skipped when it is late;
  - unit tests of the plan: an example with a sound before one without; without `sounding` the same tasks as before from the same seed;
  - unit tests of the line on a long or a silent vowel: each of the three once, none without a sound, one at a time, none as a fourth note, again after "Reset progress"; over the whole set, the words that have it;
  - unit tests of the word card: no `listen` before the reading, nor for a word outside the set;
  - e2e with `fakeSound`: a word session, and a reading with a sentence, whose two steps stay above 280px at 360px in both languages (acceptance 14);
  - budgets and `e2e:latency` before and after; `design:build` with the states of its cards; preview: take the placement test of hiragana, then a session, a word session and a word card.
- **Spec:** `learning-sound.md` ("Where words are heard", "Long and silent vowels"), learning-tasks.md ("Words"), learning-words.md ("The word session"), learning-sentences.md ("The steps of a sentence", "Screens"), progress.md ("The word card"); the book (the speaker of a sentence has no key); `docs/architecture/learn-session.md`, `learn-reading.md` and `pages.md`.
- **Size:** about 850 lines.

### PR 13 — `Which one did you hear?` in the plan

- **Branch:** `p10-13-pair-plan`. **Depends on:** PRs 3, 11.
- **Goal:** D22 and D23 without the loading. The app does not turn the feature on yet.
- **Done when:**
  - unit tests of the spellings: each rule and each exclusion of D22 on a word; over the whole set, no spelling with っ at the start, before a vowel or, in hiragana, before が, だ or ば, and the three of a task sound different (acceptance 12);
  - unit tests of the plan: at most two in a session, never in the closing slot or in one kept for a rule; a kana or a rule not introduced; a word left to the word session; one of each kind when there is one; `instead()` gives a word, or a task of the planner, under the same number;
  - without the feature the same tasks as before from the same seed; `run p10` with every word heard still meets its lines, its output in the description.
- **Spec:** `learning-sound.md` ("Which one did you hear?"), learning-session.md ("The session plan"), learning.md ("Constants"); `docs/architecture/model-plans.md`; the README of the simulator.
- **Size:** about 800 lines.

### PR 14 — `Which one did you hear?`

- **Branch:** `p10-14-pair`. **Depends on:** PRs 8, 12, 13.
- **Goal:** D24 and the loading of D23: the task is on.
- **Approved cards:** before the answer [with a short word](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#pair) and [with the longest](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#pair-long); [right](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#pair-right); wrong [with a short word](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#pair-wrong), [with the longest](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#pair-wrong-long) and [with the other two lines](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#pair-wrong-others).
- **Done when:**
  - unit tests: the event after a right and a wrong choice; the tick; no promise and nothing in the round; the three lines and the readings, in both languages; `can't listen now`; nothing in the page names the word before the answer;
  - a session with the task leaves the kana, the rules and the words of the state as they were (acceptance 12);
  - e2e with `fakeSound`: by the keyboard alone and by taps; the longest spelling above 280px at 360px, in both languages (acceptance 14);
  - budgets and `e2e:latency` before and after; `design:build` with the states of its cards;
  - preview: take the placement test of hiragana, then sessions until っ is introduced; the task comes after it.
- **Spec:** `learning-sound.md` ("Which one did you hear?"), learning-tasks.md ("Choices"); the guides of `OptionCard` (three rows) and `KanaTask` (the question and `can't listen now` beside the button on a phone); `docs/architecture/learn-session.md` and `learn-screens.md`.
- **Size:** about 700 lines.

### PR 15 — The new words asked by ear

- **Branch:** `p10-15-round-by-ear`. **Depends on:** PRs 8, 12.
- **Goal:** D25.
- **Approved cards:** [the question](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#ask) and [its answers](https://claude.ai/artifact/HbMxGLcJt4ZBPyU9hkntwA#ask-others), which are those of today.
- **Done when:**
  - unit tests (acceptance 13): the event is that of the same question with text, for a right, a wrong and an unknown answer; a missed word comes with its text; without a sound the round is that of today; `can't listen now` shows the text with the same options, and the next ones come with theirs;
  - nothing in the page names the word before the answer;
  - `run p13` prints what it printed;
  - e2e with `fakeSound`: a word session to its end; the question above 280px at 360px, in both languages (acceptance 14);
  - budgets before and after; `design:build` with the states of its cards; preview: take the placement test of hiragana, then `learn words`.
- **Spec:** `learning-sound.md` ("The round of a word session"), learning-words.md ("The word session"); `docs/architecture/learn-session.md` ("The word session") and `learn-screens.md`.
- **Size:** about 500 lines.

### PR 16 — Close P10

- **Branch:** `p10-16-close`. **Depends on:** PRs 9, 14, 15, M8.
- **Goal:** the [closing list](docs/guides/phase-plans.md#the-closing-pull-request).
- **Done when:**
  - the result of M8 for each sound in doubt is in the description;
  - every acceptance item has its test or check in the description; the item on a screen reader is checked by the texts of the live regions and the names of the controls;
  - `kana-sounds/tools/` and `listen.html` are gone; the README of `kana-sounds` names the last commit that has them and keeps what a new reading has to respect;
  - `learning-sound.md` says nothing "planned", and O15 is among the resolved items;
  - the maintainer has said which of the questions [after P10](docs/spec/open-items.md#after-p10) come before the release, and phases.md says so;
  - after the merge: M7, and the workbench is deleted.
- **Spec:** phases.md, `docs/history/p10.md` and `budgets.md`, open-items.md; the opening of `learning-sound.md` and the rows that call it planned in the indexes of the spec; the features in `README.md`.
- **Size:** about 400 lines.

## 8. Risks

- **An iPhone may stay silent** although WebKit played: the emulation has no silent mode and no other app. It was not at hand for M3, so this stays open while the next pull requests go on. A session without sound goes on as before, but from PR 8 a task by ear needs it: if the page believes that it plays, only `can't listen now` and the switch help until the check.
- **The session runtime nears its line** (22.30 of 25 KB with the prototype of listening, before its styles; 22.18 KB after PR 6, because the bundler put small chunks into it that a session loaded anyway). If a pull request finds it over, `ui/session-meaning.tsx`, which only a word session draws, moves to the chunk `session-words`, behind an accessor like `wordsEndScreen()`.
- **The first introduction comes before its sound** on a slow network. It then starts late, while the kana is still unanswered (D10), and nothing waits for it.
- **An unsent answer is lost by the reset** of PR 2. M1 comes before its merge.
- **The answer leaks into the page:** a name, an attribute or the address of a file beside the button. PRs 8, 14 and 15 each have a test that reads the whole page.
- **The voices misread words,** or say them with another accent. The trial shows it before any code of part B, the dictionary catches what the ear misses, and no file enters the set unheard.
- **The repository grows** by the 984 files of part B, about 12 MB by the [sizes of the trial](docs/research/2026-12-30-p10-word-voices.md#the-sizes).
- **The browser tests of today** expect sessions without listening. They keep the switch off (D18); only the tests that need a sound turn it on.
