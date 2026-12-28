import type { Rule } from "eslint";
import { NULLISH_SCHEMA, TYPE_AWARE_DOCS_URL, nullishOption, typeTools } from "./types.js";
import type { AnyNode } from "./util.js";

/**
 * A type assertion (`x as T`, `<T>x`) whose target cannot be absent hides a
 * possible absence, just as `as` hides `null`. Found in real code: a lookup
 * result cast `as TextElement`, then destructured, crashed (Excalidraw).
 * Casts that keep the absence in the type, such as widening the reasons,
 * are allowed.
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow type assertions that remove a possible Absent from a value's type",
      url: TYPE_AWARE_DOCS_URL,
    },
    schema: NULLISH_SCHEMA as unknown as Rule.RuleMetaData["schema"],
    messages: {
      cast:
        "This cast hides that the value may be absent ({{from}}). Handle the absence first with " +
        "match, isPresent or a policy's use(), then the cast is not needed.",
    },
  },

  create(context) {
    const tools = typeTools(context, "no-absent-cast", nullishOption(context));
    const check = (node: AnyNode) => {
      if (!tools.mayBeAbsent(node.expression)) return;
      if (tools.mayBeAbsent(node)) return; // the target keeps the absence
      context.report({
        node,
        messageId: "cast",
        data: { from: tools.checker.typeToString(tools.typeOf(node.expression)) },
      });
    };
    return {
      TSAsExpression: check,
      TSTypeAssertion: check,
    } as Rule.RuleListener;
  },
};

export default rule;
