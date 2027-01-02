export const BUDGETS: {
  readonly htmlGzipKb: number;
  readonly initialJsGzipKb: number;
  readonly initialCssGzipKb: number;
  readonly fontKb: number;
  readonly totalFirstLoadKb: number;
  readonly lazyRouteGzipKb: number;
  readonly kanaSoundKb: number;
  readonly wordSoundKb: number;
  readonly sentenceSoundKb: number;
};

export const PROBE_MARKER: string;

export const SIGNALS_MARKER: string;

export function checkBudget(distDir: string): {
  readonly lines: readonly string[];
  readonly failures: readonly string[];
};

export const SYNC_ENTRY: string;

export const DETAILS_ENTRY: string;
export const WORD_CARD_ENTRY: string;
export const SENTENCES_ENTRY: string;
export const MNEMONICS_ENTRIES: readonly string[];

export const MODEL_CHUNK: string;
export const SESSION_PLAN_CHUNK: string;
