// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render, options } from 'preact';
import { KanaTask } from './kana-task';
import type { KanaTaskProps } from './kana-task';
import { KanaWord } from './kana-word';
import type { KanaWordProps } from './kana-word';
import type { TaskController } from './task-controller';
import { labels } from './task-fixtures';

let container: HTMLDivElement = document.createElement('div');
let controller: TaskController | undefined;

type Task = Partial<KanaTaskProps> & Pick<KanaTaskProps, 'kind'>;

function draw(task: Task): void {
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

function mount(task: Task): void {
  container = document.createElement('div');
  document.body.append(container);
  draw(task);
}

function word(props: KanaWordProps): void {
  mount({ kind: 'word', stage: <KanaWord {...props} /> });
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

function tokens(): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('.nk-word__t'));
}

function port(): TaskController {
  if (controller === undefined) throw new Error('no controller');
  return controller;
}

// happy-dom lays nothing out: each token gets the place a browser would give it.
function layOut(places: readonly (readonly [number, number])[], width: number): void {
  tokens().forEach((token, i) => {
    const [left, top] = places[i] ?? [0, 0];
    Object.defineProperties(token, {
      offsetLeft: { value: left, configurable: true },
      offsetTop: { value: top, configurable: true },
      offsetWidth: { value: width, configurable: true },
    });
  });
  port().measure();
}

function typed(): boolean[] {
  return tokens().map((token) => token.classList.contains('is-typed'));
}

describe('KanaWord sizes (design decisions 163, 173)', () => {
  const size = (): string[] =>
    one('.nk-word__kana')
      .className.split(' ')
      .filter((name) => name.includes('text-jp-'));

  it.each([
    [
      ['ね', 'こ'],
      ['text-jp-solo', 'max-sm:text-jp-solo-sm'],
    ],
    [
      ['と', 'も', 'だ', 'ち'],
      ['text-jp-solo', 'max-sm:text-jp-solo-sm'],
    ],
    [['あ', 'た', 'ら', 'し', 'い'], ['text-jp-solo-sm']],
    [
      ['コ', 'ン', 'ピ', 'ュ', 'ー', 'タ', 'ー'],
      ['text-jp-solo-sm', 'max-sm:text-jp-test-sm'],
    ],
    [['ア', 'イ', 'ス', 'ク', 'リ', 'ー', 'ム', 'パ', 'フ', 'ェ'], ['text-jp-test-sm']],
  ])('sizes %j by its characters, below 640px through CSS', (kana, classes) => {
    word({ tokens: kana });
    expect(size()).toEqual(classes);
  });

  it('counts the characters of a merged っX token, not the tokens', () => {
    word({ tokens: ['き', 'っ', 'ぷ', 'うり', 'ば'] });
    expect(size()).toEqual(['text-jp-solo-sm', 'max-sm:text-jp-test-sm']);
  });

  it('draws a run in one wrapping line, 22px below 640px', () => {
    word({ tokens: Array.from('あいうえおかきくけこさし'), run: true });
    expect(one('.nk-word__kana').classList.contains('is-run')).toBe(true);
    expect(size()).toEqual(['text-jp-test-sm', 'max-sm:text-jp-cell']);
    expect(one('.nk-word__kana').classList.contains('max-sm:tracking-normal')).toBe(true);
    expect(tokens()).toHaveLength(12);
  });

  it('draws a test row large from 640px, smaller from 7 and 9 characters, jp-cell below (decision 183)', () => {
    word({ tokens: ['か', 'き', 'く', 'け', 'こ'], place: true });
    expect(one('.nk-word__kana').classList.contains('is-place')).toBe(true);
    expect(one('.nk-word__kana').classList.contains('is-run')).toBe(true);
    expect(one('.nk-word__kana').getAttribute('aria-label')).toBe('か き く け こ');
    expect(size()).toEqual(['text-jp-solo', 'max-sm:text-jp-cell']);
    word({ tokens: ['きゃ', 'きゅ', 'きょ', 'ぎ'], place: true });
    expect(size()).toEqual(['text-jp-solo-sm', 'max-sm:text-jp-cell']);
    word({ tokens: ['ティ', 'ディ', 'トゥ', 'ドゥ', 'テュ'], place: true });
    expect(size()).toEqual(['text-jp-test-sm', 'max-sm:text-jp-cell']);
  });
});

