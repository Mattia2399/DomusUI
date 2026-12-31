/**
 * The room the phone keeps for its status bar and its gestures.
 *
 * Inside Home Assistant the app lives in an iframe, where `env(safe-area-inset-*)` is always zero.
 * The panel is registered with `handle_safe_area`, so Home Assistant leaves that room to us and
 * says how much it is only on its own page, as `--safe-area-inset-*`. Here it is copied from the
 * iframe element, which has them all; the styles read the copy first (scripts/host-safe-area-plugin.ts).
 */
const SIDES = ['top', 'right', 'bottom', 'left'] as const;

export function followHostSafeArea(): void {
  try {
    // Null on its own page and in a page of another origin.
    const frame = window.frameElement;
    const host = frame?.ownerDocument.defaultView;
    if (!frame || !host) return;
    const copy = () => {
      const styles = host.getComputedStyle(frame);
      const read = (name: string) => styles.getPropertyValue(name).trim();
      for (const side of SIDES) {
        // The sidebar of Home Assistant already takes its own side.
        const value = (side === 'left' || side === 'right' ? read(`--safe-area-content-inset-${side}`) : '') || read(`--safe-area-inset-${side}`);
        document.documentElement.style.setProperty(`--safe-area-inset-${side}`, value);
      }
    };
    copy();
    // The Companion app says it when it can, also after the page has opened.
    window.addEventListener('resize', copy);
    new MutationObserver(copy).observe(frame.ownerDocument.documentElement, { attributes: true, attributeFilter: ['style'] });
  } catch {
    // Without the host the browser's own values stay.
  }
}
