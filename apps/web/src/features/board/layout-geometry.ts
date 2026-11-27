import { dataBounds, type BoardObject } from "./schema";

export type Point = { x: number; y: number };
export type Bounds = Point & { width: number; height: number };
export const EPSILON = 1e-7;
export const isEdge = (o: BoardObject) =>
  o.data.kind === "line" || o.data.kind === "arrow";
export const isLabel = (o: BoardObject) =>
  o.data.kind === "text" || o.data.kind === "equation";
const pad = (o: BoardObject) =>
  isLabel(o) || o.data.kind === "function" ? 0 : o.style.strokeWidth / 2;

export function edgeSegments(object: BoardObject): [Point, Point][] {
  const d = object.data;
  if (d.kind !== "line" && d.kind !== "arrow") return [];
  const start = { x: d.x1, y: d.y1 },
    end = { x: d.x2, y: d.y2 };
  const segments: [Point, Point][] = [[start, end]];
  if (d.kind === "arrow") {
    const angle = Math.atan2(d.y2 - d.y1, d.x2 - d.x1),
      size = Math.min(16, Math.hypot(d.x2 - d.x1, d.y2 - d.y1) / 3);
    for (const sign of [-1, 1])
      segments.push([
        end,
        {
          x: d.x2 - size * Math.cos(angle + (sign * Math.PI) / 6),
          y: d.y2 - size * Math.sin(angle + (sign * Math.PI) / 6),
        },
      ]);
  }
  return segments;
}

/** Logical painted bounds: includes line caps/arrowheads, excludes transient highlights. */
export function objectBounds(object: BoardObject): Bounds {
  let b = dataBounds(object.data);
  if (isEdge(object)) {
    const points = edgeSegments(object).flat();
    b = pointsBounds(points);
  }
  const p = pad(object);
  return {
    x: b.x - p,
    y: b.y - p,
    width: b.width + 2 * p,
    height: b.height + 2 * p,
  };
}

export function pointsBounds(points: Point[]): Bounds {
  if (!points.length) throw new Error("Cannot measure an empty point set.");
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const p of points) {
    left = Math.min(left, p.x);
    top = Math.min(top, p.y);
    right = Math.max(right, p.x);
    bottom = Math.max(bottom, p.y);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}
export function unionBounds(bounds: Bounds[]): Bounds {
  if (!bounds.length) throw new Error("Cannot measure an empty group.");
  return pointsBounds(
    bounds.flatMap((b) => [
      { x: b.x, y: b.y },
      { x: b.x + b.width, y: b.y + b.height },
    ]),
  );
}
export const boxCorners = (b: Bounds): Point[] => [
  { x: b.x, y: b.y },
  { x: b.x + b.width, y: b.y },
  { x: b.x + b.width, y: b.y + b.height },
  { x: b.x, y: b.y + b.height },
];
export const center = (b: Bounds): Point => ({
  x: b.x + b.width / 2,
  y: b.y + b.height / 2,
});
export function boxesOverlap(a: Bounds, b: Bounds) {
  return (
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > EPSILON &&
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > EPSILON
  );
}
const polygon = (o: BoardObject) =>
  o.data.kind === "polygon" ? o.data.points : boxCorners(dataBounds(o.data));
const sides = (points: Point[]): [Point, Point][] =>
  points.map((p, i) => [p, points[(i + 1) % points.length]]);

