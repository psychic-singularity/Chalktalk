/** Deterministic development fixtures composed exclusively from existing drawing commands. */
import { emptyBoard, executeCommands } from "./reducer";
import {
  boardDocumentSchema,
  type BoardDocument,
  type DrawingCommand,
} from "./schema";
import {
  addGroup,
  alignItems,
  connectObjects,
  labelInside,
  layoutHorizontal,
  layoutVertical,
} from "./layout";
import { emptyLayout, type LayoutMetadata } from "./layout-schema";

export type DiagramExample = {
  name: string;
  commands: unknown[];
  layout?: LayoutMetadata;
};
class ExampleBuilder {
  document = emptyBoard();
  constructor(title: string) {
    this.draw({
      type: "write_text",
      commandId: "layout-title",
      id: "layout-title",
      data: {
        kind: "text",
        x: 48,
        y: 28,
        width: 1050,
        height: 60,
        text: title,
        fontSize: 28,
      },
    });
  }
  draw(command: DrawingCommand) {
    const result = executeCommands(this.document, [command]);
    if (!result.ok) throw new Error(result.error);
    this.document = result.document;
  }
  node(id: string, text: string, circle = false) {
    this.draw(
      circle
        ? {
            type: "draw_circle",
            commandId: `${id}-draw`,
            id,
            data: { kind: "circle", x: 100, y: 220, radius: 34 },
          }
        : {
            type: "draw_rectangle",
            commandId: `${id}-draw`,
            id,
            data: { kind: "rectangle", x: 80, y: 200, width: 180, height: 80 },
          },
    );
    this.document = labelInside(this.document, id, {
      id: `${id}-text`,
      text,
      padding: circle ? 8 : 12,
    }).document;
    this.document = addGroup(this.document, `${id}-group`, [id, `${id}-text`]);
    return `${id}-group`;
  }
  connect(from: string, to: string, id: string, label?: string) {
    this.document = connectObjects(this.document, from, to, {
      id,
      ...(label
        ? { label: { id: `${id}-label`, text: label, width: 90 } }
        : {}),
    }).document;
  }
  result(name: string): DiagramExample {
    return {
      name,
      commands: this.document.appliedCommands,
      layout: this.document.layout ?? emptyLayout(),
    };
  }
}

