"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useStore } from "zustand";
import { BoardObjectView } from "./object-view";
import type { BoardStoreApi } from "./store";
import { INITIAL_VIEW, zoomAt, fitViewport } from "./viewport";
import { objectBounds, unionBounds } from "./layout-geometry";

function logicalPoint(svg: SVGSVGElement, clientX: number, clientY: number) {
  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  return point.matrixTransform(svg.getScreenCTM()?.inverse());
}

export function Whiteboard({
  store,
  showBounds = false,
}: {
  store: BoardStoreApi;
  showBounds?: boolean;
}) {
  const document = useStore(store, (s) => s.document),
    animations = useStore(store, (s) => s.animations),
    progress = useStore(store, (s) => s.progress);
  const [view, setView] = useState(INITIAL_VIEW);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{
    pointerId: number;
    x: number;
    y: number;
    originX: number;
    originY: number;
    scale: number;
  } | null>(null);
  const gridId = useId(),
    helpId = useId();

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const anchor = logicalPoint(svg, event.clientX, event.clientY);
      setView((current) =>
        zoomAt(current, event.deltaY < 0 ? 1.12 : 1 / 1.12, anchor),
      );
    };
    svg.addEventListener("wheel", wheel, { passive: false });
    return () => svg.removeEventListener("wheel", wheel);
  }, []);

  function zoom(factor: number) {
    setView((current) =>
      zoomAt(current, factor, {
        x: current.x + 600 / current.zoom,
        y: current.y + 400 / current.zoom,
      }),
    );
  }

  return (
    <section
      className="whiteboard-panel overflow-hidden"
      aria-label="Whiteboard engine"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <p className="text-sm font-semibold">
          Whiteboard{" "}
          <span className="board-revision ml-2 font-normal text-slate-500">
            {document.objects.length} objects · revision {document.revision}
          </span>
        </p>
        <div className="flex items-center gap-2 text-sm">
          <button
            type="button"
            className="board-tool"
            onClick={() =>
              setView(
                fitViewport(
                  document.objects.length
                    ? unionBounds(document.objects.map(objectBounds))
                    : null,
                ),
              )
            }
          >
            Fit diagram
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => zoom(1 / 1.25)}
            className="board-tool"
          >
            −
          </button>
          <span className="min-w-12 text-center" aria-label="Zoom level">
            {Math.round(view.zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => zoom(1.25)}
            className="board-tool"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setView(INITIAL_VIEW)}
            className="board-tool"
          >
            Reset view
          </button>
        </div>
      </div>
      <svg
        ref={svgRef}
        role="img"
        aria-label="Interactive whiteboard"
        aria-describedby={helpId}
        tabIndex={0}
        className="board-canvas block aspect-[3/2] w-full cursor-grab touch-none focus-visible:outline-2 focus-visible:outline-indigo-600 active:cursor-grabbing"
        viewBox={`${view.x} ${view.y} ${1200 / view.zoom} ${800 / view.zoom}`}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            originX: view.x,
            originY: view.y,
            scale:
              event.currentTarget.getScreenCTM()?.inverse().a ??
              1200 /
                view.zoom /
                event.currentTarget.getBoundingClientRect().width,
          };
        }}
        onPointerMove={(event) => {
          const d = drag.current;
          if (d && d.pointerId === event.pointerId)
            setView((current) => ({
              ...current,
              x: d.originX - (event.clientX - d.x) * d.scale,
              y: d.originY - (event.clientY - d.y) * d.scale,
            }));
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onKeyDown={(event) => {
          if (
            [
              "ArrowLeft",
              "ArrowRight",
              "ArrowUp",
              "ArrowDown",
              "+",
              "=",
              "-",
              "Home",
            ].includes(event.key)
          )
            event.preventDefault();
          if (event.key === "+" || event.key === "=") zoom(1.25);
          else if (event.key === "-") zoom(1 / 1.25);
          else if (event.key === "Home") setView(INITIAL_VIEW);
          else if (event.key.startsWith("Arrow"))
            setView((v) => ({
              ...v,
              x:
                v.x +
                (event.key === "ArrowRight"
                  ? 40
                  : event.key === "ArrowLeft"
                    ? -40
                    : 0) /
                  v.zoom,
              y:
                v.y +
                (event.key === "ArrowDown"
                  ? 40
                  : event.key === "ArrowUp"
                    ? -40
                    : 0) /
                  v.zoom,
            }));
        }}
      >
        <defs>
          <pattern
            id={gridId}
            width={40}
            height={40}
            patternUnits="userSpaceOnUse"
          >
            <circle cx={1} cy={1} r={0.8} fill="#e1e0da" />
          </pattern>
        </defs>
        <rect x={0} y={0} width={1200} height={800} fill={`url(#${gridId})`} />
        {document.objects.map((object) => (
          <BoardObjectView
            key={object.id}
            object={object}
            container={document.objects.find((candidate) =>
              object.semantic?.relationships?.some(
                (relation) =>
                  relation.type === "labels" &&
                  relation.targetId === candidate.id,
              ),
            )}
            progress={
              Object.hasOwn(progress, object.id)
                ? progress[object.id]
                : undefined
            }
            durationMs={
              Object.hasOwn(animations, object.id)
                ? animations[object.id]
                : undefined
            }
          />
        ))}
        {showBounds && (
          <g pointerEvents="none" aria-hidden="true" data-layout-bounds="true">
            {document.objects.map((o) => (
              <rect
                key={o.id}
                {...objectBounds(o)}
                fill="none"
                stroke="#db2777"
                strokeWidth={1}
                strokeDasharray="5 4"
              />
            ))}
            {document.layout?.groups.map((group) => {
              const members = document.objects.filter((o) =>
                group.objectIds.includes(o.id),
              );
              if (!members.length) return null;
              const bounds = unionBounds(members.map(objectBounds));
              return (
                <g key={group.id}>
                  <rect
                    {...bounds}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth={1.5}
                    strokeDasharray="9 6"
                  />
                  <text
                    x={bounds.x}
                    y={bounds.y - 5}
                    fontSize={12}
                    fill="#2563eb"
                  >
                    {group.id}
                  </text>
                </g>
              );
            })}
          </g>
        )}
        {!document.objects.length && (
          <text
            x={600}
            y={400}
            textAnchor="middle"
            fontSize={24}
            fill="#64748b"
          >
            Your board is ready.
          </text>
        )}
      </svg>
      <p
        id={helpId}
        className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500"
      >
        Drag to pan. Scroll or use +/− to zoom. Arrow keys pan; Home resets. Fit
        diagram to focus on your work.
      </p>
    </section>
  );
}
