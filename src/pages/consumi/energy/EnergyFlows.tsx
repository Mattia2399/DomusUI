import React from 'react';
import { BatteryMedium, Car, House, Sun, UtilityPole, type LucideIcon } from 'lucide-react';
import { STILL_KW, type EnergyNow } from './energyPageModel';
import type { EnergyPageCopy } from './energyPageCopy';
import type { EnergyModuleId } from '../../../services/energyCoreClient';

/*
 * The flows around the house (docs/design/sezioni/energia.html, variant A): the house in the middle, around it
 * only what the plant has. Dots run where the energy goes: more kW, more dots and faster. A dashed line means
 * nothing passes there now. Under "reduce motion" the dots stay still along the line.
 */

const VIEW = { width: 360, height: 350 };
const HOME = { x: 180, y: 178, r: 36 };
const NODE_R = 26;

type Node = {
  id: EnergyModuleId;
  color: string;
  icon: LucideIcon;
  at: [number, number];
  kw: number;
  /** Energy goes from this node to the house. */
  toHome: boolean;
  name: string;
  value: string;
  /** Labels at the right (top and bottom nodes) or under it (side nodes). */
  labelRight: boolean;
};

function usePrefersReducedMotion() {
  const [reduce, setReduce] = React.useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  React.useEffect(() => {
    const query = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;
    if (!query) return undefined;
    const follow = () => setReduce(query.matches);
    query.addEventListener?.('change', follow);
    return () => query.removeEventListener?.('change', follow);
  }, []);
  return reduce;
}

export function EnergyFlows({ now, c, formatKw, onOpen }: { now: EnergyNow; c: EnergyPageCopy; formatKw: (kw: number) => string; onOpen?: (id: EnergyModuleId) => void }) {
  const reduce = usePrefersReducedMotion();
  const kw = (value: number) => `${formatKw(value)} kW`;
  const still = c('node.still');
  const grid = now.grid ?? 0;
  const battery = now.battery ?? 0;
  const nodes: Node[] = [];
  if (now.has.solar) {
    const solar = now.solar ?? 0;
    nodes.push({ id: 'solar', color: 'var(--energy-sun)', icon: Sun, at: [180, 36], kw: solar, toHome: true, name: c('node.solar'), value: now.solar === null ? '—' : kw(solar), labelRight: true });
  }
  nodes.push({
    id: 'grid',
    color: 'var(--energy-grid)',
    icon: UtilityPole,
    at: [38, 178],
    kw: Math.abs(grid),
    toHome: grid > 0,
    name: grid < -STILL_KW ? c('node.gridOut') : grid > STILL_KW ? c('node.gridIn') : c('node.grid'),
    value: now.grid === null ? '—' : kw(Math.abs(grid)),
    labelRight: false,
  });
  if (now.has.battery) {
    nodes.push({
      id: 'battery',
      color: 'var(--energy-battery)',
      icon: BatteryMedium,
      at: [322, 178],
      kw: Math.abs(battery),
      toHome: battery < 0,
      name: now.soc === null ? c('node.battery') : c('node.batteryPct', { n: Math.round(now.soc) }),
      value: now.battery === null ? '—' : battery > STILL_KW ? `+${kw(battery)}` : battery < -STILL_KW ? `−${kw(-battery)}` : still,
      labelRight: false,
    });
  }
  if (now.has.wallbox) {
    const car = now.car ?? 0;
    nodes.push({ id: 'wallbox', color: 'var(--energy-car)', icon: Car, at: [180, 318], kw: car, toHome: false, name: c('node.car'), value: now.car === null ? '—' : car > STILL_KW ? kw(car) : still, labelRight: true });
  }

  return (
    <svg className="energy-flows" viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} role="img" aria-label={c('flows.label')} data-testid="energy-flows">
      {nodes.map((node) => <FlowLine key={`line-${node.id}`} node={node} reduce={reduce} />)}
      {nodes.map((node) => {
        const [x, y] = node.at;
        const on = node.kw >= STILL_KW;
        const Icon = node.icon;
        const labelX = node.labelRight ? x + NODE_R + 12 : x;
        const anchor = node.labelRight ? 'start' : 'middle';
        const nameY = node.labelRight ? y - 3 : y + NODE_R + 20;
        const open = onOpen ? () => onOpen(node.id) : undefined;
        return (
          <g
            key={node.id}
            className="energy-flows-node"
            data-node={node.id}
            data-on={on || undefined}
            role={open ? 'button' : undefined}
            tabIndex={open ? 0 : undefined}
            aria-label={open ? c('node.open', { name: `${node.name}, ${node.value}` }) : undefined}
            onClick={open}
            onKeyDown={open ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                open();
              }
            } : undefined}
          >
            <circle cx={x} cy={y} r={NODE_R} fill={node.color} opacity={on ? 1 : 0.45} />
            <Icon x={x - 12} y={y - 12} width={24} height={24} color="var(--fn-on-fill)" strokeWidth={2.1} aria-hidden="true" />
            <text className="energy-flows-name" x={labelX} y={nameY} textAnchor={anchor}>{node.name}</text>
            <text className="energy-flows-value" x={labelX} y={nameY + 20} textAnchor={anchor}>{node.value}</text>
          </g>
        );
      })}
      <circle cx={HOME.x} cy={HOME.y} r={HOME.r} fill="var(--fn-energy)" />
      <House x={HOME.x - 15} y={HOME.y - 15} width={30} height={30} color="var(--fn-on-fill)" strokeWidth={2.1} aria-hidden="true" />
    </svg>
  );
}

function FlowLine({ node, reduce }: { node: Node; reduce: boolean }) {
  const [x, y] = node.at;
  const dx = HOME.x - x;
  const dy = HOME.y - y;
  const length = Math.hypot(dx, dy);
  const ux = dx / length;
  const uy = dy / length;
  let from: [number, number] = [x + ux * (NODE_R + 6), y + uy * (NODE_R + 6)];
  let to: [number, number] = [HOME.x - ux * (HOME.r + 6), HOME.y - uy * (HOME.r + 6)];
  if (!node.toHome) [from, to] = [to, from];
  const on = node.kw >= STILL_KW;
  const path = `M${from[0].toFixed(1)} ${from[1].toFixed(1)} L${to[0].toFixed(1)} ${to[1].toFixed(1)}`;
  if (!on) {
    return <path d={path} className="energy-flows-idle" strokeDasharray="2 7" strokeLinecap="round" fill="none" />;
  }
  const span = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const count = Math.max(2, Math.min(9, Math.round(node.kw * 2.2), Math.floor(span / 15)));
  const duration = span / (26 + node.kw * 16);
  return (
    <g data-flow={node.id}>
      <path d={path} stroke={node.color} strokeWidth={3} strokeLinecap="round" opacity={0.35} fill="none" />
      {Array.from({ length: count }, (_, index) => {
        const t = index / count;
        if (reduce) {
          return <circle key={index} r={4.5} fill={node.color} cx={(from[0] + (to[0] - from[0]) * t).toFixed(1)} cy={(from[1] + (to[1] - from[1]) * t).toFixed(1)} />;
        }
        return (
          <circle key={index} r={4.5} fill={node.color}>
            <animateMotion dur={`${duration.toFixed(2)}s`} begin={`${(-t * duration).toFixed(2)}s`} repeatCount="indefinite" path={path} />
          </circle>
        );
      })}
    </g>
  );
}

export default EnergyFlows;
