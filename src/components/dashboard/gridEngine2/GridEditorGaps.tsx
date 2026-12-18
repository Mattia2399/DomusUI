import { X } from 'lucide-react';
import { clsx } from 'clsx';
import { useI18n } from '../../../i18n/I18nProvider';
import { calculateGridEngineRootItemPosition, type RootRendererGeometry } from './gridEngineRootGeometry';
import type { GridLayoutGap } from './gridLayoutGaps';

/** Below this height the words do not fit with the ×: only the × stays. */
const LOW_GAP_PX = 64;

/**
 * The empty spaces of Libera over the cards being edited (roadmap 32b, dashboard-modifica.html):
 * a dashed tile where a space is, with × to close it. It lies over the grid at the same geometry.
 */
export function GridEditorGaps({ gaps, geometry, onClose }: { gaps: readonly GridLayoutGap[]; geometry: RootRendererGeometry; onClose: (gap: GridLayoutGap) => void }) {
  const { t } = useI18n();
  if (gaps.length === 0) return null;
  return (
    <div className="dashboard-gap-layer">
      {gaps.map((gap) => {
        const position = calculateGridEngineRootItemPosition({ i: gap.id, x: gap.x, y: gap.y, w: gap.w, h: gap.h }, geometry);
        return (
          <div
            key={gap.id}
            className={clsx('dashboard-gap', position.height < LOW_GAP_PX && 'is-low')}
            data-grid-engine-gap={gap.id}
            data-grid-no-drag="true"
            style={{ left: position.left, top: position.top, width: position.width, height: position.height }}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          >
            <span>{t('dashboard.edit.gap.label')}</span>
            <button type="button" className="dashboard-gap-x" aria-label={t('dashboard.edit.gap.remove')} title={t('dashboard.edit.gap.remove')} onClick={() => onClose(gap)}>
              <X size={14} strokeWidth={2.6} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
