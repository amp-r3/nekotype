import type { ComponentChildren, JSX } from 'preact';
import { useId } from 'preact/hooks';

export type TextareaProps = {
  readonly label: ComponentChildren;
  readonly value: string;
  readonly onInput: (value: string) => void;
  readonly rows?: number;
  readonly maxLength?: number;
  readonly disabled?: boolean;
};

/**
 * The multi-line form of the design's field (design Input, decision 167): three lines, at least
 * 88px, resizable vertically. Inside a `.nk-dialog` it is filled with `bg` (decision 127). Its
 * styles are in `entities/prompt/ui/report-dialog.css`. Not in the barrel: only the report dialog
 * uses it.
 */
export function Textarea({
  label,
  value,
  onInput,
  rows = 3,
  maxLength,
  disabled = false,
}: TextareaProps): JSX.Element {
  const id = useId();
  return (
    <div className="nk-input">
      <label htmlFor={id} className="nk-input__label text-ui-caption">
        {label}
      </label>
      <textarea
        id={id}
        className="nk-input__field nk-textarea"
        value={value}
        rows={rows}
        maxLength={maxLength}
        disabled={disabled}
        onInput={(event) => {
          onInput(event.currentTarget.value);
        }}
      />
    </div>
  );
}
