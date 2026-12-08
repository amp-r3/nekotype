import type { JSX } from 'preact';

// A run of kana and the marks ゛ ゜: the split keeps the runs at the odd places.
const KANA_RUN = /([\u3040-\u30ff]+)/;

export type MnemonicProps = { readonly text: string };

/**
 * The memory aid for a kana's shape (design decisions 185, 186): the text in `fur-dim`, a kana
 * inside it in its own font and `fur`. Its sizes are in `strokes.css`, which the screen links.
 */
export function Mnemonic({ text }: MnemonicProps): JSX.Element {
  return (
    <p className="nk-mnemo text-ui-body text-fur-dim" data-testid="mnemonic">
      {text.split(KANA_RUN).map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="text-fur font-jp" lang="ja">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </p>
  );
}
