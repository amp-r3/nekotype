import type { ComponentChildren, JSX } from 'preact';
import { CatMark } from '@/shared/ui/cat-mark';

/** A section of the profile: its heading and rows, `space-6` apart. */
export function Section({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ComponentChildren;
}): JSX.Element {
  return (
    <section className="flex flex-col gap-6">
      <h2 className="text-ui-heading text-fur">{title}</h2>
      {children}
    </section>
  );
}

/**
 * A row: the name and what it does on the left, the control on the right (under the text on a
 * phone). `note` is a reserved line under the description: the reason a control is disabled
 * (design decisions 121, 190).
 */
export function SettingRow({
  label,
  hint,
  note,
  children,
}: {
  readonly label: string;
  readonly hint: string;
  readonly note?: string;
  readonly children: ComponentChildren;
}): JSX.Element {
  return (
    <div className="flex w-full items-center justify-between gap-6 max-sm:flex-col max-sm:items-start max-sm:gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-ui-label text-fur">{label}</span>
        <span className="text-ui-caption text-fur-dim">{hint}</span>
        {note !== undefined && (
          <span className="text-ui-caption text-fur-dim min-h-4" data-testid="row-note">
            {note}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

/**
 * The "you" block at the top of the profile (design decisions 190, 191): the cat mark, the name and
 * what is under it; `aside` (sign out) on the right, under the block on a phone.
 */
export function YouBlock({
  name,
  children,
  aside,
}: {
  readonly name: string;
  readonly children: ComponentChildren;
  readonly aside?: ComponentChildren;
}): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-6 max-sm:flex-col max-sm:items-start max-sm:gap-4">
      <div className="flex min-w-0 items-start gap-4">
        <CatMark className="flex-none" />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-ui-heading text-fur wrap-anywhere" data-testid="account-name">
            {name}
          </span>
          {children}
        </div>
      </div>
      {aside}
    </div>
  );
}
