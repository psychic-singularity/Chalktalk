"use client";

import { useId, useMemo, type CSSProperties, type SVGProps } from "react";
import { dataBounds, type BoardData, type BoardObject } from "./schema";
import { renderEquation } from "./equation";
import { sampleFunction } from "./expression";
import { wrapText, parseArrayLabel } from "./text-layout";

export const COLORS = {
  ink: "#273448",
  blue: "#4f46e5",
  red: "#dc2626",
  green: "#15803d",
  purple: "#7c3aed",
  amber: "#b45309",
};

function Equation({
  data,
  className,
}: {
  data: Extract<BoardData, { kind: "equation" }>;
  className?: string;
}) {
  const result = useMemo(() => renderEquation(data.latex), [data.latex]);
  return (
    <foreignObject
      x={data.x}
      y={data.y}
      width={data.width}
      height={data.height}
      className={className}
    >
      <div
        className="board-equation"
        style={{
          fontSize: data.fontSize,
          color: "inherit",
          width: "100%",
          height: "100%",
          overflow: "auto",
        }}
      >
        {result.error ? (
          <span>Equation unavailable</span>
        ) : (
          <div dangerouslySetInnerHTML={{ __html: result.html }} />
        )}
      </div>
    </foreignObject>
  );
}

function FunctionPlot({
  data,
  props,
}: {
  data: Extract<BoardData, { kind: "function" }>;
  props: SVGProps<SVGPathElement>;
}) {
  const clipId = useId();
  const runs = useMemo(() => sampleFunction(data), [data]);
  const xZero =
    data.x + ((0 - data.xMin) / (data.xMax - data.xMin)) * data.width;
  const yZero = data.y + (data.yMax / (data.yMax - data.yMin)) * data.height;
  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <rect x={data.x} y={data.y} width={data.width} height={data.height} />
        </clipPath>
      </defs>
      <rect
        x={data.x}
        y={data.y}
        width={data.width}
        height={data.height}
        fill="none"
        stroke="#cbd5e1"
        strokeWidth={1}
      />
      <g clipPath={`url(#${clipId})`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i} stroke="#e2e8f0" strokeWidth={1}>
            <line
              x1={data.x + (i * data.width) / 4}
              x2={data.x + (i * data.width) / 4}
              y1={data.y}
              y2={data.y + data.height}
            />
            <line
              x1={data.x}
              x2={data.x + data.width}
              y1={data.y + (i * data.height) / 4}
              y2={data.y + (i * data.height) / 4}
            />
          </g>
        ))}
        {xZero >= data.x && xZero <= data.x + data.width && (
          <line
            x1={xZero}
            x2={xZero}
            y1={data.y}
            y2={data.y + data.height}
            stroke="#64748b"
            strokeWidth={1.5}
          />
        )}
        {yZero >= data.y && yZero <= data.y + data.height && (
          <line
            x1={data.x}
            x2={data.x + data.width}
            y1={yZero}
            y2={yZero}
            stroke="#64748b"
            strokeWidth={1.5}
          />
        )}
        <path
          {...props}
          fill="none"
          d={runs
            .map((run) =>
              run
                .map(
                  (p, i) =>
                    `${i ? "L" : "M"}${p.x.toFixed(3)},${p.y.toFixed(3)}`,
                )
                .join(" "),
            )
            .join(" ")}
        />
      </g>
      <g fill="#64748b" stroke="none" fontSize={14}>
        <text x={data.x + 6} y={data.y + 18}>
          {data.yMax}
        </text>
        <text x={data.x + 6} y={data.y + data.height - 8}>
          {data.yMin}
        </text>
        <text
          x={data.x + data.width - 8}
          y={data.y + data.height - 8}
          textAnchor="end"
        >
          x: {data.xMin} … {data.xMax}
        </text>
      </g>
    </g>
  );
}

