import type { JSX } from 'preact';
import type { TranslationPart } from '@/shared/i18n';

/** A figure of an end screen: its name over the number, large, with its unit, small. */
export function Figure({
  lead,
  parts,
  className,
  testId,
}: {
  readonly lead: string;
  readonly parts: readonly TranslationPart[];
  readonly className?: string;
  readonly testId: string;
}): JSX.Element {
  return (
    <div className={`flex flex-col gap-1 ${className ?? ''}`}>
      <p className="text-ui-caption text-fur-dim">{lead}</p>
      <p className="text-fur flex items-baseline" data-testid={testId}>
        {parts.map((part, i) =>
          part.param ? (
            <span key={i} className="text-mono-stat font-mono">
              {part.text}
            </span>
          ) : (
            <span key={i} className="text-mono-romaji text-fur-dim font-mono whitespace-pre">
              {part.text}
            </span>
          ),
        )}
      </p>
    </div>
  );
}
