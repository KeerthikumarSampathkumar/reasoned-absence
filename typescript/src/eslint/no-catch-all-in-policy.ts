import type { Rule } from "eslint";
import { type AnyNode, importedNames, isFunction } from "./util.js";

/**
 * Inside a `withPolicy` body, `use(x)` hands absences to the boundary
 * policy, and a `propagate` rule works by throwing a signal up to the
 * boundary. A `catch` block that never rethrows can silently swallow that
 * signal, so the absence is lost. This rule requires every such catch
 * block to contain a `throw` for errors it does not handle.
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Require catch blocks inside withPolicy bodies to rethrow errors they do not handle",
      url: "https://github.com/KeerthikumarSampathkumar/reasoned-absence/tree/main/typescript#lint-rules",
    },
    schema: [],
    messages: {
      swallows:
        "This catch block is inside the withPolicy body '{{name}}' and never rethrows, so it can swallow " +
        "the policy's propagate signal. Rethrow errors you do not handle (for example: if (!(e instanceof MyError)) throw e;).",
    },
  },

  create(context) {
    let policyNames = new Set<string>();
    const sourceCode = context.sourceCode;

    /** The withPolicy call whose body (third argument) contains this node, if any. */
    const enclosingPolicy = (node: AnyNode): AnyNode | null => {
      for (const ancestor of sourceCode.getAncestors(node) as AnyNode[]) {
        if (!isFunction(ancestor)) continue;
        const call = ancestor.parent;
        if (
          call?.type === "CallExpression" &&
          call.callee.type === "Identifier" &&
          policyNames.has(call.callee.name) &&
          call.arguments[2] === ancestor
        ) {
          return call;
        }
      }
      return null;
    };

    /** True if the block contains a throw statement outside nested functions. */
    const rethrows = (block: AnyNode): boolean => {
      const visit = (n: AnyNode): boolean => {
        if (!n || typeof n.type !== "string") return false;
        if (n.type === "ThrowStatement") return true;
        if (isFunction(n)) return false;
        for (const key of Object.keys(n)) {
          if (key === "parent") continue;
          const value = n[key];
          if (Array.isArray(value)) {
            if (value.some(visit)) return true;
          } else if (value && typeof value === "object" && typeof value.type === "string") {
            if (visit(value)) return true;
          }
        }
        return false;
      };
      return visit(block);
    };

    return {
      Program(node: AnyNode) {
        policyNames = importedNames(node, "withPolicy");
      },

      CatchClause(node: AnyNode) {
        const call = enclosingPolicy(node);
        if (!call || rethrows(node.body)) return;
        const first = call.arguments[0];
        const name = first?.type === "Literal" ? String(first.value) : "withPolicy";
        context.report({ node, messageId: "swallows", data: { name } });
      },
    };
  },
};

export default rule;
