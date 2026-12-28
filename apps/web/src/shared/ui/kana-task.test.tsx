// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, options } from 'preact';
import { act } from 'preact/test-utils';
import { signal } from '@preact/signals';
import { KanaTask } from './kana-task';
import type { KanaTaskProps } from './kana-task';
import { OptionCard } from './option-card';
import type { TaskController } from './task-controller';
import { labels } from './task-fixtures';

let container: HTMLDivElement;

function mount(props: Partial<KanaTaskProps> & Pick<KanaTaskProps, 'kind'>): HTMLDivElement {
  container = document.createElement('div');
  document.body.append(container);
  render(
    <KanaTask session={{ kind: 'learning', n: 7, total: 30 }} labels={labels} {...props} />,
    container,
  );
  return container;
}

afterEach(() => {
  render(null, container);
  container.remove();
});

function one(selector: string): HTMLElement {
  const found = container.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`no ${selector}`);
  return found;
}

function task(): HTMLElement {
  const root = container.querySelector<HTMLElement>('[data-testid="kana-task"]');
  if (root === null) throw new Error('no task');
  return root;
}

type ViewportWindow = {
  happyDOM: { setViewport: (size: { width: number; height: number }) => void };
};

function hasViewport(w: unknown): w is ViewportWindow {
  return typeof w === 'object' && w !== null && 'happyDOM' in w;
}

function resize(width: number): void {
  if (!hasViewport(window)) throw new Error('no happyDOM');
  window.happyDOM.setViewport({ width, height: 768 });
}

describe('KanaTask ticks (design decision 149)', () => {
  const ticks = (): string[] =>
    Array.from(container.querySelectorAll('.nk-task__tick')).map((tick) => tick.className);

  it('draws one decorative tick per task: done, the current one, the rest, and a miss', () => {
    mount({
      kind: 'recall',
      kana: 'あ',
      session: { kind: 'learning', n: 4, total: 6, misses: [1] },
    });
    const root = container.querySelector('[data-testid="task-ticks"]');
    expect(root?.getAttribute('aria-hidden')).toBe('true');
    expect(ticks().map((name) => name.replace('nk-task__tick', '').trim())).toEqual([
      'is-done',
      'is-done is-miss',
      'is-done',
      'is-current',
      '',
      '',
    ]);
  });

  it('turns the current tick to a miss when its task is answered with an error', () => {
    mount({
      kind: 'recall',
      kana: 'あ',
      session: { kind: 'learning', n: 2, total: 3, misses: [1] },
    });
    expect(ticks()[1]).toContain('is-miss');
    expect(ticks()[1]).toContain('is-current');
  });

  it('draws no ticks for a session of no tasks', () => {
    mount({ kind: 'recall', kana: 'あ', session: { kind: 'learning', n: 1, total: 0 } });
    expect(container.querySelector('[data-testid="task-ticks"]')).toBeNull();
  });
});

