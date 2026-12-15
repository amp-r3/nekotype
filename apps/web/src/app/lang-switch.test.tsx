// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { LangSwitch } from './lang-switch';

let container: HTMLDivElement;

afterEach(() => {
  render(null, container);
  container.remove();
});

describe('LangSwitch', () => {
  it('keeps the focus where it was on a mouse press, so Enter still starts the session', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    void act(() => {
      render(<LangSwitch />, container);
    });
    const button = container.querySelector('button');
    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    button?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});
