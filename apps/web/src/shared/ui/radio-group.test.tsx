// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { RadioGroup } from './radio-group';
import { Textarea } from './textarea';

let container: HTMLDivElement;

function mount(node: Parameters<typeof render>[0]): HTMLDivElement {
  container = document.createElement('div');
  document.body.append(container);
  render(node, container);
  return container;
}

afterEach(() => {
  render(null, container);
  container.remove();
});

const OPTIONS = [
  { value: 'a', label: 'first' },
  { value: 'b', label: 'second' },
];

const radios = (): HTMLInputElement[] => [...container.querySelectorAll('input')];

describe('RadioGroup', () => {
  it('is a group named by its legend, of radios named by their labels', () => {
    mount(<RadioGroup label="Why" options={OPTIONS} value={null} />);
    expect(container.querySelector('fieldset > legend')?.textContent).toBe('Why');
    expect(radios().map((radio) => radio.type)).toEqual(['radio', 'radio']);
    expect(radios().map((radio) => radio.labels?.[0]?.textContent)).toEqual(['first', 'second']);
  });

  // The arrows are the browser's, which moves among the radios of one name.
  it('gives its radios one name, and each group its own', () => {
    mount(
      <>
        <RadioGroup label="one" options={OPTIONS} value={null} />
        <RadioGroup label="two" options={OPTIONS} value={null} />
      </>,
    );
    const names = radios().map((radio) => radio.name);
    expect(names[0]).toBe(names[1]);
    expect(names[2]).toBe(names[3]);
    expect(names[0]).not.toBe(names[2]);
  });

  it('checks the value it is given, or nothing', () => {
    mount(<RadioGroup label="Why" options={OPTIONS} value={null} />);
    expect(radios().map((radio) => radio.checked)).toEqual([false, false]);
    render(<RadioGroup label="Why" options={OPTIONS} value="b" />, container);
    expect(radios().map((radio) => radio.checked)).toEqual([false, true]);
  });

  it('reports the option chosen', async () => {
    const onChange = vi.fn();
    mount(<RadioGroup label="Why" options={OPTIONS} value={null} onChange={onChange} />);
    await act(() => {
      radios()[1]?.click();
    });
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('is disabled as a whole', () => {
    mount(<RadioGroup label="Why" options={OPTIONS} value={null} disabled />);
    expect(container.querySelector('fieldset')?.disabled).toBe(true);
  });
});

describe('Textarea', () => {
  it('is named by its label and has three lines', () => {
    mount(<Textarea label="Comment" value="" onInput={() => {}} maxLength={500} />);
    const field = container.querySelector('textarea');
    expect(field?.labels[0]?.textContent).toBe('Comment');
    expect(field?.getAttribute('rows')).toBe('3');
    expect(field?.maxLength).toBe(500);
  });

  it('reports what is typed', async () => {
    const onInput = vi.fn();
    mount(<Textarea label="Comment" value="" onInput={onInput} />);
    const field = container.querySelector('textarea');
    await act(() => {
      if (field === null) return;
      field.value = 'text';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onInput).toHaveBeenCalledWith('text');
  });
});
