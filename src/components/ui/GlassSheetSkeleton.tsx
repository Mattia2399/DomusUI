import type { ReactNode } from 'react';
import { GlassSheet } from './GlassSheet';
import { GlassSkeleton } from './GlassSkeleton';
import { useI18n } from '../../i18n/I18nProvider';

/** Keeps an action sheet open while its content chunk is loading. */
export function GlassSheetSkeleton({ title, onClose, layout, accent }: {
  title?: ReactNode;
  onClose: () => void;
  layout?: 'sheet' | 'column';
  accent?: { color: string; ink: string };
}) {
  const { t } = useI18n();
  return (
    <GlassSheet isOpen onClose={onClose} title={title ?? t('common.loading')} layout={layout} accent={accent}>
      <GlassSkeleton shape="rows" />
    </GlassSheet>
  );
}

export default GlassSheetSkeleton;
