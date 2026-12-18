import { Check } from 'lucide-react';
import { useDashboardGroupWords } from '../../../i18n/dashboardGroupTranslations';
import './groupPick.css';

/*
 * The dot in the top-left corner of a card in Modifica (raggruppa.html): 22 px to see, 44 px to touch,
 * inside the card. It chooses the card for a new group; the card itself keeps its own touch.
 */
export function GroupPickDot({ name, checked, onToggle }: { name: string; checked: boolean; onToggle: () => void }) {
  const words = useDashboardGroupWords();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={words('pick', { name })}
      className={checked ? 'group-pick-dot is-checked' : 'group-pick-dot'}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      <span aria-hidden="true">{checked ? <Check size={13} strokeWidth={3} /> : null}</span>
    </button>
  );
}
