import type { JSX } from 'preact';

export type IconProps = {
  readonly size?: number;
  readonly className?: string;
};

function Icon({ size = 16, className = '', d }: IconProps & { readonly d: string }): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

// Linear, on a 24 grid, stroke 2, always next to a label (design README, "Iconography").
export function ResetIcon(props: IconProps): JSX.Element {
  return <Icon {...props} d="M4 12a8 8 0 1 0 2.34-5.66M4 4v5h5" />;
}

/** `draw` of the stroke order (design decision 188). */
export function PlayIcon(props: IconProps): JSX.Element {
  return <Icon {...props} d="M7 4.5v15l12-7.5z" />;
}
