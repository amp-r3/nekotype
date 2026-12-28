import type * as React from 'react';

/* ================= Notices ================= */
export interface NoticeProps {
  children?: React.ReactNode;
  /** Romaji line in mono-romaji. */
  mono?: boolean;
  /** Revealed romaji: `lead` in fur-dim, the romaji in eye. */
  reveal?: boolean;
  lead?: React.ReactNode;
  /** Loading: static text, no animation; sets aria-busy. */
  loading?: boolean;
  tone?: 'default' | 'miss';
  /** Keep the slot's height when empty so the text never jumps. */
  reserve?: boolean;
  /** Trailing action: a `sign in again` link or a secondary `retry` button. */
  action?: React.ReactNode;
  role?: 'status' | 'alert';
  className?: string;
}
export declare function Notice(props: NoticeProps): React.ReactElement;

export interface KbdProps { children: React.ReactNode; /** No keycap border — inside buttons. */ bare?: boolean; className?: string }
export declare function Kbd(props: KbdProps): React.ReactElement;

export interface DialogProps {
  open: boolean;
  onClose?: () => void;
  title: React.ReactNode;
  children?: React.ReactNode;
  /** Buttons, safe action first — it receives initial focus. */
  actions?: React.ReactNode[];
  /** The reserved line of a dialog with a request (a `Notice` with `reserve`): in the actions row, left of the buttons; its own row below 640px (decision 127). */
  note?: React.ReactNode;
  /** Render in place without a modal backdrop (docs only). */
  inline?: boolean;
  /** aria-label of the ✕ close button (shown when onClose is set). */
  closeLabel?: string;
  className?: string;
}
export declare function Dialog(props: DialogProps): React.ReactElement;

/* ================= Controls ================= */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** In code: 'ghost' = 'text'. */
  variant?: 'primary' | 'secondary' | 'text' | 'danger';
  /** lg = control-h with space-6 padding (continue, home). */
  size?: 'sm' | 'md' | 'lg';
  /** Linear, 24 grid, stroke 2, always next to a label. */
  icon?: 'reset' | 'play';
  /** Key hint after the label: 'enter'. */
  hint?: string;
}
export declare function Button(props: ButtonProps): React.ReactElement;

export interface SegmentedOption { value: string | number; label: React.ReactNode; disabled?: boolean }
export interface SegmentedProps {
  options: SegmentedOption[];
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (value: string | number) => void;
  label: string;
  mono?: boolean;
  className?: string;
}
export declare function Segmented(props: SegmentedProps): React.ReactElement;

export interface SwitchProps { label: React.ReactNode; description?: React.ReactNode; checked?: boolean; defaultChecked?: boolean; onChange?: (checked: boolean) => void; disabled?: boolean; className?: string }
export declare function Switch(props: SwitchProps): React.ReactElement;

export interface FieldProps { label?: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode }
export interface InputProps extends FieldProps, React.InputHTMLAttributes<HTMLInputElement> { mono?: boolean }
export declare function Input(props: InputProps): React.ReactElement;
/** The multi-line field: the comment of the report dialog (decision 167). */
export interface TextareaProps extends FieldProps, React.TextareaHTMLAttributes<HTMLTextAreaElement> { rows?: number }
export declare function Textarea(props: TextareaProps): React.ReactElement;
/** One choice of a few; none chosen in advance (decision 167). */
export interface RadioGroupProps { label: React.ReactNode; options: { value: string; label: React.ReactNode }[]; value: string | null; onChange?: (value: string) => void; disabled?: boolean }
export declare function RadioGroup(props: RadioGroupProps): React.ReactElement;

export interface TooltipProps { label: React.ReactNode; side?: 'top' | 'bottom'; open?: boolean; children: React.ReactElement }
export declare function Tooltip(props: TooltipProps): React.ReactElement;

/* ================= Stats ================= */
export interface StatProps { label: React.ReactNode; value: React.ReactNode; unit?: string; note?: React.ReactNode; className?: string }
export declare function Stat(props: StatProps): React.ReactElement;

