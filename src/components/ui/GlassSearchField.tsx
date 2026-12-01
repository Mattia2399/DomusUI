import clsx from 'clsx';
import { Search, X } from 'lucide-react';
import './glassSearchField.css';

export type GlassSearchFieldProps = {
  value: string;
  onChange: (value: string) => void;
  /** Spoken name of the field. */
  label: string;
  placeholder?: string;
  /** Spoken name of the × that empties it. */
  clearLabel: string;
  className?: string;
};

/*
 * A field to search a list by name, at the measures of the prototypes (irrigazione-prototipo.html, sheetPick
 * .field): 48 high, radius 16, the colour of a control, the magnifier at the left, × to empty it.
 */
export function GlassSearchField({ value, onChange, label, placeholder, clearLabel, className }: GlassSearchFieldProps) {
  return (
    <label className={clsx('glass-search-field', className)}>
      <Search size={17} strokeWidth={2.2} aria-hidden="true" />
      <input
        type="search"
        value={value}
        aria-label={label}
        placeholder={placeholder ?? label}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Esc empties the field first; only an empty field lets the sheet close.
          if (event.key === 'Escape' && value) {
            event.stopPropagation();
            onChange('');
          }
        }}
      />
      {value ? (
        <button type="button" aria-label={clearLabel} onClick={() => onChange('')}>
          <X size={15} strokeWidth={2.4} aria-hidden="true" />
        </button>
      ) : null}
    </label>
  );
}

export default GlassSearchField;
