"""Bounded orthogonal routing over fixed obstacles, independent of lesson subjects."""

import heapq
import math
from functools import cache

Point = tuple[float, float]
Box = tuple[float, float, float, float]
Port = tuple[Point, Point]  # Shape-boundary endpoint and exterior routing endpoint.


def segment_hits_box(a: Point, b: Point, box: Box, padding=0):
    x, y, w, h = box
    low, high = 0.0, 1.0
    for origin, delta, start, end in (
        (a[0], b[0] - a[0], x - padding, x + w + padding),
        (a[1], b[1] - a[1], y - padding, y + h + padding),
    ):
        if abs(delta) < 1e-9:
            if not start <= origin <= end:
                return False
        else:
            one, two = sorted(((start - origin) / delta, (end - origin) / delta))
            low, high = max(low, one), min(high, two)
            if low > high:
                return False
    return True


def route_orthogonal(starts: list[Port], ends: list[Port], obstacles: list[Box]):
    """Prefer short routes with few bends; return None rather than moving existing objects.

    A compressed visibility grid includes obstacle corridors and exterior shape ports.
    Bounds cover the existing 1200x800 canvas with room for stroke/arrowhead ink.
    Search and output size are capped to the teaching command budget.
    """
    if not starts or not ends:
        return None
    xs = sorted(
        {
            12.0,
            1188.0,
            *(p[1][0] for p in starts + ends),
            *(v for x, _, w, _ in obstacles for v in (x - 1, x + w + 1)),
        }
    )
    ys = sorted(
        {
            12.0,
            788.0,
            *(p[1][1] for p in starts + ends),
            *(v for _, y, _, h in obstacles for v in (y - 1, y + h + 1)),
        }
    )
    xs, ys = [x for x in xs if 12 <= x <= 1188], [y for y in ys if 12 <= y <= 788]
    if len(xs) * len(ys) > 50000:
        return None
    x_indices, y_indices = {x: i for i, x in enumerate(xs)}, {y: i for i, y in enumerate(ys)}

    @cache
    def clear(a, b):
        return not any(segment_hits_box(a, b, box) for box in obstacles)

    def port_state(port):
        inner, outer = port
        if outer[0] not in x_indices or outer[1] not in y_indices or not clear(outer, outer):
            return None
        return x_indices[outer[0]], y_indices[outer[1]], int(inner[0] == outer[0])

    targets = {}
    for port in ends:
        state = port_state(port)
        if state:
            targets.setdefault(state[:2], []).append((state[2], port))
    queue, distances, parents, origins = [], {}, {}, {}
    for port in starts:
        state = port_state(port)
        if state:
            cost = math.dist(*port)
            distances[state], parents[state], origins[state] = cost, None, port[0]
            heapq.heappush(queue, (cost, state))
    best, finish, final_inner, visited = math.inf, None, None, 0
    while queue and visited < 50000:
        cost, state = heapq.heappop(queue)
        if cost != distances[state]:
            continue
        if cost >= best:
            break
        visited += 1
        ix, iy, axis = state
        point = xs[ix], ys[iy]
        for end_axis, port in targets.get((ix, iy), []):
            total = cost + math.dist(*port) + (20 if axis != end_axis else 0)
            if total < best:
                best, finish, final_inner = total, state, port[0]
        for nx, ny, direction in (
            (ix - 1, iy, 0),
            (ix + 1, iy, 0),
            (ix, iy - 1, 1),
            (ix, iy + 1, 1),
        ):
            if not (0 <= nx < len(xs) and 0 <= ny < len(ys)):
                continue
            target = xs[nx], ys[ny]
            next_state = nx, ny, direction
            next_cost = cost + math.dist(point, target) + (20 if direction != axis else 0)
            if next_cost < distances.get(next_state, math.inf) and clear(point, target):
                distances[next_state], parents[next_state] = next_cost, state
                heapq.heappush(queue, (next_cost, next_state))
    if finish is None:
        return None
    points = [final_inner]
    cursor = finish
    while cursor is not None:
        points.append((xs[cursor[0]], ys[cursor[1]]))
        root = cursor
        cursor = parents[cursor]
    points.append(origins[root])
    points.reverse()
    compact = []
    for point in points:
        if compact and point == compact[-1]:
            continue
        while len(compact) > 1 and (
            compact[-2][0] == compact[-1][0] == point[0]
            or compact[-2][1] == compact[-1][1] == point[1]
        ):
            compact.pop()
        compact.append(point)
    return compact if 2 <= len(compact) <= 9 else None
