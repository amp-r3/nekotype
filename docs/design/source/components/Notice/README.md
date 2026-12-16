# Notice

One status line. Used for: the revealed romaji, the next step after a wrong option, keyboard layout and IME, a task started over, loading and load errors, storage unavailable, sync status, a sign-in that did not finish, a failed request inside a dialog.

- `ui-label`, `fur-dim`, no fill and no icons, `role="status"`.
- `reserve` — the space is held even when there is no notice: nothing shifts when one appears.
- `action` — one link or a `secondary` `sm` button at the end of the line (`retry`, `sign in again`).

**States**

| state | look | example (en / ru) |
| --- | --- | --- |
| default | `fur-dim` | `switch your keyboard layout to English` / `переключите раскладку на английскую` |
| `reveal` | `mono-romaji`; `lead` in `fur-dim`, romaji in `eye` | `revealed: kotoba` / `ответ: kotoba` |
| `loading` | `fur-dim`, static text, no animation | `loading your progress…` / `загрузка прогресса…`, `loading…` / `загрузка…` |
| `tone="miss"` + retry | `miss` text, `secondary` retry button | `failed to load. check the connection and try again.` / `не удалось загрузить. проверьте соединение.` |

- The revealed romaji is `eye`: it is the answer for the current position, the same family as the romaji buffer, and appears only when the user presses `Esc`. It shares the task's notice line with the layout and IME notices; one at a time.
- `tone="miss"` — only for an error or a state that blocks an action (load failed, sync blocked, sign-in failed, a request that failed).
- Loading text does not pulse: the ellipsis says "in progress"; motion would be decoration (see decisions.md).
- In a learning task (`KanaTask`) the notice line sits under the task, reserved, `control-h-sm` high; an introduction with a mnemonic reserves two lines of `ui-body` and shows the `Mnemonic` there until a layout or IME notice takes the line (decision 185); a recall, a build, a word and a run reserve the same two lines from the start (decision 210). One at a time: after `Esc` or the `I don't know` button in recall, a build, a word or a run the `Mnemonic` of the kana, with `revealed: nu` / `ответ: nu` (`reveal`) kept for a screen reader only — or shown, for a kana without a mnemonic (っ, ー, the part not loaded) and in a row of the test; the key line then reads `type nu`, decision 206; layout and IME notices (`turn off the Japanese input method (IME): Nekotype converts romaji itself` / `выключите японский метод ввода (IME): Nekotype сам превращает ромадзи в кану`, decision 223); `the task started over: the tab was hidden` / `задание заново: вкладка была скрыта`. While an answer waits for `Enter` the line is not shown: the feedback lines take its place and `next` stands in the key line (decision 160).
- The session summary is a lazy chunk: `loading…` / `загрузка…`, or `failed to load. check the connection and try again.` with `retry`; `continue` and `Enter` work in both states.
- `/progress` (decision 130): `loading…` or the load error with `retry` under the title, in place of the blocks; `no answers in this period` / `за этот период ответов нет` with the action `show all time` / `показать всё время` (default tone: nothing is blocked).
- `/profile`, after `reset progress` (decision 222), in a reserved line under the reset row until the next navigation: `progress is reset` / `прогресс сброшен` (default tone); `tone="miss"` — `failed to reset. try again.` / `не удалось сбросить. попробуйте ещё раз.`
- `/profile`, sync status, in the line under the name after `via GitHub · ` (default tone unless noted; decision 190): `synced` / `синхронизировано`; `pending` / `ждёт отправки`; `offline` / `нет сети`; `session expired` / `сессия истекла` with the action `sign in again` / `войти снова`; `tone="miss"` — `sync is paused until the next app update` / `синхронизация приостановлена до обновления приложения`.
- `/`, after a sign-in that did not finish (decision 119), in the screen's reserved line until the next navigation: `sign-in was cancelled` / `вход отменён` (default tone); `tone="miss"` — `sign-in failed. try again in your profile.` / `вход не удался. повторите в профиле.` No action. The line shows one notice, in this order: the load error, storage unavailable, the sign-in notice.
- Inside a dialog (decisions 116, 122, 127): one reserved line in the actions row, left of the buttons (`Dialog` `note`), two lines high; its own row above the buttons below 640px. Delete account — `failed to delete. check the connection and try again.` / `не удалось удалить. проверьте соединение.`
- Lazy chunks (the session summary — ADR 057) and lazy routes (`/progress`, `/profile`, `/about`) show the same loading and error in the chunk's place. The primary button (`continue`) and `Enter` work in both states.
