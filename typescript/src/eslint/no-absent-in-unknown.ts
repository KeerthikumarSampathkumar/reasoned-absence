import type { Rule } from "eslint";
import { NULLISH_SCHEMA, TYPE_AWARE_DOCS_URL, nullishOption, typeTools } from "./types.js";
import type { AnyNode } from "./util.js";

// TypeScript's TypeFlags.Any and TypeFlags.Unknown. Read from the type's flags so that this
// package does not import TypeScript at run time.
const ANY_OR_UNKNOWN = 1 | 2;

/**
 * A possibly absent value stored where the type is `unknown` or `any` disappears from the
 * types: nothing later is told it may be absent. Found in real code: an event's `data: unknown`
 * field received the result of `JSON.stringify`, which can be undefined, and the stream wrote
 * the text "undefined" (tRPC).
 *
 * Checks assignments, typed variable declarations and object literal properties. Function
 * arguments are not checked, because many functions take `unknown` on purpose (logging, for
 * example).
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow storing possibly absent values where the type is unknown or any",
      url: TYPE_AWARE_DOCS_URL,
    },
    schema: NULLISH_SCHEMA as unknown as Rule.RuleMetaData["schema"],
    messages: {
      intoUnknown:
        "This value may be absent, and storing it where the type is {{type}} hides that. Handle the " +
        "absence first (match, isPresent or a policy's use()), or encode it on purpose with encode().",
    },
  },

  create(context) {
    const tools = typeTools(context, "no-absent-in-unknown", nullishOption(context));
    const looseName = (type: AnyNode): string | null => {
      if (!type || !(type.flags & ANY_OR_UNKNOWN)) return null;
      return type.flags & 1 ? "any" : "unknown";
    };
    const check = (value: AnyNode, target: AnyNode | null) => {
      if (!value || !target) return;
      const name = looseName(target);
      if (name && tools.mayBeAbsent(value)) {
        context.report({ node: value, messageId: "intoUnknown", data: { type: name } });
      }
    };

    return {
      AssignmentExpression(node: AnyNode) {
        if (node.operator !== "=" || node.left.type === "ObjectPattern" || node.left.type === "ArrayPattern") return;
        check(node.right, tools.typeOf(node.left));
      },
      VariableDeclarator(node: AnyNode) {
        if (!node.init || !node.id.typeAnnotation) return;
        check(node.init, tools.typeOf(node.id));
      },
      Property(node: AnyNode) {
        if (node.parent?.type !== "ObjectExpression" || node.kind !== "init") return;
        const tsValue = tools.toTs(node.value);
        if (!tsValue) return;
        check(node.value, tools.checker.getContextualType(tsValue));
      },
    };
  },
};

export default rule;
