"""The same bounded arithmetic grammar as the browser. Never compile/eval expressions."""

import math
import re

FUNCTIONS = {
    "sin": math.sin,
    "cos": math.cos,
    "tan": math.tan,
    "abs": abs,
    "sqrt": math.sqrt,
    "log": math.log,
    "exp": math.exp,
}


def parse_expression(source: str):
    if not 1 <= len(source) <= 200:
        raise ValueError("Expression must contain 1-200 characters")
    tokens = []
    rest = source
    while rest.strip():
        match = re.match(r"\s*(\d+(?:\.\d*)?|\.\d+|[a-z]+|[()+\-*/^])", rest, flags=re.ASCII)
        if not match:
            raise ValueError("Unsupported expression character")
        tokens.append(match[1])
        rest = rest[match.end() :]
        if len(tokens) > 100:
            raise ValueError("Expression is too complex")
    index = 0

    def take():
        nonlocal index
        token = tokens[index] if index < len(tokens) else None
        index += 1
        return token

    def parse(binding=0, depth=0):
        nonlocal index
        if depth > 20:
            raise ValueError("Expression nesting exceeds 20")
        token = take()
        if token in ("+", "-"):
            left = ("unary", -1 if token == "-" else 1, parse(25, depth + 1))
        elif token == "(":
            left = parse(0, depth + 1)
            if take() != ")":
                raise ValueError("Missing parenthesis")
        elif token == "x":
            left = ("variable",)
        elif token in ("pi", "e"):
            left = ("number", math.pi if token == "pi" else math.e)
        elif token in FUNCTIONS:
            if take() != "(":
                raise ValueError("Functions require parentheses")
            left = ("call", token, parse(0, depth + 1))
            if take() != ")":
                raise ValueError("Missing parenthesis")
        elif token and re.fullmatch(r"\d+(?:\.\d*)?|\.\d+", token, flags=re.ASCII):
            value = float(token)
            if not math.isfinite(value) or value > 1e6:
                raise ValueError("Number is too large")
            left = ("number", value)
        else:
            raise ValueError("Expected number, x, constant or allowed function")
        while index < len(tokens):
            op = tokens[index]
            power = 10 if op in ("+", "-") else 20 if op in ("*", "/") else 30 if op == "^" else -1
            if power < binding:
                break
            index += 1
            left = ("binary", op, left, parse(power if op == "^" else power + 1, depth + 1))
        return left

    tree = parse()
    if index != len(tokens):
        raise ValueError("Unexpected token")
    return tree


def evaluate_expression(node, x):
    result = _evaluate_node(node, x)
    return result if math.isfinite(result) else math.nan


def _evaluate_node(node, x):
    try:
        match node[0]:
            case "number":
                return node[1]
            case "variable":
                return x
            case "unary":
                return node[1] * evaluate_expression(node[2], x)
            case "call":
                return FUNCTIONS[node[1]](evaluate_expression(node[2], x))
            case "binary":
                a, b = evaluate_expression(node[2], x), evaluate_expression(node[3], x)
                if not math.isfinite(a) or not math.isfinite(b):
                    return math.nan
                match node[1]:
                    case "+":
                        return a + b
                    case "-":
                        return a - b
                    case "*":
                        return a * b
                    case "/":
                        return a / b
                    case "^":
                        return math.pow(a, b) if abs(b) <= 16 else math.nan
    except (ValueError, OverflowError, ZeroDivisionError):
        return math.nan
    return math.nan


def sample_function(spec: dict):
    tree = parse_expression(spec["expression"])
    runs, run = [], []
    for i in range(241):
        x = spec["xMin"] + i / 240 * (spec["xMax"] - spec["xMin"])
        y = evaluate_expression(tree, x)
        point = {
            "x": spec["x"] + i / 240 * spec["width"],
            "y": spec["y"] + (spec["yMax"] - y) / (spec["yMax"] - spec["yMin"]) * spec["height"],
        }
        if (
            not math.isfinite(y)
            or y < spec["yMin"]
            or y > spec["yMax"]
            or (run and abs(point["y"] - run[-1]["y"]) > spec["height"] * 0.75)
        ):
            if len(run) > 1:
                runs.append(run)
            run = []
            continue
        run.append(point)
    if len(run) > 1:
        runs.append(run)
    return runs
