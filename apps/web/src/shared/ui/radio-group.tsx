import type { ComponentChildren, JSX } from 'preact';
import { useId } from 'preact/hooks';

export type RadioGroupProps = {
  readonly label: ComponentChildren;
  readonly options: readonly { readonly value: string; readonly label: ComponentChildren }[];
  // `null`: nothing is chosen in advance, and the caller waits for a choice (decision 167).
  readonly value: string | null;
  readonly onChange?: (value: string) => void;
  readonly disabled?: boolean;
};

/**
 * One choice of a few, each too long for `Segmented` (design RadioGroup): native radios under a
 * legend, so `Tab` reaches the group and the arrows move in it. Its styles are in the report dialog's
 * stylesheet (`entities/prompt/ui/report-dialog.css`). Not in the barrel: only that dialog uses it.
 */
export function RadioGroup({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: RadioGroupProps): JSX.Element {
  const name = useId();
  return (
    <fieldset className="nk-radios" disabled={disabled}>
      <legend className="nk-radios__l text-ui-caption">{label}</legend>
      {options.map((option) => (
        <label key={option.value} className="nk-radio text-ui-body">
          <input
            type="radio"
            name={name}
            className="nk-radio__i"
            value={option.value}
            checked={value === option.value}
            onChange={() => {
              onChange?.(option.value);
            }}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
