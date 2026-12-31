# The sound of a session

Part of the [architecture description](README.md) of the current code: how `pages/learn` plays the kana of a session. What is heard and when is in [the spec](../spec/learning-sound.md#what-is-heard-in-a-session); the player and the files of the voices are in [entities](entities.md#entitiesprompt).

## In the core

- A mechanic says it twice: `BuiltTask.sound` is the kana heard when the task is shown (an introduction), and `key` of its answer the kana heard when the answer ends, null for an introduction, a word, a run and a rule.
- The first `attach` of a task with a `sound` waits `audio.left()` through the `Scheduler` and plays it with `late`, true while the task waits for its answer. An answer, `leave()` and the switch turned off drop what waits; the last two stop the sound too.
- `listen()` (`listen again`) plays that sound once more, with `late` as at first, and drops the one that still waits. `hears` is the switch on, a task with a `sound` and no answer yet; Space (`lib/use-session-input.ts`) reads it. The speaker of the frame follows the switch alone, so an answer renders nothing for it, and `listen()` is then nothing.
- `toggleSound()` turns the switch by `setSound` of the deps and reads it as `soundOn`; the core asks for no file.

## Loading

- The runtime's `askForSounds()` is called by the idle prefetch of `session-loader.ts`, by every opening of a session but a test, and, from the first of those calls, whenever the switch is turned on, in the profile too (`askWhenTurnedOn`): `lib/ask-for-sounds.ts` waits for the learn store and loads the two groups of `lib/sound-groups.ts` one after the other.
- `lib/audio.ts` has the providers: `voiceAudio(voice)` over `loadSounds` of `entities/prompt`, which keeps the last `late` sound until the voice is in, and `silentAudio` of a placement test. The page calls `openAudio()` in the press that starts a session, with the focus of the field, since the runtime may still be loading.
- The runtime imports `loadSounds` statically, unlike the rest of `entities/prompt`: by `import()` the bundler merged the chunks of the home and of the report dialog, and each loaded code it does not run.

## The switch

- `SoundSwitch` (`ui/session-sound.tsx`) is `barEnd` of `KanaTask`, before `leave`, in every session but a test. It reads `soundOn` of `entities/settings` itself, so a press renders nothing else, and calls `toggleSound()`.
- Its press leaves the field its focus, as every button of the task frame does.
