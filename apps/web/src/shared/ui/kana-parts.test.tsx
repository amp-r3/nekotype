// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render, options } from 'preact';
import { KanaTask } from './kana-task';
import type { KanaTaskProps } from './kana-task';
import { KanaParts } from './kana-parts';
import type { TaskController } from './task-controller';
import { labels } from './task-fixtures';

let container: HTMLDivElement = document.createElement('div');
let controller: TaskController | undefined;

function mount(task: Partial<KanaTaskProps> & Pick<KanaTaskProps, 'kind'>): void {
  container = document.createElement('div');
  document.body.append(container);
  render(
    <KanaTask
      session={{ kind: 'learning', n: 7, total: 30 }}
      labels={labels}
      onReady={(ready) => {
        controller = ready;
      }}
      {...task}
    />,
    container,
  );
}

afterEach(() => {
  render(null, container);
  container.remove();
  controller = undefined;
});

function one(selector: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(selector);
  if (element === null) throw new Error(`no ${selector}`);
  return element;
}

function port(): TaskController {
  if (controller === undefined) throw new Error('no controller');
  return controller;
}

const row = (): string[] => Array.from(one('.nk-parts').children, (item) => item.textContent);
const tones = (): string[] =>
  Array.from(container.querySelectorAll('.nk-parts__k'), (kana) =>
    Array.from(kana.classList)
      .filter((name) => name.startsWith('is-') || name === 'nk-task__kana')
      .sort()
      .join(' '),
  );

describe('KanaParts (design decisions 169, 170)', () => {
  it('draws a build’s introduction: the parts, the signs, the new kana and the hint', () => {
    mount({
      kind: 'introduction',
      stage: (
        <KanaParts
          items={[
            { kana: 'か', tone: 'dim' },
            { op: '+' },
            { kana: '゛', tone: 'dim' },
            { op: '→' },
            { kana: 'が', tone: 'new' },
          ]}
          ghost="ga"
        />
      ),
    });
    expect(row()).toEqual(['か', '+', '゛', '→', 'が']);
    expect(tones()).toEqual(['is-dim', 'is-dim', 'is-new nk-task__kana']);
    const signs = Array.from(container.querySelectorAll('.nk-parts__op'));
    expect(signs.map((sign) => sign.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
    expect(one('.nk-task__ghost').getAttribute('aria-label')).toBe('ga');
    expect(one('.nk-task__ghost').querySelector('.nk-caret')).not.toBeNull();
    expect(container.querySelectorAll('.nk-caret')).toHaveLength(1);
    port().type(1);
    expect(container.querySelectorAll('.nk-task__letter.is-typed')).toHaveLength(1);
  });

  it('draws a transfer’s introduction with a node, such as the origin kanji', () => {
    mount({
      kind: 'introduction',
      stage: (
        <KanaParts
          items={[
            { node: <span data-testid="origin">from 加</span> },
            { op: '→' },
            { kana: 'か', tone: 'dim' },
            { kana: 'カ', tone: 'new' },
          ]}
          ghost="ka"
        />
      ),
    });
    expect(one('.nk-parts__node').querySelector('[data-testid="origin"]')).not.toBeNull();
    expect(row()).toEqual(['from 加', '→', 'か', 'カ']);
    expect(tones()).toEqual(['is-dim', 'is-new nk-task__kana']);
  });

  it('puts the caret before the first kana of a build being typed, and the buffer under it', () => {
    mount({
      kind: 'word',
      stage: <KanaParts items={[{ kana: 'き' }, { op: '+' }, { kana: 'ゃ' }]} typing />,
    });
    const [first, second] = Array.from(container.querySelectorAll('.nk-parts__k'));
    expect(tones()).toEqual(['is-q', 'is-q']);
    expect(first?.querySelector('.nk-caret')).not.toBeNull();
    expect(first?.querySelector('[data-task-buffer]')).not.toBeNull();
    expect(second?.querySelector('.nk-caret')).toBeNull();
    expect(container.querySelectorAll('.nk-caret')).toHaveLength(1);
    expect(one('.nk-word__reading').textContent).toBe(' ');

    let renders = 0;
    const previous = options.diffed?.bind(options) ?? ((): void => {});
    options.diffed = (vnode) => {
      if (typeof vnode.type === 'function') renders += 1;
      previous(vnode);
    };
    port().setBuffer('ky');
    // A build is no stream: the caret stays where the markup put it.
    port().setToken(1);
    port().measure();
    options.diffed = previous;
    expect(renders).toBe(0);
    expect(one('[data-task-buffer]').textContent).toBe('ky');
    expect(one('.nk-caret').style.transform).toBe('');
  });

  it('shows the reading of an answered build, with no caret', () => {
    mount({
      kind: 'word',
      stage: (
        <KanaParts
          items={[{ kana: 'き' }, { op: '+' }, { kana: 'ゃ' }, { op: '→' }, { kana: 'きゃ' }]}
          reading="kya"
        />
      ),
    });
    expect(container.querySelector('.nk-caret')).toBeNull();
    expect(container.querySelector('[data-task-buffer]')).toBeNull();
    expect(one('.nk-word__reading').textContent).toBe('kya');
  });
});
