// Shared helpers for the type-aware rules. They use the TypeScript program that
// typescript-eslint provides (parserOptions.projectService), so this package
// does not import TypeScript or typescript-eslint at run time.
import type { Rule } from "eslint";
import type { AnyNode } from "./util.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TsType = any;

export interface TypeTools {
  /** True if the value at this node may be an Absent. */
  mayBeAbsent(node: AnyNode): boolean;
  /** True if this type may be an Absent. */
  typeMayBeAbsent(type: TsType): boolean;
  /** The type TypeScript gives this node. */
  typeOf(node: AnyNode): TsType;
  /** The checker, for rules that need more. */
  checker: AnyNode;
  toTs(node: AnyNode): AnyNode;
}

const ABSENT_FILE = /(reasoned-absence[\\/]|[\\/]absent\.(d\.)?ts$)/;

// TypeScript's TypeFlags.Undefined and TypeFlags.Null, read from the type's flags so that this
// package does not import TypeScript at run time.
const NULLISH = 32768 | 65536;

/** The opt-in "nullish" mode of a rule's options (version 0.6.0; see the README). */
export const NULLISH_SCHEMA = [
  {
    type: "object",
    properties: { nullish: { type: "boolean" } },
    additionalProperties: false,
  },
] as const;

/** True if the rule was configured with `{ nullish: true }`. */
export const nullishOption = (context: Rule.RuleContext): boolean =>
  (context.options[0] as { nullish?: boolean } | undefined)?.nullish === true;

/**
 * Type information for a rule; throws a clear error if it is not configured. With `nullish`,
 * "may be absent" also covers types that are, or include, null or undefined (not any, unknown
 * or void).
 */
export function typeTools(context: Rule.RuleContext, ruleName: string, nullish = false): TypeTools {
  const services = (context.sourceCode as unknown as { parserServices?: AnyNode }).parserServices;
  if (!services?.program || !services.esTreeNodeToTSNodeMap) {
    throw new Error(
      `reasoned-absence/${ruleName} needs type information. Use @typescript-eslint/parser with ` +
        `parserOptions: { projectService: true } (see the reasoned-absence README, "Lint rules").`,
    );
  }
  const checker = services.program.getTypeChecker();
  const map = services.esTreeNodeToTSNodeMap;

  const isAbsentType = (t: TsType): boolean => {
    const symbol = t.getSymbol?.() ?? t.aliasSymbol;
    if (!symbol || symbol.getName() !== "Absent") return false;
    const decls: AnyNode[] = symbol.getDeclarations?.() ?? [];
    return decls.some((d) => ABSENT_FILE.test(d.getSourceFile().fileName));
  };

  const typeMayBeAbsent = (type: TsType): boolean => {
    if (!type) return false;
    if (type.isUnion?.()) return type.types.some(typeMayBeAbsent);
    if (type.isIntersection?.()) return type.types.some(typeMayBeAbsent);
    if (nullish && type.flags & NULLISH) return true;
    return isAbsentType(type);
  };

  const toTs = (node: AnyNode) => map.get(node);
  const typeOf = (node: AnyNode): TsType => checker.getTypeAtLocation(toTs(node));

  return {
    checker,
    toTs,
    typeOf,
    typeMayBeAbsent,
    mayBeAbsent: (node) => typeMayBeAbsent(typeOf(node)),
  };
}

export const TYPE_AWARE_DOCS_URL =
  "https://github.com/KeerthikumarSampathkumar/reasoned-absence/tree/main/typescript#lint-rules";
