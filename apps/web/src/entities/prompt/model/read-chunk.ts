import { isObject } from '@nekotype/shared/runtime';

// Reading a chunk of a hand-written table: a field of another shape is an error of the build.

/** A text in the languages of the interface. */
export type Texts = { readonly en: string; readonly ru: string };

export function broken(): never {
  throw new Error('A content chunk has another shape');
}

export function object(value: unknown): Record<string, unknown> {
  return isObject(value) ? value : broken();
}

export function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : broken();
}

export function string(value: unknown): string {
  return typeof value === 'string' ? value : broken();
}

export const strings = (value: unknown): readonly string[] => list(value).map(string);

export function texts(value: unknown): Texts {
  const { en, ru } = object(value);
  return { en: string(en), ru: string(ru) };
}

/** The languages `value` writes, each read by `read`; a chunk leaves out an empty field. */
export function perLanguage<T>(
  value: unknown,
  read: (written: unknown) => T,
): Partial<Record<keyof Texts, T>> {
  const out: Partial<Record<keyof Texts, T>> = {};
  if (value === undefined) return out;
  const written = object(value);
  for (const language of ['en', 'ru'] as const) {
    if (written[language] !== undefined) out[language] = read(written[language]);
  }
  return out;
}

export function number(value: unknown): number {
  return typeof value === 'number' ? value : broken();
}