describe('KanaWord states', () => {
  it('has one caret and one buffer under token 0, and a reserved line, while typed', () => {
    word({ tokens: ['も', 'っと'], reading: 'motto', meaning: 'more' });
    expect(container.querySelectorAll('.nk-caret')).toHaveLength(1);
    expect(container.querySelectorAll('.nk-word__buf')).toHaveLength(1);
    expect(tokens()[0]?.querySelector('.nk-caret')).not.toBeNull();
    expect(tokens()[0]?.querySelector('[data-task-buffer]')).not.toBeNull();
    expect(tokens()[1]?.textContent).toBe('っと');
    expect(one('.nk-word__kana').getAttribute('lang')).toBe('ja');
    expect(one('.nk-word__kana').getAttribute('aria-label')).toBe('もっと');
    expect(tokens().map((token) => token.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
    expect(one('.nk-word__reading').textContent).toBe(' ');
    expect(one('.nk-word__reading').getAttribute('aria-hidden')).toBe('true');
    // The meaning is never shown before the answer.
    expect(container.querySelector('.nk-word__meaning')).toBeNull();
  });

  it('takes an accessible name of the caller', () => {
    word({ tokens: ['ね', 'こ'], label: 'a word' });
    expect(one('.nk-word__kana').getAttribute('aria-label')).toBe('a word');
  });

  it('shows the reading and the English meaning once done, without a caret', () => {
    word({ tokens: ['ね', 'こ'], done: true, reading: 'neko', meaning: 'cat' });
    expect(container.querySelector('.nk-caret')).toBeNull();
    expect(container.querySelector('.nk-word__buf')).toBeNull();
    expect(one('.nk-word__reading').textContent).toBe('neko');
    expect(one('.nk-word__reading').getAttribute('aria-hidden')).toBeNull();
    expect(one('.nk-word__meaning').textContent).toBe('cat');
    expect(one('.nk-word__meaning').getAttribute('lang')).toBe('en');
  });

  it('has its lines under the meaning, only once done (decision 252)', () => {
    const lines = ['は is a particle here: read wa', 'へ is a particle here: read e'];
    word({ tokens: ['ね', 'こ'], reading: 'neko', meaning: 'cat', lines });
    expect(container.querySelector('.nk-word__line')).toBeNull();
    render(null, container);
    container.remove();
    word({ tokens: ['ね', 'こ'], done: true, reading: 'neko', meaning: 'cat', lines });
    const shown = [...container.querySelectorAll('.nk-word__line')];
    expect(shown.map((line) => line.textContent)).toEqual(lines);
    expect(one('.nk-word__meaning').nextElementSibling).toBe(shown[0]);
  });

  it('gives the meaning in its language, and the mark after one that is not', () => {
    word({ tokens: ['ね', 'こ'], done: true, meaning: 'кошка', meaningLang: 'ru' });
    expect(one('.nk-word__meaning').getAttribute('lang')).toBe('ru');
    expect(container.querySelector('.nk-word__eng')).toBeNull();
    render(null, container);
    container.remove();
    word({ tokens: ['ね', 'こ'], done: true, meaning: 'cat', meaningMark: 'англ.' });
    expect(one('.nk-word__meaning').textContent).toBe('cat англ.');
    expect(one('.nk-word__eng').getAttribute('lang')).toBe('ru');
  });

  it('marks a wrong token whole', () => {
    word({ tokens: ['ね', 'こ'], done: true, marks: { 1: 'wrong' } });
    expect(tokens().map((token) => token.classList.contains('is-wrong'))).toEqual([false, true]);
  });

  it('marks the first character of a rule error’s token, and a rule’s mark in eye', () => {
    word({ tokens: ['も', 'っと'], done: true, marks: { 1: 'rule' } });
    expect(one('.nk-word__rule').textContent).toBe('っ');
    expect(tokens()[1]?.textContent).toBe('っと');
    expect(tokens()[1]?.classList.contains('is-wrong')).toBe(false);
    render(null, container);
    container.remove();
    word({ tokens: ['コ', 'ー', 'ヒ', 'ー'], marks: { 1: 'eye' } });
    expect(one('.nk-word__mark').textContent).toBe('ー');
  });

  it('draws a rule’s example: the hint with its marks, the only caret, and the note', () => {
    mount({
      kind: 'introduction',
      stage: (
        <KanaWord
          tokens={['も', 'っと']}
          marks={{ 1: 'eye' }}
          ghost={{ text: 'motto', marks: [2, 3] }}
          note="っ doubles the next consonant"
        />
      ),
    });
    const letters = Array.from(container.querySelectorAll('.nk-task__letter'));
    expect(letters.map((letter) => letter.classList.contains('nk-word__ghost-mark'))).toEqual([
      false,
      false,
      true,
      true,
      false,
    ]);
    expect(one('.nk-task__ghost').getAttribute('aria-label')).toBe('motto');
    expect(container.querySelectorAll('.nk-caret')).toHaveLength(1);
    expect(one('.nk-task__ghost').querySelector('.nk-caret')).not.toBeNull();
    expect(container.querySelector('.nk-word__reading')).toBeNull();
    expect(one('.nk-word__note').textContent).toBe('っ doubles the next consonant');

    // The controller types the hint as an introduction's, and leaves the tokens alone.
    port().type(3);
    port().setToken(1);
    expect(letters.map((letter) => letter.classList.contains('is-typed'))).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(typed()).toEqual([false, false]);
  });
});

describe('the controller of a stream (D22)', () => {
  const places = [
    [0, 0],
    [76, 0],
    [0, 72],
  ] as const;
  const caretAt = (): string => one('.nk-caret').style.transform;
  const bufferAt = (): string => one('.nk-word__buf').style.transform;

  it('moves the caret and the buffer under a token and types the ones before it', () => {
    word({ tokens: ['ね', 'こ', 'じ'], run: true });
    layOut(places, 72);
    expect(caretAt()).toBe('translate3d(-1px,0px,0)');
    port().setToken(1);
    expect(caretAt()).toBe('translate3d(75px,0px,0)');
    expect(bufferAt()).toBe('translate3d(76px,0px,0)');
    expect(typed()).toEqual([true, false, false]);
    // A run wraps: the third token is on the second line.
    port().setToken(2);
    expect(caretAt()).toBe('translate3d(-1px,72px,0)');
    expect(bufferAt()).toBe('translate3d(0px,72px,0)');
    expect(typed()).toEqual([true, true, false]);
    // After the last token.
    port().setToken(3);
    expect(caretAt()).toBe('translate3d(71px,72px,0)');
    expect(typed()).toEqual([true, true, true]);
  });

  it('puts the caret back under its token when the layout changes', () => {
    word({ tokens: ['ね', 'こ', 'じ'], run: true });
    layOut(places, 72);
    port().setToken(2);
    layOut(
      [
        [10, 4],
        [60, 4],
        [110, 4],
      ],
      48,
    );
    expect(caretAt()).toBe('translate3d(99px,0px,0)');
  });

  it('writes the buffer and the tokens with no render', () => {
    word({ tokens: ['ね', 'こ'] });
    let renders = 0;
    const previous = options.diffed?.bind(options) ?? ((): void => {});
    options.diffed = (vnode) => {
      if (typeof vnode.type === 'function') renders += 1;
      previous(vnode);
    };
    port().setBuffer('n');
    port().reject();
    port().setBuffer('');
    port().setToken(1);
    port().setBuffer('k');
    options.diffed = previous;
    expect(renders).toBe(0);
    expect(one('[data-task-buffer]').textContent).toBe('k');
    expect(typed()).toEqual([true, false]);
  });

  it('starts over at the first token', () => {
    word({ tokens: ['ね', 'こ', 'じ'] });
    layOut(places, 72);
    port().setToken(2);
    port().setBuffer('j');
    port().reset();
    expect(typed()).toEqual([false, false, false]);
    expect(one('[data-task-buffer]').textContent).toBe('');
    expect(caretAt()).toBe('translate3d(-1px,0px,0)');
  });

  it('keeps what it wrote when the task renders again while typed', () => {
    const stage = <KanaWord tokens={['ね', 'こ']} />;
    mount({ kind: 'word', stage });
    port().setToken(1);
    port().setBuffer('k');
    draw({ kind: 'word', stage: <KanaWord tokens={['ね', 'こ']} />, notice: 'a notice' });
    expect(typed()).toEqual([true, false]);
    expect(one('[data-task-buffer]').textContent).toBe('k');
    expect(container.querySelectorAll('.nk-caret')).toHaveLength(1);
  });

  it('leaves no typed token behind once the word is answered', () => {
    word({ tokens: ['ね', 'こ'] });
    port().setToken(2);
    draw({
      kind: 'word',
      stage: <KanaWord tokens={['ね', 'こ']} done reading="neko" meaning="cat" />,
      held: true,
    });
    expect(typed()).toEqual([false, false]);
    expect(container.querySelector('.nk-caret')).toBeNull();
    expect(container.querySelector('.nk-word__buf')).toBeNull();
  });
});
