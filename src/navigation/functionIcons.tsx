/*
 * The one place that says how each function of Domus looks: its icon, its colour (a --fn-* token of
 * glassTokens.css) and its name. Casa, the navigation bar and the loading rings all read it
 * (REGOLE-app.md §10, decided 2026-11-22).
 */
import { forwardRef } from 'react';
import { BarChart3, Box, DoorOpen, Droplet, Settings, Shield, Thermometer, Trash, type LucideIcon, type LucideProps } from 'lucide-react';
import type { TranslationKey } from '../i18n/translations';

export type DomusFunctionId =
  | 'rooms'
  | 'casa'
  | 'security'
  | 'climate'
  | 'energy'
  | 'irrigation'
  | 'waste'
  | 'mower'
  | 'settings';

/** The robot mower of the prototype (caricamenti.html): lucide has none. Registered only, no page uses it yet. */
const MowerIcon = forwardRef<SVGSVGElement, LucideProps>(function MowerIcon({ size = 24, strokeWidth = 2, ...props }, ref) {
  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M5 16c0-4 3-7 7-7s7 3 7 7z" />
      <circle cx="8" cy="18" r="1.6" />
      <circle cx="16" cy="18" r="1.6" />
    </svg>
  );
});

export type DomusFunctionLook = Readonly<{
  icon: LucideIcon;
  /** The colour token, as a CSS value. */
  color: string;
  name: TranslationKey;
}>;

export const FUNCTION_LOOKS: Readonly<Record<DomusFunctionId, DomusFunctionLook>> = {
  rooms: { icon: DoorOpen, color: 'var(--fn-app)', name: 'navigation.rooms' },
  casa: { icon: Box, color: 'var(--fn-casa)', name: 'navigation.casa' },
  security: { icon: Shield, color: 'var(--fn-security)', name: 'casa.fn.security' },
  climate: { icon: Thermometer, color: 'var(--fn-climate)', name: 'casa.fn.climate' },
  energy: { icon: BarChart3, color: 'var(--fn-energy)', name: 'casa.fn.energy' },
  irrigation: { icon: Droplet, color: 'var(--fn-irrigation)', name: 'casa.fn.irrigation' },
  waste: { icon: Trash, color: 'var(--fn-waste)', name: 'casa.fn.waste' },
  mower: { icon: MowerIcon, color: 'var(--fn-irrigation)', name: 'common.mower' },
  settings: { icon: Settings, color: 'var(--fn-tool)', name: 'navigation.settings' },
};

export const functionLookOf = (id: DomusFunctionId) => FUNCTION_LOOKS[id];
