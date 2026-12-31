/*
 * The sheet of the app (level 3 and quick actions): inside a PageFrame it takes the shape of the page,
 * elsewhere the one given by `layout`.
 */
import React, { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { GlassButton } from './GlassButton';
import GlassModal from './GlassModal';
import { usePageFrame, type PageFunction } from './PageFrame';
import { useI18n } from '../../i18n/I18nProvider';
import './pageFrame.css';

export type GlassSheetAction = {
  label: ReactNode;
  /** At the left of the label. */
  icon?: ReactNode;
  onPress: () => void;
  /** It cannot be done now: a start in the past. */
  disabled?: boolean;
};

export type GlassSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  title: ReactNode;
  /** A small line under the title. */
  detail?: ReactNode;
  children: ReactNode;
  /** The main command, as wide as the sheet, in the colour of the function: "Inserisci · Fuori casa". */
  action?: GlassSheetAction;
  /** A small centred note under it, only when the entity tells it ("Hai 45 secondi per uscire."). */
  note?: ReactNode;
  /** Other commands at the bottom, when the main one is not enough. */
  footer?: ReactNode;
  /** Spoken name of the close control; "Indietro" in a contained detail, "Chiudi finestra" elsewhere. */
  closeLabel?: string;
  /**
   * Its shape when no PageFrame is around, as over a panel: from the bottom, or a column at the right.
   * `auto`: a column where the screen is wide, from the bottom on a phone (the pages of Settings).
   * `window`: in the middle, at most 560 px wide, over a dimmed page that keeps its width
   * (a tablet: the panel of a Dashboard card, dashboard-modifica.html).
   */
  layout?: 'sheet' | 'column' | 'auto' | 'window';
  /** The content brings its own head (title and Fine or close): the sheet shows none, the title stays spoken. */
  bare?: boolean;
  /** Over something already open, as a panel. */
  zIndex?: number;
  /** The colour of the action and of the tint, when it is a device's and not a function's: a sheet is in a portal and cannot inherit it. */
  accent?: { color: string; ink: string };
  /** The function it belongs to, when the page around is not that function's: Rifiuti over Casa. */
  fn?: PageFunction;
  /**
   * Where it opens on a wide screen. `nearest` (the default): the subpage or panel it is drawn in.
   * `open`: the subpage or panel open on the screen, wherever it is drawn: a sheet of the whole app
   * (the confirmation of a sensitive action) takes that column's place instead of opening over it.
   */
  host?: 'nearest' | 'open';
  /**
   * One step back inside the sheet (consumi-configura.html: from Energia to «Cosa vuoi configurare?»): a ‹ at the
   * left of the head. Where the sheet takes the place of a column, its ‹ already goes back: it does this instead.
   */
  back?: { label: string; onPress: () => void };
};

/** How many embedded sheets each surface holds: the surface shows its own content again only when all are gone. */
const embeddedCount = new WeakMap<HTMLElement, number>();

/** The subpage or panel open on the screen, the last drawn: the one a sheet of the whole app belongs to. */
function openSurface(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const shown = (element: HTMLElement) => element.getClientRects().length > 0;
  const subpages = [...document.querySelectorAll<HTMLElement>('.page-subpage')].filter(shown);
  if (subpages.length) return subpages[subpages.length - 1];
  const panels = [...document.querySelectorAll<HTMLElement>('.context-sidebar, .device-context-surface, .dv-panel-side')].filter(shown);
  return panels.length ? panels[panels.length - 1] : null;
}

/**
 * A sheet: the third level and the quick actions (choose a mode, type a code, start a zone).
 * In a narrow page it rises from the bottom. On a wide page, a detail opened from a subpage
 * or device panel replaces that surface's content; a sheet opened directly from the page
 * still uses a column at the right.
 * The shape comes from the page around (PageFrame), not from the window; with no PageFrame it
 * rises from the bottom. Closed by the visible control or Esc, and outside when it has a scrim.
 * Built on GlassModal: portal,
 * theme, focus kept inside and given back. When it opens the focus goes to the sheet, not to the
 * X: the ring of the focus shows only with the keyboard. docs/design/app/REGOLE-app.md §4.
 */
/** The width from which a sheet opens as a column: the one of the panels of Stanze (phone up to 760 px). */
const WIDE_QUERY = '(min-width: 761px)';

function useWideScreen(active: boolean) {
  const read = () => active && typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WIDE_QUERY).matches;
  const [wide, setWide] = React.useState(read);
  React.useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const list = window.matchMedia(WIDE_QUERY);
    const update = () => setWide(list.matches);
    update();
    list.addEventListener?.('change', update);
    return () => list.removeEventListener?.('change', update);
  }, [active]);
  return wide;
}