/** One day (or one week) on the chart: lo–hi is the bar, mid the tick. */
export interface ChartRange { x: number; lo: number; hi: number; mid: number; tip: string[] }
/** The answer-time chart of /progress (decisions 109, 130, 157). The page computes the series; the chart only draws. */
export interface ResultChartProps {
  /** One bar per day or per week. */
  ranges: ChartRange[];
  /** Number of bar slots on the x axis (days or weeks in the domain): sets the bar width. */
  slots?: number;
  xDomain: [number, number];
  /** false = no x labels (a chart stacked over another one). */
  xTicks?: { x: number; label: string }[] | false;
  /** The y axis covers the bars: steps of 250, 500, 1000, 2000 or 5000 ms, at most four intervals, the top above the highest bar (decision 157). */
  yDomain: [number, number];
  yTicks?: number[];
  yFormat?: (v: number) => string;
  height?: number;
  axisWidth?: number;
  /** Index of the bar under the cursor (controlled; previews). */
  cursor?: number;
  label?: string;
  className?: string;
}
export declare function ResultChart(props: ResultChartProps): React.ReactElement;

/** One local day: its tasks, both tracks, as a session counts them (`dayTasks`, decision 217); 0 for a day without an answer. */
export interface ActivityDay { day: string; tasks: number; /** An active day without a recall answer (recognition only): step 1. */ active?: boolean; /** A day of the current streak: a dot in the cell's ink. */ run?: boolean }
export interface ActivityMapLabels { label: string; less: string; more: string; today: string; run: string; months: string[]; /** Monday first. */ weekdays: string[]; tip: (d: ActivityDay, date: string) => string[] }
export interface ActivityMapProps {
  /** Any order, days without an entry are empty. */
  days: ActivityDay[];
  /** ISO date of the last cell. */
  today: string;
  /** The map fills its width (decision 137): as many weeks as fit at `minCell`, at most `maxWeeks` (default 26); the cells grow to the edge, at most `maxCell`. */
  maxWeeks?: number;
  /** Smallest cell, px; default 16 (space-4). */
  minCell?: number;
  /** Largest cell, px; default 28. */
  maxCell?: number;
  /** Lower bounds of the five steps; default [1, 10, 25, 50, 100]. */
  thresholds?: number[];
  labels?: Partial<ActivityMapLabels>;
  className?: string;
}
export declare function ActivityMap(props: ActivityMapProps): React.ReactElement;