export function pointSegmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    length = dx * dx + dy * dy;
  const t = length
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length))
    : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function intersectionTime(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
): number | null {
  const rx = b.x - a.x,
    ry = b.y - a.y,
    sx = d.x - c.x,
    sy = d.y - c.y;
  const denominator = rx * sy - ry * sx;
  if (Math.abs(denominator) < EPSILON) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / denominator;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / denominator;
  return t >= -EPSILON && t <= 1 + EPSILON && u >= -EPSILON && u <= 1 + EPSILON
    ? Math.max(0, Math.min(1, t))
    : null;
}
function segmentsDistance(a: Point, b: Point, c: Point, d: Point) {
  return intersectionTime(a, b, c, d) != null
    ? 0
    : Math.min(
        pointSegmentDistance(a, c, d),
        pointSegmentDistance(b, c, d),
        pointSegmentDistance(c, a, b),
        pointSegmentDistance(d, a, b),
      );
}
export function pointInPolygon(
  p: Point,
  points: Point[],
  boundary = true,
): boolean {
  if (sides(points).some(([a, b]) => pointSegmentDistance(p, a, b) < EPSILON))
    return boundary;
  let inside = false;
  for (const [a, b] of sides(points))
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  return inside;
}
function segmentInterior(a: Point, b: Point, points: Point[]): boolean {
  const times = [
    0,
    1,
    ...sides(points).flatMap(([c, d]) => {
      const t = intersectionTime(a, b, c, d);
      return t == null ? [] : [t];
    }),
  ].sort((x, y) => x - y);
  return times.slice(1).some(
    (t, i) =>
      t - times[i] > EPSILON &&
      pointInPolygon(
        {
          x: a.x + ((b.x - a.x) * (t + times[i])) / 2,
          y: a.y + ((b.y - a.y) * (t + times[i])) / 2,
        },
        points,
        false,
      ),
  );
}
function segmentHits(
  a: Point,
  b: Point,
  shape: BoardObject,
  extra = 0,
  paint = true,
) {
  const p = paint ? pad(shape) + extra : 0;
  if (shape.data.kind === "circle")
    return (
      pointSegmentDistance({ x: shape.data.x, y: shape.data.y }, a, b) <
      shape.data.radius + p - EPSILON
    );
  const points = polygon(shape);
  return (
    segmentInterior(a, b, points) ||
    (p > 0 &&
      sides(points).some(
        ([c, d]) => segmentsDistance(a, b, c, d) < p - EPSILON,
      ))
  );
}
/** Endpoint contact is intentional only if the edge does not travel through its endpoint node. */
export function edgePenetrates(edge: BoardObject, shape: BoardObject): boolean {
  return edgeSegments(edge).some(([a, b]) =>
    segmentHits(a, b, shape, 0, false),
  );
}
export function containsLabel(
  container: BoardObject,
  label: BoardObject,
): boolean {
  const points = boxCorners(dataBounds(label.data));
  if (container.data.kind === "circle") {
    const d = container.data;
    return points.every(
      (p) => Math.hypot(p.x - d.x, p.y - d.y) <= d.radius + EPSILON,
    );
  }
  const outline = polygon(container);
  return (
    points.every((p) => pointInPolygon(p, outline)) &&
    sides(points).every(([a, b]) => {
      const times = [
        0,
        1,
        ...sides(outline).flatMap(([c, d]) => {
          const t = intersectionTime(a, b, c, d);
          return t == null ? [] : [t];
        }),
      ].sort((x, y) => x - y);
      return times.slice(1).every(
        (t, i) =>
          t - times[i] <= EPSILON ||
          pointInPolygon(
            {
              x: a.x + ((b.x - a.x) * (t + times[i])) / 2,
              y: a.y + ((b.y - a.y) * (t + times[i])) / 2,
            },
            outline,
          ),
      );
    })
  );
}
export function objectsOverlap(a: BoardObject, b: BoardObject): boolean {
  if (!boxesOverlap(objectBounds(a), objectBounds(b))) return false;
  if (isEdge(a) && isEdge(b)) return false; // Wire crossings are not placement errors.
  if (isEdge(a))
    return edgeSegments(a).some(([p, q]) => segmentHits(p, q, b, pad(a)));
  if (isEdge(b)) return objectsOverlap(b, a);
  if (a.data.kind === "circle") {
    const c = { x: a.data.x, y: a.data.y },
      r = a.data.radius + pad(a);
    if (b.data.kind === "circle")
      return (
        Math.hypot(c.x - b.data.x, c.y - b.data.y) <
        r + b.data.radius + pad(b) - EPSILON
      );
    const points = polygon(b);
    return (
      pointInPolygon(c, points, false) ||
      points.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < r - EPSILON) ||
      sides(points).some(
        ([p, q]) => pointSegmentDistance(c, p, q) < r + pad(b) - EPSILON,
      )
    );
  }
  if (b.data.kind === "circle") return objectsOverlap(b, a);
  const pa = polygon(a),
    pb = polygon(b),
    padding = pad(a) + pad(b);
  if (
    pa.some((p) => pointInPolygon(p, pb, false)) ||
    pb.some((p) => pointInPolygon(p, pa, false))
  )
    return true;
  if (
    sides(pa).some(([p, q]) => segmentInterior(p, q, pb)) ||
    sides(pb).some(([p, q]) => segmentInterior(p, q, pa))
  )
    return true;
  const ca = center(pointsBounds(pa)),
    cb = center(pointsBounds(pb));
  if (
    [ca, cb].some(
      (p) => pointInPolygon(p, pa, false) && pointInPolygon(p, pb, false),
    )
  )
    return true;
  return (
    padding > 0 &&
    sides(pa).some(([p, q]) =>
      sides(pb).some(
        ([r, s]) => segmentsDistance(p, q, r, s) < padding - EPSILON,
      ),
    )
  );
}

/** Shape boundary on a ray from its center, used for cardinal and automatic ports. */
export function boundaryPort(
  object: BoardObject,
  direction: Point,
  gap: number,
): Point {
  const c = center(dataBounds(object.data));
  const length = Math.hypot(direction.x, direction.y);
  if (length < EPSILON)
    throw new Error("Connector endpoints have coincident centers.");
  const unit = { x: direction.x / length, y: direction.y / length };
  let distance: number;
  if (object.data.kind === "circle") distance = object.data.radius;
  else {
    const far = { x: c.x + unit.x * 10000, y: c.y + unit.y * 10000 };
    const times = sides(polygon(object)).flatMap(([a, b]) => {
      const t = intersectionTime(c, far, a, b);
      return t == null ? [] : [t * 10000];
    });
    if (!times.length)
      throw new Error("Cannot find a connector port on this shape.");
    distance = Math.max(...times);
  }
  return {
    x: c.x + unit.x * (distance + pad(object) + gap),
    y: c.y + unit.y * (distance + pad(object) + gap),
  };
}
