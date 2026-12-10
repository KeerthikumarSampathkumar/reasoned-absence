// Small helpers shared by the lint rules. Nodes are typed loosely because
// TypeScript-specific syntax (such as `x!` or `x as T`) is not part of the
// standard JavaScript syntax tree types that ESLint ships.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyNode = any;

export const LIBRARY = "reasoned-absence";

const FUNCTION_TYPES = new Set(["FunctionExpression", "ArrowFunctionExpression", "FunctionDeclaration"]);

export function isFunction(node: AnyNode): boolean {
  return !!node && FUNCTION_TYPES.has(node.type);
}

/** The identifier at the root of `a`, `a.b.c` or `a?.b`. */
export function rootIdentifier(node: AnyNode): AnyNode | null {
  let n = node;
  while (n) {
    if (n.type === "Identifier") return n;
    if (n.type === "MemberExpression") n = n.object;
    else if (n.type === "ChainExpression") n = n.expression;
    else return null;
  }
  return null;
}

/** Find the variable a name refers to, walking outward through scopes. */
export function findVariable(scope: AnyNode, name: string): AnyNode | null {
  for (let s = scope; s; s = s.upper) {
    const v = s.set.get(name);
    if (v) return v;
  }
  return null;
}

/** Local names under which a named export of reasoned-absence is imported. */
export function importedNames(program: AnyNode, exported: string): Set<string> {
  const names = new Set<string>([exported]);
  for (const stmt of program.body) {
    if (stmt.type !== "ImportDeclaration" || stmt.source.value !== LIBRARY) continue;
    for (const spec of stmt.specifiers) {
      if (spec.type === "ImportSpecifier" && (spec.imported.name ?? spec.imported.value) === exported) {
        names.add(spec.local.name);
      }
    }
  }
  return names;
}