function flowchart() {
  const b = new ExampleBuilder("Flowchart · grouped nodes and labeled arrows");
  const nodes = [
    b.node("flow-start", "Start"),
    b.node("flow-process", "Calculate"),
    b.node("flow-end", "Show result"),
  ];
  b.document = layoutVertical(b.document, nodes, {
    x: 430,
    y: 160,
    gap: 100,
    commandPrefix: "flow-stack",
  }).document;
  b.connect("flow-start", "flow-process", "flow-first", "next");
  b.connect("flow-process", "flow-end", "flow-second", "result");
  return b.result("Layout · Flowchart");
}
function binaryTree() {
  const b = new ExampleBuilder(
    "Binary tree · level spacing and boundary ports",
  );
  const nodes = Object.fromEntries(
    [16, 8, 24, 4, 12, 20, 28].map((n) => [
      n,
      b.node(`tree-${n}`, `${n}`, true),
    ]),
  );
  b.document = layoutHorizontal(b.document, [nodes[16]], {
    x: 564.5,
    y: 150,
    commandPrefix: "tree-root",
  }).document;
  b.document = layoutHorizontal(b.document, [nodes[8], nodes[24]], {
    x: 289.5,
    y: 330,
    gap: 479,
    commandPrefix: "tree-middle",
  }).document;
  b.document = layoutHorizontal(b.document, [nodes[4], nodes[12]], {
    x: 164.5,
    y: 530,
    gap: 179,
    commandPrefix: "tree-left",
  }).document;
  b.document = layoutHorizontal(b.document, [nodes[20], nodes[28]], {
    x: 714.5,
    y: 530,
    gap: 179,
    commandPrefix: "tree-right",
  }).document;
  for (const [from, to] of [
    [16, 8],
    [16, 24],
    [8, 4],
    [8, 12],
    [24, 20],
    [24, 28],
  ])
    b.connect(`tree-${from}`, `tree-${to}`, `tree-edge-${from}-${to}`);
  return b.result("Layout · Binary tree");
}
function array() {
  const b = new ExampleBuilder(
    "Array · equal spacing and intentional contained labels",
  );
  const groups: string[] = [];
  for (const [i, value] of [2, 4, 8, 16, 32].entries()) {
    const id = `array-${i}`;
    b.draw({
      type: "draw_rectangle",
      commandId: `${id}-draw`,
      id,
      data: { kind: "rectangle", x: 80, y: 200, width: 120, height: 76 },
    });
    b.document = labelInside(b.document, id, {
      id: `${id}-text`,
      text: `${value}`,
    }).document;
    b.document = addGroup(b.document, `${id}-group`, [id, `${id}-text`]);
    groups.push(`${id}-group`);
  }
  b.document = layoutHorizontal(b.document, groups, {
    x: 220,
    y: 280,
    gap: 16,
    commandPrefix: "array-row",
  }).document;
  b.draw({
    type: "write_equation",
    commandId: "array-length-draw",
    id: "array-length",
    data: {
      kind: "equation",
      x: 220,
      y: 430,
      width: 650,
      height: 80,
      latex: "\\mathrm{length} = 5",
      fontSize: 28,
    },
  });
  return b.result("Layout · Array");
}
function geometricFigure() {
  const b = new ExampleBuilder(
    "Geometry · explicit annotation overlap and an equation panel",
  );
  b.draw({
    type: "draw_polygon",
    commandId: "geo-triangle-draw",
    id: "geo-triangle",
    data: {
      kind: "polygon",
      points: [
        { x: 140, y: 360 },
        { x: 440, y: 360 },
        { x: 140, y: 140 },
      ],
    },
  });
  b.draw({
    type: "draw_rectangle",
    commandId: "geo-angle-draw",
    id: "geo-angle",
    data: { kind: "rectangle", x: 140, y: 340, width: 20, height: 20 },
  });
  b.draw({
    type: "write_text",
    commandId: "geo-base-draw",
    id: "geo-base",
    data: {
      kind: "text",
      x: 230,
      y: 390,
      width: 140,
      height: 40,
      text: "base",
      fontSize: 20,
    },
  });
  b.draw({
    type: "write_text",
    commandId: "geo-height-draw",
    id: "geo-height",
    data: {
      kind: "text",
      x: 40,
      y: 200,
      width: 80,
      height: 40,
      text: "height",
      fontSize: 20,
    },
  });
  b.draw({
    type: "draw_rectangle",
    commandId: "geo-panel-draw",
    id: "geo-panel",
    data: { kind: "rectangle", x: 560, y: 150, width: 570, height: 160 },
  });
  b.draw({
    type: "write_equation",
    commandId: "geo-equation-draw",
    id: "geo-equation",
    data: {
      kind: "equation",
      x: 615,
      y: 200,
      width: 460,
      height: 80,
      latex: "a^2 + b^2 = c^2",
      fontSize: 28,
    },
  });
  b.document.layout = {
    ...emptyLayout(),
    labels: [{ labelId: "geo-equation", containerId: "geo-panel" }],
    allowedOverlaps: [
      {
        a: "geo-angle",
        b: "geo-triangle",
        reason: "Right-angle annotation intentionally touches the triangle.",
      },
    ],
  };
  b.document = addGroup(b.document, "geo-figure-group", [
    "geo-triangle",
    "geo-angle",
    "geo-base",
    "geo-height",
  ]);
  b.document = addGroup(b.document, "geo-equation-group", [
    "geo-panel",
    "geo-equation",
  ]);
  b.document = layoutHorizontal(
    b.document,
    ["geo-figure-group", "geo-equation-group"],
    { x: 48, y: 210, gap: 100, commandPrefix: "geo-row" },
  ).document;
  return b.result("Layout · Geometric figure");
}
function neuralNetwork() {
  const b = new ExampleBuilder(
    "Neural network · aligned layers and attached connections",
  );
  const inputs = [b.node("net-i1", "i1", true), b.node("net-i2", "i2", true)];
  const hidden = [
    b.node("net-h1", "h1", true),
    b.node("net-h2", "h2", true),
    b.node("net-h3", "h3", true),
  ];
  const output = [b.node("net-o", "o", true)];
  for (const [items, x, y, id] of [
    [inputs, 160, 250, "net-input"],
    [hidden, 565, 150, "net-hidden"],
    [output, 970, 345, "net-output"],
  ] as const)
    b.document = layoutVertical(b.document, [...items], {
      x,
      y,
      gap: 125,
      commandPrefix: id,
    }).document;
  b.document.layout = { ...b.document.layout!, groups: [] };
  for (const [id, ids] of [
    ["net-input-layer", ["net-i1", "net-i2"]],
    ["net-hidden-layer", ["net-h1", "net-h2", "net-h3"]],
    ["net-output-layer", ["net-o"]],
  ] as const)
    b.document = addGroup(
      b.document,
      id,
      ids.flatMap((id) => [id, `${id}-text`]),
    );
  b.document = alignItems(
    b.document,
    ["net-input-layer", "net-hidden-layer", "net-output-layer"],
    "center-y",
    { coordinate: 400, commandPrefix: "net-align" },
  ).document;
  for (const input of ["net-i1", "net-i2"])
    for (const target of ["net-h1", "net-h2", "net-h3"])
      b.connect(input, target, `${input}-${target}`);
  for (const [i, id] of ["net-h1", "net-h2", "net-h3"].entries())
    b.connect(id, "net-o", `${id}-out`, i === 2 ? "weights" : undefined);
  return b.result("Layout · Neural network");
}

export function createLayoutExamples() {
  return {
    layoutFlowchart: flowchart(),
    layoutTree: binaryTree(),
    layoutArray: array(),
    layoutGeometry: geometricFigure(),
    layoutNetwork: neuralNetwork(),
  };
}
export function exampleDocument(example: DiagramExample): BoardDocument {
  const result = executeCommands(emptyBoard(), example.commands);
  if (!result.ok) throw new Error(result.error);
  return boardDocumentSchema.parse({
    ...result.document,
    layout: example.layout ?? emptyLayout(),
  });
}