/** An introduced kana's datum. A kana without a datum is locked (not introduced). */
export interface KanaState {
  /** learned and mastered: learned, stability under 21 days or from 21 days. */
  state: 'learning' | 'learned' | 'mastered';
  /** The review comes before the next session. A mark over learned or mastered, not a state; ignored on learning. */
  due: boolean;
  /** ISO date of the next review; learned and mastered only. */
  next: string | null;
  /** Median answer time of the last 10 recall answers, ms. */
  median: number;
  /** Accuracy of the last 10 recall answers, %. */
  acc: number;
  /** Recall answers among the last 10; 0 = introduced, no recall answer yet. */
  answers: number;
  /** Kana given instead of this one in recognition and recall: [kana, count]. */
  mixups: [string, number][];
  /** Recognition: [correct, total]. */
  recog: [number, number];
}
/** The kana table of a track on `/progress`. */
export interface KanaChartProps {
  script?: 'hiragana' | 'katakana';
  /** Keyed by kana. */
  data: Record<string, KanaState>;
  /** Canonical romaji of a kana (engine table, first `ime` spelling). */
  romaji?: (kana: string) => string;
  /** Activation of an introduced kana (click, tap, Enter, Space): the page opens its details in a Dialog (decision 147). A locked kana calls nothing. */
  onOpen?: (kana: string) => void;
  /** The locked kana that opens next — its tooltip adds `opens next`. */
  opensNext?: string | null;
  /** The test's result: the row learning starts from — its head eye, no caret (decisions 184, 214). */
  startRow?: string | null;
  label: string;
  /** Tooltip language (lang attribute). */
  lang?: string;
  labels?: Record<string, string | ((...a: any[]) => string)>;
  className?: string;
}
export declare function KanaChart(props: KanaChartProps): React.ReactElement;
/** Tooltip and aria-label lines of a kana. */
export declare function kanaStateLines(kana: string, data: KanaState | undefined, labels: Record<string, any>, romaji?: (k: string) => string, opensNext?: string | null): string[];
/** True when the review-due mark applies: `due` on a learned or mastered kana. */
export declare function isDue(data: KanaState | undefined): boolean;
/* ---------- KanaTask: one task of a learning session ---------- */
export interface TaskController {
  /** recall: pending romaji under the kana. */
  setBuffer(s: string): void;
  /** The rejected keys since the last accepted one, in miss after the buffer ('' clears); an introduction marks its next letter (decision 205). */
  setMissed(s: string): void;
  /** introduction: n letters of the ghost hint typed. */
  type(n: number): void;
  /** Rejected key: 120ms miss flash of the caret. */
  reject(): void;
  /** The answer is complete. The session holds it 400ms (recall, correct recognition); keys during the hold are ignored. */
  finish(result: 'correct' | 'miss'): void;
  /** The task starts over (the tab was hidden): input cleared; recorded errors stay. */
  reset(): void;
  setWindowFocus(on: boolean): void;
  setInputFocus(on: boolean): void;
  measure(): void;
  readonly kind: 'introduction' | 'recall' | 'recognition' | 'word' | 'break';
  destroy(): void;
}
export interface KanaTaskProps {
  /** `word`: a typed task whose stage the consumer draws (KanaWord, KanaParts); `break`: a screen of its own (the round, the closing word). */
  kind: 'introduction' | 'recall' | 'recognition' | 'word' | 'break';
  /** introduction, recall. */
  kana?: string;
  /** introduction: the ghost hint; recognition: the prompt. */
  romaji?: string;
  /** recognition: a kana as the prompt (transfer, hiragana or katakana?). */
  promptKana?: string;
  /** The kind's caption over the prompt (decision 159); default `new kana` (introduction), `which kana is it?` (recognition), none (recall). */
  caption?: React.ReactNode | null;
  /** The check of a word: below 640px the caption takes no line, a screen reader still hears it (decision 227). */
  quietCaption?: boolean;
  /** introduction: the kana's row under the ghost hint. */
  row?: { kana: string[]; known?: string[] };
  /** A custom stage: a word, a run, a rule's example, a build, a transfer, a break's content. */
  stage?: React.ReactNode;
  /** The session line and its ticks; `misses`: 0-based numbers of the tasks answered wrong (decision 149); `round` adds the round's ticks after a gap (162). */
  session: { kind: 'learning' | 'words' | 'reading'; n: number; total: number; misses?: number[]; round?: { n: number; size: number; misses?: number[] } };
  /** The session line's text, in place of `7 of 30` (the round's screen: `round · 3 kana`). */
  progress?: React.ReactNode;
  /** The verdict once answered; `wrong` turns the card's border miss-dim (decision 160). */
  answered?: 'right' | 'slip' | 'wrong' | null;
  /** recall answered wrong: the learner's kana left of the right one, in the stage. */
  compare?: { yours?: string | null; yoursRomaji?: string | null; romaji: string; label?: string };
  /** The lines under the card (role status): the pair as an sr-only sentence, the difference, a rule, a find-the-error line. */
  feedback?: React.ReactNode;
  /** `ぬ comes back at the end of the session`: under the card; below 640px in the key line, unless `footEnd` stands there. */
  promise?: React.ReactNode;
  /** The answer waits for Enter, Space or a click: `next` in the key line, no notice line. */
  held?: boolean;
  /** Held: a second action beside `next`, a key and its label (`1 I already know it`); a text button on the left under pointer: coarse
   *  (decision 230). */
  second?: { hint: string; label: string; onClick?: () => void };
  /** The end of the key line: `report a problem` (decision 167). */
  footEnd?: React.ReactNode;
  /** The whole key line, in place of the hints and `footEnd`: under the two answers of a sentence `report a problem` alone (decision 257).
   *  With `options.answers` and no `foot` the key line has nothing but, below 640px, the promise. */
  foot?: React.ReactNode;
  /** recognition: the number of columns (2, 3), larger kana (contrast), find the error; `romaji` keeps the line under each kana of
   *  recognition, contrast and transfer, beside the kana below 640px (decision 211); `meaning`: four meanings of a word two by two,
   *  and `esc I don't know` in the key line until the answer (decisions 226, 228). `answers`, with the kind `word`: under a sentence one
   *  card, `show the translation`, at the recall, then its two answers in the same place (decisions 257, 259). */
  options?: { count?: 2 | 3; large?: boolean; find?: boolean; romaji?: boolean; meaning?: boolean; answers?: boolean };
  /** Content of the reserved notice line (a Notice). */
  notice?: React.ReactNode;
  /** With `options.answers`: the question over the two answers of a sentence, `is it clear now?` (decision 262); left out at the recall. */
  question?: string;
  /** recognition, and a sentence with `options.answers`: the OptionCards. */
  children?: React.ReactNode;
  /** Previews: the place of a later phase's task type (decision 152). */
  later?: React.ReactNode;
  onLeave?: () => void;
  /** 2: an introduction with a mnemonic (decision 185), and from the start a recall, a build, a word and a run (decision 210) — the notice line
   *  reserves two lines of ui-body; below 640px an introduction's row moves into the caption line. A row of the test keeps 1. */
  noticeLines?: 1 | 2;
  /** The romaji Esc showed (recall, word): the key line reads `type nu` in place of `esc I don't know this kana` (decision 206). */
  revealed?: string | null;
  /** A rejected key stands after the buffer (recall, word): the key line reads `enter show the answer` in place of `esc I don't know this kana`,
   *  except under pointer: coarse (decision 209). In the app a ReadonlySignal<boolean>. */
  rejected?: boolean;
  /** pointer: coarse: the `I don't know` button. */
  onShow?: () => void;
  /** pointer: coarse: the `next` button of a held answer. */
  onNext?: () => void;
  coarse?: boolean;
  label?: string;
  optionsLabel?: string;
  labels?: Partial<Record<'learning' | 'words' | 'round' | 'of' | 'newKana' | 'which' | 'show' | 'showTouch' | 'showAnswer' | 'type' | 'blur' | 'focus' | 'leave' | 'next' | 'typed', string>>;
  onReady?: (ctl: TaskController) => void;
  onRender?: () => void;
  className?: string;
}
export declare const KanaTask: React.ForwardRefExoticComponent<KanaTaskProps & React.RefAttributes<{ current: TaskController | null }>>;
export declare function createTaskController(root: HTMLElement): TaskController;
/** true under (pointer: coarse). */
export declare function useCoarse(): boolean;

