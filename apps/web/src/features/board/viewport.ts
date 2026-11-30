export type Viewport = { x: number; y: number; zoom: number };
export const INITIAL_VIEW: Viewport = { x: 0, y: 0, zoom: 1 };

/** Camera-only fit, invoked explicitly so narration never moves existing geometry. */
export function fitViewport(
  bounds: { x: number; y: number; width: number; height: number } | null,
): Viewport {
  if (!bounds) return INITIAL_VIEW;
  const zoom = Math.min(
    2,
    1200 / (bounds.width + 96),
    800 / (bounds.height + 96),
  );
  return {
    zoom,
    x: bounds.x + bounds.width / 2 - 600 / zoom,
    y: bounds.y + bounds.height / 2 - 400 / zoom,
  };
}

export function zoomAt(
  view: Viewport,
  factor: number,
  anchor = { x: 600, y: 400 },
): Viewport {
  const zoom = Math.max(0.5, Math.min(4, view.zoom * factor));
  return {
    zoom,
    x: anchor.x - ((anchor.x - view.x) * view.zoom) / zoom,
    y: anchor.y - ((anchor.y - view.y) * view.zoom) / zoom,
  };
}