export function GlassSheet({ isOpen, onClose, title, detail, children, action, note, footer, closeLabel, layout: askedLayout, bare = false, zIndex, accent, fn, host = 'nearest', back }: GlassSheetProps) {
  const { t } = useI18n();
  const frame = usePageFrame();
  const wide = useWideScreen(askedLayout === 'auto');
  const ownLayout = askedLayout === 'auto' ? (wide ? 'column' : 'sheet') : askedLayout;
  const layout = ownLayout ?? frame?.layout ?? 'sheet';
  const contentRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  // undefined means that the host has not been resolved yet. Do not paint a column
  // on the body while the portal is moving into the existing surface.
  const [surface, setSurface] = useState<HTMLElement | null | undefined>(undefined);
  const openRef = useRef(isOpen);
  openRef.current = isOpen;
  const embedded = layout === 'column' && Boolean(surface);

  // A detail opened from a subpage or device panel takes that surface's place on wide screens.
  // The anchor stays in the React tree so the existing page and panel state remain intact.
  useLayoutEffect(() => {
    if (isOpen && layout === 'column') {
      if (host === 'open') {
        setSurface(openSurface());
        return;
      }
      const nearest = anchorRef.current?.closest<HTMLElement>('.page-subpage, .panel-shell');
      setSurface(nearest?.classList.contains('panel-shell')
        ? nearest.closest<HTMLElement>('.context-sidebar, .device-context-surface, .dv-panel-side, [role="dialog"]') ?? nearest
        : nearest ?? null);
    } else if (layout !== 'column') {
      setSurface(null);
    }
  }, [isOpen, layout, host]);

  useLayoutEffect(() => {
    if (!embedded || !surface) return undefined;
    const scrollTop = surface.scrollTop;
    surface.scrollTop = 0;
    embeddedCount.set(surface, (embeddedCount.get(surface) ?? 0) + 1);
    surface.classList.add('has-context-detail', 'is-context-detail-transitioning');
    return () => {
      const left = (embeddedCount.get(surface) ?? 1) - 1;
      embeddedCount.set(surface, left);
      // Another sheet still holds the surface (a confirmation over a detail): its content stays hidden.
      if (left > 0) return;
      surface.classList.remove('has-context-detail', 'is-context-detail-transitioning');
      surface.scrollTop = scrollTop;
    };
  }, [embedded, surface]);
  useLayoutEffect(() => {
    if (!isOpen && embedded && surface) surface.classList.add('is-context-detail-transitioning');
  }, [isOpen, embedded, surface]);
  const bottom =
    action || note || footer ? (
      <>
        {footer}
        {action ? (
          <GlassButton variant="pill" className="page-sheet-action" disabled={action.disabled} onClick={action.onPress}>
            {action.icon ? (
              <span aria-hidden="true" className="flex">
                {action.icon}
              </span>
            ) : null}
            {action.label}
          </GlassButton>
        ) : null}
        {note ? <p className="page-sheet-note">{note}</p> : null}
      </>
    ) : undefined;
  return (
    <>
      <span ref={anchorRef} hidden aria-hidden="true" />
      <GlassModal
        // Inside a page, it waits for the page to know its width: it opens with its shape, never with the other.
        isOpen={isOpen && (frame && !ownLayout ? frame.measured : true) && (layout !== 'column' || surface !== undefined)}
        onClose={embedded && back ? back.onPress : onClose}
        title={title}
        description={detail}
        footer={bottom}
        leading={
          back && !embedded && !bare ? (
            <button type="button" className="glass-sheet-close glass-sheet-back h-10 w-10" onClick={back.onPress} aria-label={back.label}>
              <ChevronLeft size={20} strokeWidth={2.4} />
            </button>
          ) : undefined
        }
        closeLabel={embedded && back ? back.label : closeLabel ?? t(embedded ? 'common.back' : 'common.closeDialog')}
        closeIcon={embedded ? <ChevronLeft size={22} strokeWidth={2} /> : undefined}
        portalTarget={embedded ? surface : undefined}
        onExitComplete={() => {
          if (!openRef.current && layout === 'column') setSurface(undefined);
        }}
        onEnterComplete={() => surface?.classList.remove('is-context-detail-transitioning')}
        initialFocusRef={contentRef}
        overlayData={{ layout: embedded ? 'embedded' : layout, fn: fn ?? frame?.fn, bare: bare ? 'true' : undefined }}
        zIndex={zIndex}
        panelStyle={accent ? ({ '--fn-accent': accent.color, '--fn-on-fill': accent.ink } as React.CSSProperties) : undefined}
        panelMotion={layout === 'column' ? 'side' : layout === 'window' ? 'pop' : 'rise'}
        showCloseButton={!bare}
        className="page-sheet-overlay"
        panelClassName="page-sheet"
        bodyClassName="page-sheet-body"
        footerClassName="page-sheet-footer"
        backdropClassName="page-sheet-scrim"
      >
        <div ref={contentRef} tabIndex={-1} className="page-sheet-content">
          {children}
        </div>
      </GlassModal>
    </>
  );
}

export default GlassSheet;