export declare function Icon(props: { name: 'reset' | 'play'; className?: string }): React.ReactElement;

/* ================= Learning ================= */
export interface OptionCardProps {
  /** 1–4, or `enter`: the key that picks it; without it the card shows no key (the pair after a wrong meaning). */
  n?: number | 'enter';
  children: React.ReactNode;
  /** Content is kana (jp-test-sm) rather than romaji (mono-stat). */
  kana?: boolean;
  state?: 'idle' | 'correct' | 'wrong' | 'reveal';
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  /** find the error: the romaji the kana wears, under it (decision 171); recognition, contrast, transfer: the romaji after a wrong
   *  choice, else a no-break space (decision 211). */
  sub?: React.ReactNode;
  /** hiragana or katakana?: a word in ui-heading instead of a kana (decision 172). */
  text?: boolean;
  /** The meaning of a word: one line of ui-body from the left, two at most below 640px (decision 226); an answer of a sentence (257). */
  meaning?: boolean;
  /** With `meaning`: what follows the answer, under its label (ui-caption, fur-dim); below 640px a screen reader alone hears it
   *  (decisions 262, 264). */
  detail?: string;
  /** The name over the card after a wrong meaning: `you chose`, `the right meaning` (decision 229). */
  caption?: string;
}
export declare function OptionCard(props: OptionCardProps): React.ReactElement;

