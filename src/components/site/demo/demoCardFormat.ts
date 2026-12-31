import type { GridV2CardFormat } from '../../widgets/cardCapabilityRegistry';
import type { CardSpan } from './DemoCard';

/**
 * The format of a card from its box on the site, as the Dashboard does
 * (Grid Engine 2): on the 12 columns of a computer U is 2 columns, W 4 and
 * X 8; on the 2 columns of a phone U is 1 and W 2. The rows are the number after ×.
 */
export function demoCardFormat(span: CardSpan, breakpoint: string): GridV2CardFormat {
  const phone = breakpoint === 'xs' || breakpoint === 'sm';
  const width = phone ? (span.w >= 2 ? 'W' : 'U') : span.w >= 8 ? 'X' : span.w >= 4 ? 'W' : 'U';
  return `${width}×${span.h}` as GridV2CardFormat;
}
