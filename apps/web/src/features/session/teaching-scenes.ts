/** Authored fixture geometry compiled with the established board/layout vocabulary. */
import { emptyBoard, executeCommands } from "../board/reducer";
import {
  addGroup,
  labelInside,
  layoutHorizontal,
  connectObjects,
  inspectLayout,
} from "../board/layout";
import type { BoardDocument, DrawingCommand } from "../board/schema";

const commandTypes = {
  circle: "draw_circle",
  rectangle: "draw_rectangle",
  arrow: "draw_arrow",
  line: "draw_line",
  polygon: "draw_polygon",
  equation: "write_equation",
  text: "write_text",
  function: "plot_function",
} as const;
function draw(board: BoardDocument, command: DrawingCommand) {
  const result = executeCommands(board, [command]);
  if (!result.ok) throw new Error(result.error);
  return result.document;
}
function seed(board: BoardDocument, topic: string) {
  if (inspectLayout(board).issues.length)
    throw new Error(`Invalid ${topic} fixture layout`);
  const operations = board.objects.map((object) => {
    const label = board.layout?.labels.find((l) => l.labelId === object.id);
    return {
      type: commandTypes[object.data.kind],
      commandId: object.id,
      id: object.id,
      data: object.data,
      style: object.style,
      semantic: object.semantic ?? {
        label: object.id,
        role: label ? "node_label" : topic,
        ...(label
          ? { relationships: [{ type: "labels", targetId: label.containerId }] }
          : {}),
      },
    };
  });
  return { operations, layout: board.layout ?? null };
}
const highlight = (objectId: string, active = true) => ({
  type: "highlight_object",
  commandId: `highlight-${objectId}-${active}`,
  objectId,
  active,
});