/* ================= The stages of P9 (decisions 163–174) ================= */
export interface KanaWordProps {
  /** The kana by reading token; a merged っX is one token. */
  tokens: string[];
  /** The token being typed: the caret before it, the buffer under it. */
  cur?: number;
  buffer?: string;
  /** Rejected keys after the buffer, in miss (decision 205). */
  missed?: string;
  /** Per token: `wrong` (miss), `rule` (its っ or ー in miss), `eye` (a rule's mark in an example). */
  marks?: Record<number, 'wrong' | 'rule' | 'eye'>;
  done?: boolean;
  reading?: string;
  /** After the answer only: English, or for a word of the set in the interface's language (meaningLang). */
  meaning?: React.ReactNode | null;
  meaningLang?: string;
  /** The line stands in for the meaning: `the meaning comes later` (decision 227). */
  meaningDim?: boolean;
  /** After the answer: lines under the meaning, fur-dim: how a particle is read (decision 252). */
  lines?: React.ReactNode[];
  /** A fluency run: one wrapping line, jp-test-sm (22px below 640px). */
  run?: boolean;
  /** A row of the placement test: jp-solo (jp-solo-sm from 7 characters, jp-test-sm from 9), jp-cell below 640px; typed kana keep fur (decision 183). */
  place?: boolean;
  /** A rule's example: the ghost hint and the letters the mark gives. */
  ghost?: { text: string; marks?: number[] };
  /** A rule's line under the example. */
  note?: React.ReactNode;
  label?: string;
}
export declare function KanaWord(props: KanaWordProps): React.ReactElement;
export interface KanaLineProps {
  /** The line by word: the kana of a word with its particles, endings and mark, by reading token, and the reading of the group. */
  groups: { tokens: string[]; reading: string }[];
  /** The token being typed, counted over the whole line. */
  cur?: number;
  buffer?: string;
  missed?: string;
  /** Per token, counted over the whole line. */
  marks?: Record<number, 'wrong'>;
  done?: boolean;
  /** The recall: the cat asks `what does it mean?`, under it what to do (decision 259). */
  ask?: { title: string; text: string };
  /** The translation (decision 261). */
  meaning?: React.ReactNode | null;
  meaningLang?: string;
  /** Under the translation, in two columns: the form, the note, the particle; at most three (decision 261). `plain`: the term is a word
   *  of the interface (`literally`), not kana. */
  notes?: { term: string; text: React.ReactNode; plain?: boolean }[];
  label?: string;
}
export declare function KanaLine(props: KanaLineProps): React.ReactElement;
export interface KanaPartsProps {
  items: ({ kana: string; tone?: 'dim' | 'q' | 'new' } | { op: '+' | '→' } | { node: React.ReactNode })[];
  typing?: boolean;
  buffer?: string;
  /** Rejected keys after the buffer, in miss (decision 205). */
  missed?: string;
  ghost?: string;
  reading?: string;
}
export declare function KanaParts(props: KanaPartsProps): React.ReactElement;
/** The mnemonic of a kana (decisions 185, 186): ui-body, fur-dim; a kana inside the text in its own font and fur. */
export interface MnemonicProps { text: string; className?: string }
export declare function Mnemonic(props: MnemonicProps): React.ReactElement;
/** KanjiVG centre lines in a 109 × 109 box. */
export interface StrokeGlyph { s: string[]; n?: [number, number][]; small?: boolean; kept?: number[] }
export interface StrokesProps { glyphs: StrokeGlyph[]; numbers?: boolean; boxed?: boolean; size?: 'md' | 'sm' | 'origin'; still?: boolean;
  /** A new value draws again; above 0 the learner asked for it, so it draws under reduced motion too (decision 188). */
  run?: number; label?: string }
