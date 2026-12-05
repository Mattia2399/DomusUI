import React from 'react';
import clsx from 'clsx';
import { useEditorWords } from '../../i18n/editorTranslations';
import './editor.css';

export type SizeOption = {
  id: string;
  /** "Mini", "Standard", "Espansa": the words of the card. */
  label: string;
  w: number;
  h: number;
  available?: boolean;
};

export type SizePickerProps = {
  options: readonly SizeOption[];
  /** The one in use; none when the card has an older size, shown as it is. */
  value: string | null;
  onChange: (option: SizeOption) => void;
  label: string;
  current?: { w: number; h: number } | null;
  /** One column and one row of the real grid, in pixels: the drawings take the shape the card will have. */
  cell?: SizeCell | null;
};

export type SizeCell = { width: number; height: number; columnGap: number; rowGap: number };

const DRAWING_MAX = { width: 72, height: 64 };

/** The drawing of a size, in its proportions. */
const sketch = (w: number, h: number) => ({ width: Math.min(DRAWING_MAX.width, 16 * w + 4 * (w - 1)), height: Math.min(DRAWING_MAX.height, 12 * h + 3 * (h - 1)) });

/* With the real grid, every size at one common scale: the biggest fills the space, the others keep their size beside it. */
function drawingsOf(sizes: readonly { w: number; h: number }[], cell: SizeCell | null | undefined) {
  if (!cell || cell.width <= 0 || cell.height <= 0) return (w: number, h: number) => sketch(w, h);
  const pixels = (w: number, h: number) => ({
    width: w * cell.width + Math.max(0, w - 1) * cell.columnGap,
    height: h * cell.height + Math.max(0, h - 1) * cell.rowGap,
  });
  const widest = Math.max(1, ...sizes.map((size) => pixels(size.w, size.h).width));
  const tallest = Math.max(1, ...sizes.map((size) => pixels(size.w, size.h).height));
  const scale = Math.min(DRAWING_MAX.width / widest, DRAWING_MAX.height / tallest);
  return (w: number, h: number) => {
    const real = pixels(w, h);
    return { width: Math.max(8, Math.round(real.width * scale)), height: Math.max(8, Math.round(real.height * scale)) };
  };
}

/* The sizes of a card, each with its drawing, applied as soon as one is touched. */
export function SizePicker({ options, value, onChange, label, current, cell }: SizePickerProps) {
  const words = useEditorWords();
  const old = value === null && current ? current : null;
  const drawing = drawingsOf(old ? [...options, old] : options, cell);
  return (
    <div role="radiogroup" aria-label={label} className={clsx('editor-sizes', old && 'has-current')}>
      {old ? (
        <button type="button" role="radio" aria-checked className="is-on">
          <i aria-hidden="true" style={drawing(old.w, old.h)} />
          {words('sizeCurrent', { size: `${old.w}×${old.h}` })}
        </button>
      ) : null}
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={value === option.id}
          aria-label={`${option.label}, ${option.w}×${option.h}`}
          disabled={option.available === false}
          className={clsx(value === option.id && 'is-on')}
          onClick={() => onChange(option)}
        >
          <i aria-hidden="true" style={drawing(option.w, option.h)} />
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default SizePicker;