describe('KanaTask', () => {
  it('does not rebuild the controller when the window width changes', async () => {
    resize(1024);
    const onReady = vi.fn<(controller: TaskController) => void>();
    mount({ kind: 'recall', kana: 'ぬ', onReady });
    resize(500);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('sizes the kana by the width through CSS classes', () => {
    mount({ kind: 'recall', kana: 'ぬ' });
    const kana = container.querySelector('[data-task-kana]');
    expect(kana?.classList.contains('max-sm:text-jp-solo-sm')).toBe(true);
    expect(container.querySelector('.is-narrow, .is-wide')).toBeNull();
  });

  it('says `type nu` in place of the Esc hint once the romaji is shown, rendering nothing', async () => {
    const revealed = signal('');
    mount({ kind: 'recall', kana: 'ぬ', coarse: false, revealed });
    const ask = one('.nk-task__ask');
    const type = one('[data-testid="task-type"]');
    expect(ask.hidden).toBe(false);
    expect(type.hidden).toBe(true);
    let renders = 0;
    const previous = options.diffed?.bind(options) ?? ((): void => {});
    options.diffed = (vnode) => {
      renders += 1;
      previous(vnode);
    };
    try {
      await act(() => {
        revealed.value = 'nu';
      });
      expect(ask.hidden).toBe(true);
      expect(type.hidden).toBe(false);
      expect(type.textContent).toBe('type nu');
      await act(() => {
        revealed.value = '';
      });
      expect(ask.hidden).toBe(false);
    } finally {
      options.diffed = previous;
    }
    expect(renders).toBe(0);
  });

  it('shows one of three hints in the key line, the rejected key bound to the DOM (decision 209)', async () => {
    const revealed = signal('');
    const rejected = signal(false);
    mount({ kind: 'recall', kana: 'ぬ', coarse: false, revealed, rejected });
    const ask = one('.nk-task__ask');
    const answer = one('[data-testid="task-show-answer"]');
    const type = one('[data-testid="task-type"]');
    const shown = (): string[] =>
      [ask, answer, type].filter((hint) => !hint.hidden).map((hint) => hint.textContent);
    expect(shown()).toEqual(["esc I don't know this kana"]);
    let renders = 0;
    const previous = options.diffed?.bind(options) ?? ((): void => {});
    options.diffed = (vnode) => {
      renders += 1;
      previous(vnode);
    };
    try {
      await act(() => {
        rejected.value = true;
      });
      expect(shown()).toEqual(['enter show the answer']);
      // After a reveal `type nu` wins, a rejected key or not.
      await act(() => {
        revealed.value = 'nu';
      });
      expect(shown()).toEqual(['type nu']);
      await act(() => {
        rejected.value = false;
      });
      expect(shown()).toEqual(['type nu']);
    } finally {
      options.diffed = previous;
    }
    expect(renders).toBe(0);
  });

  it('keeps the "I don\'t know" button on a touch screen with a rejected key', () => {
    mount({ kind: 'word', coarse: true, revealed: signal(''), rejected: signal(true) });
    expect(container.querySelector('[data-testid="task-show-answer"]')).toBeNull();
    expect(one('.nk-task__ask').hidden).toBe(false);
    expect(one('.nk-task__show').textContent).toBe("I don't know");
  });

  it('keeps a line under the kana of the options with `options.romaji` (decision 211)', () => {
    mount({ kind: 'recognition', romaji: 'nu', options: { romaji: true } });
    expect(one('.nk-task__options').classList.contains('nk-task__options--romaji')).toBe(true);
  });

  it('shows the session line from the props', () => {
    mount({ kind: 'recall', kana: 'ぬ' });
    expect(container.querySelector('[data-testid="task-session"]')?.textContent).toBe(
      'learning · 7 of 30',
    );
  });

  it('shows the Esc hint on a pointer and "I don\'t know" as a button on a touch screen', () => {
    mount({ kind: 'recall', kana: 'ぬ', coarse: false });
    expect(container.querySelector('kbd')?.textContent).toBe('esc');
    expect(container.querySelector('button')).toBeNull();
    render(null, container);

    const onShow = vi.fn();
    render(
      <KanaTask
        kind="recall"
        kana="ぬ"
        coarse
        session={{ kind: 'learning', n: 3, total: 30 }}
        labels={labels}
        onShow={onShow}
      />,
      container,
    );
    const button = container.querySelector('button');
    expect(button?.textContent).toBe("I don't know");
    button?.click();
    expect(onShow).toHaveBeenCalledTimes(1);
  });

  it('shows the romaji and the options in a recognition task, and no hint', () => {
    mount({
      kind: 'recognition',
      romaji: 'nu',
      children: [1, 2, 3, 4].map((n) => (
        <OptionCard key={n} n={n} kana ariaLabel={`${String(n)}: ぬ`}>
          ぬ
        </OptionCard>
      )),
    });
    expect(container.querySelector('[data-testid="task-prompt"]')?.textContent).toBe('nu');
    const group = container.querySelector('[role="group"]');
    expect(group?.getAttribute('aria-label')).toBe('options');
    expect(group?.querySelectorAll('button')).toHaveLength(4);
    expect(container.querySelector('.nk-task__hint')).toBeNull();
  });

  it('offers "leave session" only with a handler', () => {
    mount({ kind: 'introduction', kana: 'ぬ', romaji: 'nu' });
    expect(container.textContent).not.toContain('leave session');
    const onLeave = vi.fn();
    render(
      <KanaTask
        kind="introduction"
        kana="ぬ"
        romaji="nu"
        session={{ kind: 'learning', n: 1, total: 30 }}
        labels={labels}
        onLeave={onLeave}
      />,
      container,
    );
    container.querySelector('button')?.click();
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('renders once per task and hands over the controller once', () => {
    const onReady = vi.fn<(controller: TaskController) => void>();
    let renders = 0;
    const previous = options.diffed?.bind(options) ?? ((): void => {});
    options.diffed = (vnode) => {
      if (vnode.type === KanaTask) renders += 1;
      previous(vnode);
    };
    try {
      mount({ kind: 'recall', kana: 'ぬ', onReady });
      expect(renders).toBe(1);
      expect(onReady).toHaveBeenCalledTimes(1);
      const controller = onReady.mock.calls[0]?.[0];
      controller?.setBuffer('n');
      controller?.reject();
      controller?.finish('correct');
      expect(renders).toBe(1);
    } finally {
      options.diffed = previous;
    }
  });
});

describe('the frame of a task (design decisions 159–162)', () => {
  const caption = (): HTMLElement => one('.nk-task__caption');

  it('puts the task on a card that is new for each task and kept by an answer', () => {
    const props = { kind: 'recall', kana: 'ぬ', labels } as const;
    mount(props);
    const first = one('.nk-task__card');
    const again = (n: number, answered: 'wrong' | null): void => {
      render(
        <KanaTask {...props} answered={answered} session={{ kind: 'learning', n, total: 30 }} />,
        container,
      );
    };
    again(7, 'wrong');
    expect(one('.nk-task__card')).toBe(first);
    again(8, null);
    // A new element: the slide-in of the stylesheet runs again.
    expect(one('.nk-task__card')).not.toBe(first);
  });

  it('hands the controller the new card of a task of the round', () => {
    const onReady = vi.fn<(controller: TaskController) => void>();
    const show = (n: number): void => {
      render(
        <KanaTask
          kind="recall"
          kana="ぬ"
          session={{ kind: 'learning', n: 30, total: 30, round: { n, size: 3 } }}
          labels={labels}
          onReady={onReady}
        />,
        container,
      );
    };
    mount({ kind: 'recall', kana: 'ぬ' });
    show(1);
    onReady.mockClear();
    // The same kana a second time: only the number in the round says it is another task.
    show(2);
    expect(onReady).toHaveBeenCalledTimes(1);
    onReady.mock.calls[0]?.[0].setBuffer('n');
    expect(one('[data-task-buffer]').textContent).toBe('n');
  });

  it('holds the line of the caption in a recall and names the other kinds', () => {
    mount({ kind: 'recall', kana: 'ぬ' });
    expect(caption().classList.contains('is-empty')).toBe(true);
    expect(caption().getAttribute('aria-hidden')).toBe('true');
    expect(caption().textContent).toBe('\u00a0');
    render(null, container);
    mount({ kind: 'recognition', romaji: 'nu' });
    expect(caption().textContent).toBe('which kana is it?');
    expect(caption().hasAttribute('aria-hidden')).toBe(false);
    render(null, container);
    mount({ kind: 'introduction', kana: 'む', romaji: 'mu' });
    expect(caption().textContent).toBe('new kana');
    render(null, container);
    mount({ kind: 'introduction', kana: 'む', romaji: 'mu', caption: 'new kana · the m row' });
    expect(caption().textContent).toBe('new kana · the m row');
  });

  it("draws the row of an introduction's kana: the new one, the known ones and the rest", () => {
    mount({
      kind: 'introduction',
      kana: 'む',
      romaji: 'mu',
      row: { kana: ['ま', 'み', 'む', 'め'], known: ['ま', 'み'] },
    });
    expect(one('.nk-task__row').getAttribute('aria-hidden')).toBe('true');
    expect(
      Array.from(container.querySelectorAll('.nk-task__row-k')).map(
        (kana) => `${kana.textContent} ${kana.className.replace('nk-task__row-k', '').trim()}`,
      ),
    ).toEqual(['ま is-known', 'み is-known', 'む is-new', 'め ']);
  });

  it('marks the card of a wrong answer, and of no other verdict', () => {
    for (const answered of ['right', 'slip', null] as const) {
      mount({ kind: 'recall', kana: 'ぬ', answered });
      expect(task().classList.contains('is-wrong')).toBe(false);
      render(null, container);
    }
    mount({ kind: 'recall', kana: 'ぬ', answered: 'wrong' });
    expect(task().classList.contains('is-wrong')).toBe(true);
  });

  it("compares the learner's kana with the right one in the stage", () => {
    const compare = { yours: 'め', yoursRomaji: 'me', romaji: 'nu' };
    mount({ kind: 'recall', kana: 'ぬ', answered: 'wrong', compare });
    expect(one('.nk-task__yours').textContent).toBe('you typedめme');
    expect(one('.nk-task__right [data-task-kana]').textContent).toBe('ぬ');
    expect(one('.nk-task__right-r').textContent).toBe('nu');
    render(null, container);
    mount({
      kind: 'recall',
      kana: 'ぬ',
      answered: 'wrong',
      compare: { ...compare, label: 'word · いぬ' },
    });
    expect(one('.nk-task__yours-t').textContent).toBe('word · いぬ');
    render(null, container);
    // After Esc, or an answer that names no kana: the right one alone.
    mount({ kind: 'recall', kana: 'ぬ', answered: 'wrong', compare: { romaji: 'nu' } });
    expect(container.querySelector('.nk-task__yours')).toBeNull();
    expect(one('.nk-task__right-r').textContent).toBe('nu');
    render(null, container);
    mount({ kind: 'recall', kana: 'ぬ', answered: 'right', compare });
    expect(container.querySelector('.nk-task__compare')).toBeNull();
  });

  it('draws the comparison in new elements, without what the controller wrote', () => {
    const onReady = vi.fn<(controller: TaskController) => void>();
    mount({ kind: 'recall', kana: 'ぬ', onReady });
    onReady.mock.calls[0]?.[0].finish('miss');
    render(
      <KanaTask
        kind="recall"
        kana="ぬ"
        answered="wrong"
        compare={{ yours: 'め', yoursRomaji: 'me', romaji: 'nu' }}
        session={{ kind: 'learning', n: 7, total: 30 }}
        labels={labels}
        onReady={onReady}
      />,
      container,
    );
    expect(one('.nk-task__right [data-task-kana]').className).not.toContain('is-miss');
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('reads out the lines under the card as a status', () => {
    mount({ kind: 'recall', kana: 'ぬ' });
    expect(container.querySelector('.nk-task__feedback')).toBeNull();
    render(null, container);
    mount({ kind: 'recall', kana: 'ぬ', feedback: <p>the loop</p> });
    expect(one('.nk-task__feedback').getAttribute('role')).toBe('status');
    expect(one('.nk-task__feedback').textContent).toBe('the loop');
  });

  it('shows the promise of a held answer under the card and, for a phone, in the key line', () => {
    mount({ kind: 'recall', kana: 'ぬ', held: true, promise: 'ぬ comes back' });
    expect(one('.nk-task__feedback .nk-task__promise').textContent).toBe('ぬ comes back');
    const inFoot = one('.nk-task__foot .nk-task__foot-promise');
    expect(inFoot.textContent).toBe('ぬ comes back');
    expect(inFoot.getAttribute('aria-hidden')).toBe('true');
    // Left of `next`.
    expect(one('.nk-task__foot').firstElementChild).toBe(inFoot);
  });

  it('reads `next` in the key line while the answer is held', () => {
    mount({ kind: 'recall', kana: 'ぬ', held: true, coarse: false });
    expect(task().classList.contains('is-held')).toBe(true);
    expect(one('.nk-task__hint').textContent).toBe('enter next');
    expect(one('.nk-task__foot kbd').textContent).toBe('enter');
    render(null, container);
    const onNext = vi.fn();
    mount({ kind: 'recognition', romaji: 'nu', held: true, coarse: true, onNext });
    const next = one('.nk-task__foot .nk-task__next');
    expect(next.textContent).toBe('next');
    next.click();
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('puts `footEnd` at the end of the key line in place of the focus hint', () => {
    mount({ kind: 'word', footEnd: <button className="report">report a problem</button> });
    expect(one('.nk-task__foot').lastElementChild?.className).toBe('report');
    expect(container.querySelector('.nk-task__focus')).toBeNull();
  });

  it('gives the whole key line to `foot` (decision 257)', () => {
    mount({
      kind: 'word',
      held: true,
      promise: 'ぬ comes back',
      footEnd: <span>click to focus</span>,
      foot: <button>report a problem</button>,
    });
    expect(one('.nk-task__foot').children).toHaveLength(1);
    expect(one('.nk-task__foot').textContent).toBe('report a problem');
  });

  it('draws the two answers of a sentence as a choice under its stage and question (decisions 257, 262)', () => {
    const props = {
      kind: 'word',
      held: true,
      stage: <span className="line" />,
      children: ['not yet', 'got it'].map((name, i) => (
        <OptionCard key={name} n={i + 1} meaning>
          {name}
        </OptionCard>
      )),
    } as const;
    mount({ ...props, options: { answers: true }, question: 'is it clear now?' });
    const task = one('.nk-task');
    expect(task.classList.contains('nk-task--answers')).toBe(true);
    // The task stays a word: it is no question about a meaning, and asks for no `I don't know`.
    expect(task.dataset.kind).toBe('word');
    expect(task.classList.contains('nk-task--meaning')).toBe(false);
    const group = one('.nk-task__card > .nk-task__stage + .nk-task__options');
    expect(group.classList.contains('nk-task__options--meaning')).toBe(true);
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBe('is it clear now?');
    expect([...group.children].map((child) => child.textContent)).toEqual([
      'is it clear now?',
      '1not yet',
      '2got it',
    ]);
    expect(one('.nk-task__question').getAttribute('aria-hidden')).toBeNull();
    // Any other word has no choice.
    mount({ ...props, options: { answers: false } });
    expect(container.querySelector('.nk-task__options')).toBeNull();
    expect(one('.nk-task').classList.contains('nk-task--answers')).toBe(false);
  });

  it('keeps the line of the question empty at the recall, whose key line has the promise alone (259)', () => {
    const recall = {
      kind: 'word',
      held: true,
      stage: <span className="line" />,
      options: { answers: true },
      children: (
        <OptionCard n="enter" meaning>
          show the translation
        </OptionCard>
      ),
    } as const;
    mount({ ...recall, promise: 'ス comes back' });
    const question = one('.nk-task__question');
    expect(question.textContent).toBe('\u00a0');
    expect(question.classList.contains('is-empty')).toBe(true);
    expect(question.getAttribute('aria-hidden')).toBe('true');
    expect(one('.nk-task__options').getAttribute('aria-label')).toBe(labels.options);
    expect(one('.nk-task__options .nk-opt').textContent).toBe('entershow the translation');
    expect([...one('.nk-task__foot').children].map((child) => child.textContent)).toEqual([
      'ス comes back',
    ]);
    expect(one('.nk-task__foot').firstElementChild?.className).toContain('nk-task__foot-promise');
    render(null, container);
    mount(recall);
    expect(one('.nk-task__foot').childElementCount).toBe(0);
  });

  it('hands over a new controller for each step of a task, on the same card', () => {
    const onReady = vi.fn<(controller: TaskController) => void>();
    const props = {
      kind: 'word',
      labels,
      onReady,
      session: { kind: 'learning', n: 7, total: 30 },
    } as const;
    mount({ ...props, step: 'type' });
    const card = one('.nk-task__card');
    render(<KanaTask {...props} step="type" held />, container);
    expect(onReady).toHaveBeenCalledTimes(1);
    render(<KanaTask {...props} step="answer" held />, container);
    expect(onReady).toHaveBeenCalledTimes(2);
    expect(one('.nk-task__card')).toBe(card);
  });

  it("gives the round's ticks their own group after the session's", () => {
    mount({
      kind: 'recall',
      kana: 'ぬ',
      session: {
        kind: 'learning',
        n: 3,
        total: 3,
        misses: [1],
        round: { n: 2, size: 3, misses: [0] },
      },
    });
    const group = (name: string): string[] =>
      Array.from(container.querySelectorAll(`.${name} .nk-task__tick`)).map((tick) =>
        tick.className.replace('nk-task__tick', '').trim(),
      );
    // In the round every task of the session is done.
    expect(group('nk-task__ticks-main')).toEqual(['is-done', 'is-done is-miss', 'is-done']);
    expect(group('nk-task__ticks-round')).toEqual(['is-done is-miss', 'is-current', '']);
    expect(one('.nk-task__ticks-round').style.flexGrow).toBe('3');
    expect(one('[data-testid="task-session"]').textContent).toBe('round · 2 of 3');
  });

  it("takes a word's stage and caret from the caller", () => {
    const onReady = vi.fn<(controller: TaskController) => void>();
    mount({
      kind: 'word',
      caption: 'word',
      stage: (
        <span className="the-word">
          <span data-task-caret style={{ transform: 'translateX(5px)' }} />
        </span>
      ),
      coarse: false,
      onReady,
    });
    expect(one('[data-task-stage] .the-word')).toBeDefined();
    expect(one('.nk-task__foot .nk-task__hint').textContent).toBe("esc I don't know this kana");
    const controller = onReady.mock.calls[0]?.[0];
    expect(controller?.kind).toBe('word');
    controller?.measure();
    expect(one('[data-task-caret]').style.transform).toBe('translateX(5px)');
  });

  it('draws a break as a screen of its own: its progress line, no caption and no key line', () => {
    const onReady = vi.fn<(controller: TaskController) => void>();
    mount({
      kind: 'break',
      progress: 'round · 3 kana',
      stage: <button>start</button>,
      onReady,
    });
    expect(one('[data-testid="task-session"]').textContent).toBe('round · 3 kana');
    expect(one('.nk-task__card button').textContent).toBe('start');
    expect(onReady.mock.calls[0]?.[0].kind).toBe('break');
    for (const absent of [
      '.nk-task__caption',
      '.nk-task__blur',
      '.nk-task__notice',
      '.nk-task__foot',
    ])
      expect(container.querySelector(absent)).toBeNull();
    expect(container.querySelector('[data-testid="task-ticks"]')).not.toBeNull();
  });
});

describe('createTaskController', () => {
  function ready(props: Partial<KanaTaskProps> & Pick<KanaTaskProps, 'kind'>): TaskController {
    const onReady = vi.fn<(controller: TaskController) => void>();
    mount({ ...props, onReady });
    const controller = onReady.mock.calls[0]?.[0];
    if (controller === undefined) throw new Error('no controller');
    return controller;
  }

  it('writes the buffer and clears it on finish and reset', () => {
    const controller = ready({ kind: 'recall', kana: 'ぬ' });
    const buffer = container.querySelector('[data-task-buffer]');
    controller.setBuffer('n');
    expect(buffer?.textContent).toBe('n');
    controller.finish('miss');
    expect(buffer?.textContent).toBe('');
    const kana = container.querySelector('[data-task-kana]');
    expect(kana?.classList.contains('is-miss')).toBe(true);
    expect(task().classList.contains('is-done')).toBe(false);
    controller.reset();
    expect(kana?.classList.contains('is-miss')).toBe(false);
    expect(task().classList.contains('is-done')).toBe(false);
  });

  it('shows the rejected keys after the buffer, until a key is accepted (decision 205)', () => {
    const controller = ready({ kind: 'recall', kana: 'ぬ' });
    const buffer = one('[data-task-buffer]');
    controller.setBuffer('n');
    controller.setMissed('xq');
    expect(one('[data-task-typed]').textContent).toBe('n');
    expect(one('[data-task-missed]').textContent).toBe('xq');
    expect(buffer.textContent).toBe('nxq');
    controller.setMissed('');
    expect(buffer.textContent).toBe('n');
    controller.setMissed('x');
    controller.finish('miss');
    expect(buffer.textContent).toBe('');
  });

  it('marks the letter due of an introduction while its key is rejected', () => {
    const controller = ready({ kind: 'introduction', kana: 'む', romaji: 'mu' });
    const marked = (): string[] =>
      Array.from(container.querySelectorAll('.nk-task__letter.is-miss')).map(
        (letter) => letter.textContent,
      );
    controller.type(1);
    controller.setMissed('x');
    expect(marked()).toEqual(['u']);
    controller.type(0);
    expect(marked()).toEqual(['m']);
    controller.setMissed('');
    expect(marked()).toEqual([]);
    controller.setMissed('x');
    controller.reset();
    expect(marked()).toEqual([]);
  });

  it('turns typed letters of the hint', () => {
    const controller = ready({ kind: 'introduction', kana: 'きゃ', romaji: 'kya' });
    const typed = (): number => container.querySelectorAll('.nk-task__letter.is-typed').length;
    controller.type(2);
    expect(typed()).toBe(2);
    controller.type(0);
    expect(typed()).toBe(0);
    controller.finish('correct');
    expect(typed()).toBe(3);
  });

  it('marks the lost window and input focus', () => {
    const controller = ready({ kind: 'recall', kana: 'ぬ' });
    controller.setWindowFocus(false);
    controller.setInputFocus(false);
    expect(task().classList.contains('is-blurred')).toBe(true);
    expect(task().classList.contains('is-input-blurred')).toBe(true);
    controller.setWindowFocus(true);
    controller.setInputFocus(true);
    expect(task().classList.contains('is-blurred')).toBe(false);
    expect(task().classList.contains('is-input-blurred')).toBe(false);
  });

  it('flashes the caret for the length of --dur-reject', () => {
    const controller = ready({ kind: 'recall', kana: 'ぬ' });
    const flash = container.querySelector<HTMLElement>('[data-task-flash]');
    if (flash === null) throw new Error('no flash');
    const animate = vi.fn();
    Object.assign(flash, { animate, getAnimations: () => [] });
    task().style.setProperty('--dur-reject', '120ms');
    controller.reject();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0]?.[1]).toMatchObject({ duration: 120 });
  });

  it('starts a flash still running over rather than cancelling it', () => {
    const controller = ready({ kind: 'recall', kana: 'ぬ' });
    const flash = container.querySelector<HTMLElement>('[data-task-flash]');
    if (flash === null) throw new Error('no flash');
    const running = { currentTime: 60, play: vi.fn(), cancel: vi.fn() };
    const animate = vi.fn();
    Object.assign(flash, { animate, getAnimations: () => [running] });
    controller.reject();
    expect(running).toMatchObject({ currentTime: 0 });
    expect(running.play).toHaveBeenCalledTimes(1);
    expect(running.cancel).not.toHaveBeenCalled();
    expect(animate).not.toHaveBeenCalled();
  });
});

describe('OptionCard', () => {
  it('has what follows an answer in its label, so in the name of the button (decision 262)', () => {
    container = document.createElement('div');
    document.body.append(container);
    render(
      <OptionCard n={1} meaning detail="at the end">
        once more
      </OptionCard>,
      container,
    );
    expect(one('.nk-opt__label').textContent).toBe('once more at the end');
    expect(one('.nk-opt__label > .nk-opt__detail').textContent).toBe('at the end');
    expect(one('button').hasAttribute('aria-label')).toBe(false);
  });

  it('shows its key and kana, and reports a click', () => {
    const onClick = vi.fn();
    mount({ kind: 'recall' });
    render(
      <OptionCard n={2} kana ariaLabel="2: ぬ" onClick={onClick}>
        ぬ
      </OptionCard>,
      container,
    );
    const button = container.querySelector('button');
    expect(button?.getAttribute('aria-label')).toBe('2: ぬ');
    expect(button?.querySelector('kbd')?.textContent).toBe('2');
    button?.click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('names the answer states in its markup', () => {
    mount({ kind: 'recall' });
    render(
      <>
        <OptionCard n={1} state="correct">
          a
        </OptionCard>
        <OptionCard n={2} state="wrong">
          b
        </OptionCard>
        <OptionCard n={3} state="idle" disabled>
          c
        </OptionCard>
      </>,
      container,
    );
    const [correct, wrong, idle] = Array.from(container.querySelectorAll('button'));
    expect(correct?.classList.contains('is-correct')).toBe(true);
    expect(wrong?.classList.contains('is-wrong')).toBe(true);
    // The result is the accessible name's job (ariaLabel), not a toggle state.
    for (const button of [correct, wrong, idle])
      expect(button?.hasAttribute('aria-pressed')).toBe(false);
    expect(idle?.disabled).toBe(true);
  });
});
