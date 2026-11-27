export type Viewport = { x: number; y: number; zoom: number };
export const INITIAL_VIEW: Viewport = { x: 0, y: 0, zoom: 1 };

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
