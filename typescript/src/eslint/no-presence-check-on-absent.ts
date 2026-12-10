import type { Rule } from "eslint";
import { TYPE_AWARE_DOCS_URL, typeTools } from "./types.js";
import type { AnyNode } from "./util.js";

/**
 * An Absent is an object, so the usual presence checks never detect it:
 * `if (!x)`, `if (x)`, `x?.y`, `x ?? y`, `x || y`, `x == null`,
 * `x === undefined`. Code converted from null to Absent can therefore change
 * behaviour silently. This rule flags those checks on values that may be
 * absent and points to isPresent / isAbsent / match.
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow null-style presence checks on values that may be Absent",
      url: TYPE_AWARE_DOCS_URL,
    },
    schema: [],
    messages: {
      truthiness:
        "This value may be absent, and an Absent is always truthy, so this check never detects it. " +
        "Use isPresent(x) or isAbsent(x).",
      optionalChain:
        "This value may be absent, and `?.` does not stop at an Absent. Use isPresent(x), match or a policy's use().",
      nullish:
        "This value may be absent, and `??` does not replace an Absent. Use match(x, { present, _ }) or a policy default.",
      compare:
        "This value may be absent, and comparing with {{literal}} never detects an Absent. Use isAbsent(x).",
    },
  },

  create(context) {
    const tools = typeTools(context, "no-presence-check-on-absent");

    const truthiness = (node: AnyNode) => {
      if (node && tools.mayBeAbsent(node)) context.report({ node, messageId: "truthiness" });
    };
    const isNullish = (n: AnyNode) =>
      (n.type === "Literal" && n.value === null && n.raw === "null") ||
      (n.type === "Identifier" && n.name === "undefined") ||
      (n.type === "UnaryExpression" && n.operator === "void");

    return {
      IfStatement: (node: AnyNode) => truthiness(node.test),
      WhileStatement: (node: AnyNode) => truthiness(node.test),
      DoWhileStatement: (node: AnyNode) => truthiness(node.test),
      ForStatement: (node: AnyNode) => truthiness(node.test),
      ConditionalExpression: (node: AnyNode) => truthiness(node.test),
      UnaryExpression(node: AnyNode) {
        if (node.operator === "!") truthiness(node.argument);
      },
      LogicalExpression(node: AnyNode) {
        if (node.operator === "??") {
          if (tools.mayBeAbsent(node.left)) context.report({ node: node.left, messageId: "nullish" });
        } else {
          truthiness(node.left);
        }
      },
      MemberExpression(node: AnyNode) {
        if (node.optional && tools.mayBeAbsent(node.object)) {
          context.report({ node: node.object, messageId: "optionalChain" });
        }
      },
      CallExpression(node: AnyNode) {
        if (node.optional && tools.mayBeAbsent(node.callee)) {
          context.report({ node: node.callee, messageId: "optionalChain" });
        }
      },
      BinaryExpression(node: AnyNode) {
        if (!["==", "===", "!=", "!=="].includes(node.operator)) return;
        for (const [side, other] of [
          [node.left, node.right],
          [node.right, node.left],
        ] as const) {
          if (isNullish(other) && tools.mayBeAbsent(side)) {
            context.report({ node: side, messageId: "compare", data: { literal: sourceText(other) } });
          }
        }
      },
    };

    function sourceText(n: AnyNode): string {
      return context.sourceCode.getText(n);
    }
  },
};

export default rule;
