import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// A browser test that waits in real time is paid for in every run of CI (docs/spec/quality.md,
// "Time in e2e"; ADR 145). What has to wait, or to take longer than the limit of a test, stands here
// with its reason and the number of its calls; any other call fails, and so does an entry whose call
// is gone.
const ALLOWED: readonly {
  readonly file: string;
  readonly call: string;
  readonly times: number;
  readonly why: string;
}[] = [
  {
    file: 'back.spec.ts',
    call: 'test.setTimeout',
    times: 1,
    why: 'the one whole session in real time',
  },
  {
    file: 'home-cost.spec.ts',
    call: 'test.setTimeout',
    times: 1,
    why: 'loads of a log of 40,000 answers',
  },
  {
    file: 'latency.spec.ts',
    call: 'page.waitForTimeout',
    times: 3,
    why: 'keys as a learner presses them',
  },
  {
    file: 'lazy-chunks.spec.ts',
    call: 'page.waitForTimeout',
    times: 2,
    why: 'that no English is shown, and no chunk asked for, meanwhile',
  },
  { file: 'lazy-chunks.spec.ts', call: 'setTimeout', times: 1, why: 'a slow answer of the server' },
  { file: 'lib/app.ts', call: 'setTimeout', times: 1, why: 'between two looks at the database' },
  {
    file: 'lib/clock.ts',
    call: 'page.waitForTimeout',
    times: 1,
    why: '`pass` of a test in real time',
  },
  { file: 'progress.spec.ts', call: 'page.waitForTimeout', times: 1, why: 'a drawing under way' },
  {
    file: 'sync/report.spec.ts',
    call: 'setTimeout',
    times: 2,
    why: 'the callbacks of the stub, after 0 ms',
  },
];

const e2e = join(import.meta.dirname, '../../e2e');
const WAIT =
  /(?:\b\w+\.)?\b(?:waitForTimeout|setTimeout|setInterval|slow)\(|\bconfigure\(\{[^}]*\btimeout\b|\btimers\/promises\b|\bdelay:/g;

/** The waits and the raised limits in the browser tests, as `file call` with its count. */
function waits(): Map<string, number> {
  const found = new Map<string, number>();
  for (const file of readdirSync(e2e, { recursive: true, encoding: 'utf-8' })) {
    if (!file.endsWith('.ts')) continue;
    for (const [match] of readFileSync(join(e2e, file), 'utf-8').matchAll(WAIT)) {
      const name = `${file} ${match.replace(/\(.*$/s, '')}`;
      found.set(name, (found.get(name) ?? 0) + 1);
    }
  }
  return found;
}

describe('the time of the browser tests', () => {
  it('waits in real time, or takes longer than the limit, only where a reason is given', () => {
    const allowed = new Map(ALLOWED.map(({ file, call, times }) => [`${file} ${call}`, times]));
    expect(
      Object.fromEntries([...waits()].sort()),
      'Wait for an event or own the clock (`ownClock`, e2e/lib/clock.ts); else give a reason in ALLOWED',
    ).toEqual(Object.fromEntries([...allowed].sort()));
  });
});
