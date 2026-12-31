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

// Linear, on a 24 grid, stroke 2, next to a label but for the switch of the sound in a session
// (design README, "Iconography").
export function ResetIcon(props: IconProps): JSX.Element {
  return <Icon {...props} d="M4 12a8 8 0 1 0 2.34-5.66M4 4v5h5" />;
}

/** `draw` of the stroke order (design decision 188). */
export function PlayIcon(props: IconProps): JSX.Element {
  return <Icon {...props} d="M7 4.5v15l12-7.5z" />;
}

/** `listen`: the sound of a kana (P10 plan, D11). */
export function SoundIcon(props: IconProps): JSX.Element {
  return (
    <Icon
      {...props}
      d="M4 9.5v5h3.5l5 4v-13l-5 4zM16 9.2a4 4 0 0 1 0 5.6M18.7 6.5a7.8 7.8 0 0 1 0 11"
    />
  );
}

/** The sound is off, on its switch in a session. */
export function SoundOffIcon(props: IconProps): JSX.Element {
  return <Icon {...props} d="M4 9.5v5h3.5l5 4v-13l-5 4zM16.5 9l6 6M22.5 9l-6 6" />;
}
