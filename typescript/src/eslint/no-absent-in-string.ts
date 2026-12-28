import type { Rule } from "eslint";
import { NULLISH_SCHEMA, TYPE_AWARE_DOCS_URL, nullishOption, typeTools } from "./types.js";
import type { AnyNode } from "./util.js";

/**
 * TypeScript allows any object in `"..." + x` and in template literals, so a
 * possibly absent value turns into text instead of an error. Found in real
 * code: an id built as `domId + "-background"` became "undefined-background"
 * (Mermaid).
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow possibly absent values in string concatenation and template literals",
      url: TYPE_AWARE_DOCS_URL,
    },
    schema: NULLISH_SCHEMA as unknown as Rule.RuleMetaData["schema"],
    messages: {
      inString:
        "This value may be absent, and would become text here. Handle the absence first with match, " +
        "isPresent or a policy's use().",
    },
  },

  create(context) {
    const tools = typeTools(context, "no-absent-in-string", nullishOption(context));
    const isStringish = (node: AnyNode): boolean => {
      if (node.type === "Literal" && typeof node.value === "string") return true;
      if (node.type === "TemplateLiteral") return true;
      const t = tools.typeOf(node);
      const parts = t.isUnion?.() ? t.types : [t];
      return parts.some((p: AnyNode) => p.isStringLiteral?.() || tools.checker.typeToString(p) === "string");
    };
    return {
      BinaryExpression(node: AnyNode) {
        if (node.operator !== "+") return;
        for (const [side, other] of [
          [node.left, node.right],
          [node.right, node.left],
        ] as const) {
          if (tools.mayBeAbsent(side) && isStringish(other)) {
            context.report({ node: side, messageId: "inString" });
          }
        }
      },
      AssignmentExpression(node: AnyNode) {
        if (node.operator === "+=" && tools.mayBeAbsent(node.right) && isStringish(node.left)) {
          context.report({ node: node.right, messageId: "inString" });
        }
      },
      TemplateLiteral(node: AnyNode) {
        if (node.parent?.type === "TaggedTemplateExpression") return; // tags decide for themselves
        for (const expr of node.expressions) {
          if (tools.mayBeAbsent(expr)) context.report({ node: expr, messageId: "inString" });
        }
      },
    };
  },
};

export default rule;
