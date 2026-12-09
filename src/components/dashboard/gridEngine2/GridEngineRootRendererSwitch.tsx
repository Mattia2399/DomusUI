import React, { Suspense, useEffect, useMemo, useRef, type ReactNode, type Ref } from 'react';
import type { GridItem } from '../../../types/dashboardModels';
import { GridEngineRootRendererBoundary } from './GridEngineRootRendererBoundary';
import { validateGridEngineRootGeometry, type RootRendererGeometry } from './gridEngineRootGeometry';
import type { GridEngineRootRendererProps } from './GridEngineRootRenderer';

const LazyGridEngineRootRenderer = React.lazy(async () => {
  const module = await import('./GridEngineRootRenderer');
  return { default: module.GridEngineRootRenderer };
});

type GridEngineRootRendererSwitchProps = RootRendererGeometry & {
  readonly enabled: boolean;
  readonly breakpoint: string;
  readonly className?: string;
  readonly layout: readonly GridItem[];
  readonly children: ReactNode;
  readonly containerRef?: Ref<HTMLDivElement>;
  readonly gestureState?: string;
  readonly gestureActiveId?: string | null;
  readonly gestureVisualOffset?: Readonly<{ x: number; y: number }>;
  /** Shown while the renderer loads, if it fails, or when it is not enabled. */
  readonly fallback: ReactNode;
};

function rendererProps(props: GridEngineRootRendererSwitchProps): GridEngineRootRendererProps {
  return {
    breakpoint: props.breakpoint,
    className: props.className,
    layout: props.layout,
    width: props.width,
    cols: props.cols,
    rowHeight: props.rowHeight,
    gap: props.gap,
    padding: props.padding,
    containerRef: props.containerRef,
    gestureState: props.gestureState,
    gestureActiveId: props.gestureActiveId,
    gestureVisualOffset: props.gestureVisualOffset,
    children: props.children,
  };
}

export function GridEngineRootRendererSwitch(props: GridEngineRootRendererSwitchProps) {
  const warnedReasonsRef = useRef<Set<string>>(new Set());
  const validation = useMemo(
    () => validateGridEngineRootGeometry(props.layout, props),
    [props.cols, props.gap, props.layout, props.padding, props.rowHeight, props.width],
  );
  const unsupportedReason = validation.valid === false ? validation.reason : null;

  useEffect(() => {
    if (!props.enabled || !unsupportedReason || warnedReasonsRef.current.has(unsupportedReason)) return;
    warnedReasonsRef.current.add(unsupportedReason);
    const overlappingItems = props.layout.flatMap((item, index) =>
      props.layout.slice(0, index)
        .filter((previous) => (
          item.x < previous.x + previous.w &&
          item.x + item.w > previous.x &&
          item.y < previous.y + previous.h &&
          item.y + item.h > previous.y
        ))
        .map((previous) => ({
          first: { i: previous.i, x: previous.x, y: previous.y, w: previous.w, h: previous.h },
          second: { i: item.i, x: item.x, y: item.y, w: item.w, h: item.h },
        })),
    );
    console.warn('[DomusUI:grid-engine2:renderer]', {
      event: 'unsupported-geometry',
      message: unsupportedReason,
      breakpoint: props.breakpoint,
      overlappingItems,
    });
  }, [props.breakpoint, props.enabled, props.layout, unsupportedReason]);

  if (!props.enabled || validation.valid === false) return <>{props.fallback}</>;

  return (
    <GridEngineRootRendererBoundary fallback={props.fallback}>
      <Suspense fallback={props.fallback}>
        <LazyGridEngineRootRenderer {...rendererProps(props)} />
      </Suspense>
    </GridEngineRootRendererBoundary>
  );
}