export function teachingScenes() {
  let search = emptyBoard();
  const groups: string[] = [];
  for (const [index, value] of [2, 4, 6, 8, 10, 12, 14].entries()) {
    const id = `search-cell-${index}`;
    search = draw(search, {
      type: "draw_rectangle",
      commandId: id,
      id,
      data: { kind: "rectangle", x: 50, y: 200, width: 100, height: 80 },
      semantic: { label: id, role: "binary_search" },
    });
    search = labelInside(search, id, {
      id: `${id}-label`,
      text: `${value}`,
    }).document;
    const group = `${id}-group`;
    search = addGroup(search, group, [id, `${id}-label`]);
    groups.push(group);
  }
  search = layoutHorizontal(search, groups, {
    x: 100,
    y: 250,
    gap: 20,
    commandPrefix: "search-row",
  }).document;

  let triangle = emptyBoard();
  triangle = draw(triangle, {
    type: "draw_polygon",
    commandId: "triangle",
    id: "right-triangle",
    data: {
      kind: "polygon",
      points: [
        { x: 800, y: 100 },
        { x: 800, y: 400 },
        { x: 1100, y: 400 },
      ],
    },
    semantic: { label: "right triangle", role: "pythagoras" },
  });
  for (const [id, x, y, text] of [
    ["leg-a", 690, 230, "a=3"],
    ["leg-b", 910, 425, "b=4"],
    ["side-c", 1000, 190, "c=?"],
  ] as const)
    triangle = draw(triangle, {
      type: "write_text",
      commandId: id,
      id,
      data: { kind: "text", x, y, width: 85, height: 45, text, fontSize: 20 },
      semantic: { label: id, role: "side_label" },
    });

  let tcp = emptyBoard();
  tcp = draw(tcp, {
    type: "plot_function",
    commandId: "tcp-curve",
    id: "tcp-curve",
    data: {
      kind: "function",
      x: 100,
      y: 160,
      width: 750,
      height: 420,
      expression: "2^x",
      xMin: 0,
      xMax: 5,
      yMin: 0,
      yMax: 40,
    },
    semantic: {
      label: "congestion window curve",
      role: "tcp_congestion_control",
    },
  });
  tcp = draw(tcp, {
    type: "write_text",
    commandId: "tcp-axes",
    id: "tcp-axes",
    data: {
      kind: "text",
      x: 100,
      y: 610,
      width: 850,
      height: 50,
      text: "x: time (round trips); y: congestion window (segments), simplified",
      fontSize: 20,
    },
    semantic: { label: "TCP graph axes", role: "axis_label" },
  });
  const linear = {
    kind: "function",
    x: 100,
    y: 160,
    width: 750,
    height: 420,
    expression: "4*x",
    xMin: 0,
    xMax: 5,
    yMin: 0,
    yMax: 40,
  };

  let gradient = emptyBoard();
  gradient = draw(gradient, {
    type: "plot_function",
    commandId: "loss",
    id: "loss",
    data: {
      kind: "function",
      x: 100,
      y: 160,
      width: 650,
      height: 420,
      expression: "(x-3)^2",
      xMin: 0,
      xMax: 6,
      yMin: 0,
      yMax: 10,
    },
    semantic: { label: "quadratic loss valley", role: "gradient_descent" },
  });
  for (const [id, y] of [
    ["iterate", 200],
    ["lower-loss", 500],
  ] as const)
    gradient = draw(gradient, {
      type: "draw_circle",
      commandId: id,
      id,
      data: { kind: "circle", x: 950, y, radius: 30 },
      semantic: { label: id, role: "iterate" },
    });
  gradient = connectObjects(gradient, "iterate", "lower-loss", {
    id: "downhill-path",
  }).document;
  gradient = draw(gradient, {
    type: "write_text",
    commandId: "gradient-axes",
    id: "gradient-axes",
    data: {
      kind: "text",
      x: 100,
      y: 610,
      width: 850,
      height: 55,
      text: "x: parameter; y: loss. Walker moves downhill.",
      fontSize: 20,
    },
    semantic: { label: "gradient analogy", role: "axis_label" },
  });
  const descent = layoutHorizontal(gradient, ["iterate"], {
    x: 918.5,
    y: 318.5,
    commandPrefix: "descent-step",
  });

  let leaf = emptyBoard();
  leaf = draw(leaf, {
    type: "draw_circle",
    commandId: "counterexample-leaf",
    id: "counterexample-leaf",
    data: { kind: "circle", x: 1060, y: 680, radius: 35 },
    semantic: { label: "leaf with zero children", role: "counterexample" },
  });
  leaf = labelInside(leaf, "counterexample-leaf", {
    id: "leaf-zero",
    text: "0",
    padding: 8,
  }).document;
  const equation = (id: string, latex: string, y: number) => ({
    type: "write_equation",
    commandId: id,
    id,
    data: {
      kind: "equation",
      x: 650,
      y,
      width: 500,
      height: 100,
      latex,
      fontSize: 36,
    },
    semantic: { label: id, role: "equation" },
  });
  return {
    binary_search: [
      seed(search, "binary_search"),
      { operations: [highlight("search-cell-3")] },
      {
        operations: [
          highlight("search-cell-3", false),
          highlight("search-cell-5"),
        ],
      },
    ],
    pythagoras: [
      seed(triangle, "pythagoras"),
      {
        operations: [equation("Pythagoras rule", "a^2+b^2=c^2", 500)].map(
          (c) => ({ ...c, id: "py-rule", commandId: "py-rule" }),
        ),
      },
      {
        operations: [equation("Pythagoras example", "3^2+4^2=5^2", 650)].map(
          (c) => ({ ...c, id: "py-example", commandId: "py-example" }),
        ),
      },
    ],
    tcp_congestion_control: [
      seed(tcp, "tcp_congestion_control"),
      {
        operations: [
          {
            type: "update_object",
            commandId: "linear-growth",
            objectId: "congestion window curve",
            data: linear,
          },
        ],
      },
    ],
    gradient_descent: [
      seed(gradient, "gradient_descent"),
      {
        operations: descent.commands.map((op) =>
          op.type === "update_object"
            ? { ...op, objectId: "downhill-path" }
            : op,
        ),
      },
    ],
    binary_tree_counterexample: [seed(leaf, "binary_tree_counterexample")],
  };
}
