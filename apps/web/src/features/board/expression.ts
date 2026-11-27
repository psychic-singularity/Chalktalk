/** Bounded arithmetic grammar. No properties, assignments, code generation or implicit multiplication. */
type Node =
  | { kind: "number"; value: number }
  | { kind: "variable" }
  | { kind: "unary"; sign: number; child: Node }
  | { kind: "binary"; op: string; left: Node; right: Node }
  | { kind: "call"; name: string; child: Node };

const functions: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  abs: Math.abs,
  sqrt: Math.sqrt,
  log: Math.log,
  exp: Math.exp,
};

export function parseExpression(source: string): Node {
  if (!source.length || source.length > 200)
    throw new Error("Expression must contain 1–200 characters.");
  const tokens: string[] = [];
  let rest = source;
  while (rest.trim()) {
    const match = /^\s*(\d+(?:\.\d*)?|\.\d+|[a-z]+|[()+\-*/^])/.exec(rest);
    if (!match) throw new Error("Unsupported expression character.");
    tokens.push(match[1]);
    rest = rest.slice(match[0].length);
    if (tokens.length > 100) throw new Error("Expression is too complex.");
  }
  let index = 0;
  function parse(minBinding = 0, depth = 0): Node {
    if (depth > 20) throw new Error("Expression nesting exceeds 20.");
    const token = tokens[index++];
    let left: Node;
    if (token === "+" || token === "-") {
      left = {
        kind: "unary",
        sign: token === "-" ? -1 : 1,
        child: parse(25, depth + 1),
      };
    } else if (token === "(") {
      left = parse(0, depth + 1);
      if (tokens[index++] !== ")")
        throw new Error("Missing closing parenthesis.");
    } else if (token === "x") {
      left = { kind: "variable" };
    } else if (token === "pi" || token === "e") {
      left = { kind: "number", value: token === "pi" ? Math.PI : Math.E };
    } else if (token && Object.hasOwn(functions, token)) {
      if (tokens[index++] !== "(")
        throw new Error("Functions require parentheses.");
      left = { kind: "call", name: token, child: parse(0, depth + 1) };
      if (tokens[index++] !== ")")
        throw new Error("Missing closing parenthesis.");
    } else if (token && /^(\d+(\.\d*)?|\.\d+)$/.test(token)) {
      const value = Number(token);
      if (!Number.isFinite(value) || value > 1e6)
        throw new Error("Number is too large.");
      left = { kind: "number", value };
    } else {
      throw new Error("Expected a number, x, pi, e or an allowed function.");
    }
    while (index < tokens.length) {
      const op = tokens[index];
      const binding =
        op === "+" || op === "-"
          ? 10
          : op === "*" || op === "/"
            ? 20
            : op === "^"
              ? 30
              : -1;
      if (binding < minBinding) break;
      index++;
      left = {
        kind: "binary",
        op,
        left,
        right: parse(op === "^" ? binding : binding + 1, depth + 1),
      };
    }
    return left;
  }
  const tree = parse();
  if (index !== tokens.length)
    throw new Error("Unexpected token; multiplication must use *.");
  return tree;
}

export function evaluateExpression(node: Node, x: number): number {
  const result = evaluateNode(node, x);
  return Number.isFinite(result) ? result : NaN;
}

function evaluateNode(node: Node, x: number): number {
  switch (node.kind) {
    case "number":
      return node.value;
    case "variable":
      return x;
    case "unary":
      return node.sign * evaluateExpression(node.child, x);
    case "call":
      return functions[node.name](evaluateExpression(node.child, x));
    case "binary": {
      const a = evaluateExpression(node.left, x),
        b = evaluateExpression(node.right, x);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
      switch (node.op) {
        case "+":
          return a + b;
        case "-":
          return a - b;
        case "*":
          return a * b;
        case "/":
          return a / b;
        case "^":
          return Math.abs(b) <= 16 ? Math.pow(a, b) : NaN;
        default:
          return NaN;
      }
    }
  }
}

export type PlotSpec = {
  expression: string;
  x: number;
  y: number;
  width: number;
  height: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

export function sampleFunction(spec: PlotSpec): { x: number; y: number }[][] {
  const tree = parseExpression(spec.expression);
  const runs: { x: number; y: number }[][] = [];
  let run: { x: number; y: number }[] = [];
  for (let i = 0; i <= 240; i++) {
    const x = spec.xMin + (i / 240) * (spec.xMax - spec.xMin);
    const y = evaluateExpression(tree, x);
    const point = {
      x: spec.x + (i / 240) * spec.width,
      y: spec.y + ((spec.yMax - y) / (spec.yMax - spec.yMin)) * spec.height,
    };
    // Omit invalid/out-of-range samples and split large jumps across poles.
    if (
      !Number.isFinite(y) ||
      y < spec.yMin ||
      y > spec.yMax ||
      (run.length &&
        Math.abs(point.y - run[run.length - 1].y) > spec.height * 0.75)
    ) {
      if (run.length > 1) runs.push(run);
      run = [];
      continue;
    }
    run.push(point);
  }
  if (run.length > 1) runs.push(run);
  return runs;
}
