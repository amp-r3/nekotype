# ADR 143: Log and Sync Format 7: the Facts of a Session, the Word by Ear and Schema 11

- **Context:** P10 brings sound ([Learning: sound](../spec/learning-sound.md); [P10 plan](../../p10-plan.md), D4). Its word by ear needs an event, its voice a setting, and no code of the app ever wrote the task `dictation` ([ADR 141](141-sound-tasks-listening-words-by-ear-and-no-dictation.md)). The log also could not say whether the sound or the mnemonics help: it did not know whether either was there ([the questions it can and cannot answer](../research/2026-12-30-questions-after-p10.md#what-the-log-does-not-hold)). On 2026-12-30 the maintainer decided what it gets (O21).
- **Decision:**
  1. **The facts of a session:** `start`, `words` and `test` take `facts`, `{ sound, lang, touch }`: whether the switch of the sound was on, the language of the interface as two letters, and whether the main pointer was a finger. Encoded as three fields at the end of the event: `[dt, 's', tz, sound, lang, touch]`. They are read when the session starts, for a test with its first row.
  2. **The mnemonic of an introduction:** an `intro` of a kana says whether the introduction had one, as a last field, 0 or 1. A rule and a word have none.
  3. **No rule reads them.** The fold, the grades and the plan give the same with and without them.
  4. **`pair` is the word by ear:** `k` is the kana or the rule in which the spellings differ, `w` the text of the word. It is a task and an answer of the day, and moves no memory, rule or confusion.
  5. **`dictation` leaves the tasks.**
  6. **The settings:** `learn.voice`, `calm` or `male`, takes the place of `learn.sound`. The client reads an older document without `sound` and with the voice `calm`; the server is strict with a batch and passes on what it holds.
  7. **Sync format 7 and IndexedDB schema 11,** changed as in [ADR 139](139-log-and-sync-format-6-and-the-meaning-event.md), points 5 and 6: any other `v` is `400`, the local data are reset ([ADR 061](061-schema-reset-before-release.md)), and there is no D1 migration, because a page of format 6 is a page of format 7. An event without the new fields does not say; it does not say "no".
- **Justification:**
  - The facts cost about 9 bytes a session and 2 an introduction while the format changes anyway. Later it would cost another format, and the answers given before would never have it.
  - The facts stand on the session, not on each answer: they hardly change within one, and an answer finds its session by its device and its time.
  - `touch` and two letters are all that is asked of the browser: no model, version or size of a screen, which would describe the person and answer none of the questions.
- **Rejected alternatives:**
  - _Only the sound and the mnemonic:_ nobody could compare the mnemonics of the two languages, nor tell the slips of a phone from those of a keyboard.
  - _No facts:_ O13 would stay without an answer.
  - _The switch at every answer:_ more bytes on every answer for the sessions in which it is turned. The comparison is between sessions.
- **Consequences:**
  - A device not synced before the update loses what it had not sent, and a tab of format 6 gets `400` until it is reloaded.
  - The sound is `false` until the sounds of a session play, planned (P10).
  - The description of the stored data on `/about` (P14) names the facts.
- **Status:** In force. Amends [ADR 139](139-log-and-sync-format-6-and-the-meaning-event.md) (the sync format, the schema and the introduction).