export declare function Strokes(props: StrokesProps): React.ReactElement;
/** The stroke order of a kana in its details; `glyphs` null while the data loads or after a failure (the place keeps its size). */
export interface StrokeOrderProps { glyphs: StrokeGlyph[] | null; label?: string;
  /** `draw` / `как писать`: draws the strokes, under reduced motion too (decision 188). */
  drawLabel?: string; still?: boolean;
  /** Right of the boxes, `draw` under it (the kana details: `how to remember` and the Mnemonic, decision 186). */
  aside?: React.ReactNode }
export declare function StrokeOrder(props: StrokeOrderProps): React.ReactElement;
/** The pen of the strokes: units of the 109 box per ms, the shortest stroke and the lift between strokes, in ms. */
export declare const PEN: { speed: 0.16; min: 260; lift: 140 };


/* ================= Shell ================= */
export interface NavItem { id: string; label: React.ReactNode; href?: string }
export interface NavProps {
  items: NavItem[];
  active?: string | null;
  lang?: 'en' | 'ru';
  onLang?: (lang: 'en' | 'ru') => void;
  /** Sign-in link label (leads to /profile); null hides it (signed in, preview environments). */
  loginLabel?: string | null;
  onNavigate?: (id: string) => void;
  label?: string;
  langLabel?: string;
  homeHref?: string;
  homeLabel?: string;
  className?: string;
}
export declare function Nav(props: NavProps): React.ReactElement;

export interface FooterProps { links: { id: string; label: React.ReactNode; href?: string; onClick?: () => void }[] }
export declare function Footer(props: FooterProps): React.ReactElement;

/** `content` stands on the screen of the closing word (decision 165); `grumpy` is drawn and has no place yet (decision 98). */
export type CatMood = 'neutral' | 'sleep' | 'content' | 'grumpy';
export interface CatProps {
  mood?: CatMood;
  mark?: boolean;
  size?: number;
  label?: string;
  className?: string;
}
export declare function Cat(props: CatProps): React.ReactElement;

export interface EmptyStateProps { title: React.ReactNode; text?: React.ReactNode; action?: React.ReactNode; mood?: 'sleep' | 'neutral'; size?: number; className?: string }
export declare function EmptyState(props: EmptyStateProps): React.ReactElement;

export declare function useNarrow(): boolean;

export interface KanaRow { group: 'base' | 'voiced' | 'combo' | 'ext'; id: string; head: string; hira: (string | null)[] | null; kata: (string | null)[] }
/** Rows of a track in table order: hiragana 26, katakana 31 (`'both'` = 31). */
export declare function kanaRows(script: 'hiragana' | 'katakana' | 'both'): KanaRow[];
/** Every kana of a track: hiragana 104, katakana 125. */
export declare function kanaOf(script: 'hiragana' | 'katakana'): string[];

declare global {
  interface Window {
    Nekotype: {
      Notice: typeof Notice; Kbd: typeof Kbd; Dialog: typeof Dialog; Button: typeof Button; Segmented: typeof Segmented;
      Switch: typeof Switch; Input: typeof Input; Tooltip: typeof Tooltip;
      Stat: typeof Stat; ResultChart: typeof ResultChart; ActivityMap: typeof ActivityMap;
      KanaChart: typeof KanaChart; OptionCard: typeof OptionCard;
      Nav: typeof Nav; Footer: typeof Footer; Cat: typeof Cat; EmptyState: typeof EmptyState;
      useNarrow: typeof useNarrow; kanaRows: typeof kanaRows; kanaOf: typeof kanaOf;
      kanaStateLines: typeof kanaStateLines; isDue: typeof isDue; Icon: typeof Icon; Mnemonic: typeof Mnemonic; KanaTask: typeof KanaTask; createTaskController: typeof createTaskController; useCoarse: typeof useCoarse;
    };
  }
}