export function BoardObjectView({
  object,
  durationMs,
  progress,
  container,
}: {
  object: BoardObject;
  durationMs?: number;
  progress?: number;
  container?: BoardObject;
}) {
  const clipId = useId();
  const { data, style } = object;
  const animate =
    progress === undefined && durationMs != null && durationMs > 0;
  const strokeProps = {
    stroke: COLORS[style.stroke],
    strokeWidth: style.strokeWidth,
    fill: style.fill === "none" ? "none" : COLORS[style.fill],
    fillOpacity: 0.12 * (progress ?? 1),
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    pathLength: 1,
    strokeDasharray: progress !== undefined && progress < 1 ? 1 : undefined,
    strokeDashoffset:
      progress !== undefined && progress < 1 ? 1 - progress : undefined,
    className: animate ? "board-stroke" : undefined,
    style: { "--draw-duration": `${durationMs ?? 0}ms` } as CSSProperties,
  };
  const writeClass = animate ? "board-write" : undefined;
  let node: React.ReactNode;
  switch (data.kind) {
    case "rectangle":
      node = (
        <rect
          {...strokeProps}
          x={data.x}
          y={data.y}
          width={data.width}
          height={data.height}
          rx={object.semantic ? 10 : 0}
        />
      );
      break;
    case "circle":
      node = (
        <circle {...strokeProps} cx={data.x} cy={data.y} r={data.radius} />
      );
      break;
    case "line":
      node = (
        <line
          {...strokeProps}
          x1={data.x1}
          y1={data.y1}
          x2={data.x2}
          y2={data.y2}
        />
      );
      break;
    case "arrow": {
      const angle = Math.atan2(data.y2 - data.y1, data.x2 - data.x1),
        size = Math.min(
          16,
          Math.hypot(data.x2 - data.x1, data.y2 - data.y1) / 3,
        );
      const a = {
        x: data.x2 - size * Math.cos(angle - Math.PI / 6),
        y: data.y2 - size * Math.sin(angle - Math.PI / 6),
      };
      const b = {
        x: data.x2 - size * Math.cos(angle + Math.PI / 6),
        y: data.y2 - size * Math.sin(angle + Math.PI / 6),
      };
      node = (
        <path
          {...strokeProps}
          fill="none"
          d={`M${data.x1},${data.y1} L${data.x2},${data.y2} M${a.x},${a.y} L${data.x2},${data.y2} L${b.x},${b.y}`}
        />
      );
      break;
    }
    case "polygon":
      node = (
        <polygon
          {...strokeProps}
          points={data.points.map((p) => `${p.x},${p.y}`).join(" ")}
        />
      );
      break;
    case "text": {
      const lines = wrapText(data.text, data.width, data.fontSize);
      const centered = object.semantic?.role === "node_label";
      const cell =
        container?.semantic?.role === "array_cell" &&
        data.height >= 64 &&
        data.width >= 150
          ? parseArrayLabel(data.text)
          : null;
      node = (
        <>
          <defs>
            <clipPath id={clipId}>
              <rect
                x={data.x}
                y={data.y}
                width={data.width}
                height={data.height}
              />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`} className={writeClass}>
            {cell ? (
              <text
                x={data.x + data.width / 2}
                textAnchor="middle"
                stroke="none"
                fill={COLORS.ink}
              >
                <tspan
                  x={data.x + data.width / 2}
                  y={data.y + 13}
                  fontSize={12}
                  fill={COLORS.blue}
                >
                  {cell.pointers}
                </tspan>
                <tspan
                  x={data.x + data.width / 2}
                  y={data.y + 38}
                  fontSize={24}
                  fontWeight={600}
                >
                  {cell.value}
                </tspan>
                <tspan
                  x={data.x + data.width / 2}
                  y={data.y + 58}
                  fontSize={12}
                  fill="#64748b"
                >
                  index {cell.index}
                </tspan>
              </text>
            ) : (
              <text
                x={centered ? data.x + data.width / 2 : data.x + 2}
                textAnchor={centered ? "middle" : "start"}
                y={
                  centered
                    ? data.y +
                      (data.height - lines.length * data.fontSize * 1.35) / 2 +
                      data.fontSize
                    : data.y + data.fontSize + 2
                }
                fill={COLORS[style.stroke]}
                stroke="none"
                fontSize={data.fontSize}
              >
                {lines.map((line, i) => (
                  <tspan
                    key={i}
                    x={centered ? data.x + data.width / 2 : data.x + 2}
                    dy={i ? data.fontSize * 1.35 : 0}
                  >
                    {line}
                  </tspan>
                ))}
              </text>
            )}
          </g>
        </>
      );
      break;
    }
    case "equation":
      node = <Equation data={data} className={writeClass} />;
      break;
    case "function":
      node = <FunctionPlot data={data} props={strokeProps} />;
      break;
    default: {
      const unreachable: never = data;
      throw new Error(`Unknown board kind: ${unreachable}`);
    }
  }
  const bounds = dataBounds(data);
  return (
    <g
      data-object-id={object.id}
      data-object-kind={data.kind}
      data-object-role={object.semantic?.role}
      data-object-revision={object.revision}
      data-draw-progress={progress}
      style={
        {
          color: COLORS[style.stroke],
          "--draw-duration": `${durationMs ?? 0}ms`,
        } as CSSProperties
      }
    >
      <title>
        {data.kind === "text"
          ? data.text
          : data.kind === "equation"
            ? data.latex
            : `${data.kind}: ${object.id}`}
      </title>
      {object.highlighted && (
        <rect
          data-highlight="true"
          x={bounds.x - 8}
          y={bounds.y - 8}
          width={bounds.width + 16}
          height={bounds.height + 16}
          rx={8}
          fill="#6366f1"
          fillOpacity={0.12}
          stroke="#4f46e5"
          strokeWidth={2}
        />
      )}
      <g
        opacity={
          data.kind === "text" || data.kind === "equation"
            ? progress
            : undefined
        }
      >
        {node}
      </g>
    </g>
  );
}
