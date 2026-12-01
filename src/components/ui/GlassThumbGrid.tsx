import React from 'react';
import clsx from 'clsx';
import { controlBlocked, controlStateAria, controlStateClass, type GlassControlState } from './glassControl';
import { choiceFromKey } from './glassChoice';
import './glassThumbGrid.css';

export type GlassThumbOption<T extends string> = {
  value: T;
  /** The name under the picture; also the name of the choice for screen readers. */
  label: string;
  /** The picture of the choice (a background, a layout…). It fills the tile and is never interactive. */
  preview: React.ReactNode;
};

export type GlassThumbGridProps<T extends string> = GlassControlState & {
  options: readonly GlassThumbOption<T>[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
};

/**
 * One choice among pictures with their name: a radiogroup, moved with the arrow keys, Home and End.
 * docs/design/app/impostazioni.html, Aspetto › Sfondo.
 */
export function GlassThumbGrid<T extends string>({ options, value, onChange, ariaLabel, className, disabled, pending, error }: GlassThumbGridProps<T>) {
  const state = { disabled, pending, error };
  const blocked = controlBlocked(state);
  const buttons = React.useRef(new Map<T, HTMLButtonElement>());
  const values = options.map((option) => option.value);
  const firstStop = value && values.includes(value) ? value : values[0];

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={blocked || undefined}
      {...controlStateAria(state)}
      className={clsx('glass-thumb-grid', controlStateClass(state), className)}
      onKeyDown={(event) => {
        if (blocked) return;
        const next = choiceFromKey(event.key, values, value);
        if (next === undefined) return;
        event.preventDefault();
        onChange(next);
        buttons.current.get(next)?.focus();
      }}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            ref={(node) => {
              if (node) buttons.current.set(option.value, node);
              else buttons.current.delete(option.value);
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={option.value === firstStop ? 0 : -1}
            disabled={blocked}
            className={clsx('glass-thumb', on && 'is-on')}
            onClick={() => onChange(option.value)}
          >
            <span className="glass-thumb-preview" aria-hidden="true">
              {option.preview}
            </span>
            <span className="glass-thumb-label">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default GlassThumbGrid;
