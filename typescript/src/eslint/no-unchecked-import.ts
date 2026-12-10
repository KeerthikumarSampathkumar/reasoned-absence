import type { Rule } from "eslint";
import { type AnyNode, findVariable, importedNames, rootIdentifier } from "./util.js";

/**
 * Calls into modules listed as unchecked (untyped libraries, legacy code,
 * libraries whose type definitions wrongly promise a value) must go through
 * the boundary adapter: `fromNullable(lib.call(), "lib.call")`, or import the
 * function through `wrapUnchecked(lib.call, "lib.call")`.
 *
 * Platform globals whose values can be missing in some environments (for
 * example `navigator` outside browsers) can be listed too: every read of
 * `navigator.x` must then be wrapped in `fromNullable`.
 *
 * Options: { modules: ["legacy-lib", "@old/*"], globals: ["navigator"] }
 *          ("/*" matches a module prefix)
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Require calls into unchecked modules, and reads of unchecked globals, to go through the adapter",
      url: "https://github.com/KeerthikumarSampathkumar/reasoned-absence/tree/main/typescript#lint-rules",
    },
    schema: [
      {
        type: "object",
        properties: {
          modules: { type: "array", items: { type: "string" }, uniqueItems: true },
          globals: { type: "array", items: { type: "string" }, uniqueItems: true },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      unchecked:
        "'{{name}}' comes from the unchecked module '{{module}}' and may return null or undefined. " +
        "Wrap the call: fromNullable({{name}}(...), \"{{name}}\"), or import it through wrapUnchecked.",
      uncheckedGlobal:
        "'{{name}}' reads the unchecked global '{{global}}', which may be missing in some environments. " +
        "Wrap it: fromNullable({{name}}, \"{{name}}\").",
    },
  },

  create(context) {
    const options = (context.options[0] ?? {}) as { modules?: string[]; globals?: string[] };
    const patterns = options.modules ?? [];
    const globals = new Set(options.globals ?? []);
    if (patterns.length === 0 && globals.size === 0) return {};

    const listed = (source: string): boolean =>
      patterns.some((p) => (p.endsWith("/*") ? source.startsWith(p.slice(0, -1)) : source === p));

    const sourceCode = context.sourceCode;
    const tracked = new Map<string, string>(); // local name -> module
    const requireDeclarators = new Set<AnyNode>();
    let adapters = new Set<string>();

    const isTrackedBinding = (node: AnyNode): string | null => {
      const module = tracked.get(node.name);
      if (!module) return null;
      const variable = findVariable(sourceCode.getScope(node), node.name);
      if (!variable) return null;
      const ok = variable.defs.some(
        (d: AnyNode) => d.type === "ImportBinding" || (d.type === "Variable" && requireDeclarators.has(d.node)),
      );
      return ok ? module : null;
    };

    /** True if the name refers to the global, not a local variable of the same name. */
    const isGlobalRef = (id: AnyNode): boolean => {
      if (id.type !== "Identifier" || !globals.has(id.name)) return false;
      const variable = findVariable(sourceCode.getScope(id), id.name);
      return !variable || variable.defs.length === 0;
    };

    /** True if the expression is the first argument of fromNullable(...). */
    const isAdapted = (call: AnyNode): boolean => {
      let child = call;
      let parent = call.parent;
      while (parent && (parent.type === "AwaitExpression" || parent.type === "ChainExpression")) {
        child = parent;
        parent = parent.parent;
      }
      return (
        !!parent &&
        parent.type === "CallExpression" &&
        parent.callee.type === "Identifier" &&
        adapters.has(parent.callee.name) &&
        parent.arguments[0] === child
      );
    };

    return {
      Program(node: AnyNode) {
        adapters = importedNames(node, "fromNullable");
      },

      ImportDeclaration(node: AnyNode) {
        const source = String(node.source.value);
        if (!listed(source) || node.importKind === "type") return;
        for (const spec of node.specifiers) {
          if (spec.importKind === "type") continue;
          tracked.set(spec.local.name, source);
        }
      },

      VariableDeclarator(node: AnyNode) {
        const init = node.init;
        if (init && node.id.type === "ObjectPattern" && isGlobalRef(init)) {
          context.report({
            node: node.id,
            messageId: "uncheckedGlobal",
            data: { name: sourceCode.getText(node.id), global: init.name },
          });
          return;
        }
        if (
          !init ||
          init.type !== "CallExpression" ||
          init.callee.type !== "Identifier" ||
          init.callee.name !== "require" ||
          init.arguments[0]?.type !== "Literal" ||
          typeof init.arguments[0].value !== "string" ||
          !listed(init.arguments[0].value)
        ) {
          return;
        }
        const source = init.arguments[0].value as string;
        requireDeclarators.add(node);
        if (node.id.type === "Identifier") tracked.set(node.id.name, source);
        if (node.id.type === "ObjectPattern") {
          for (const p of node.id.properties) {
            if (p.type === "Property" && p.value.type === "Identifier") tracked.set(p.value.name, source);
          }
        }
      },

      MemberExpression(node: AnyNode) {
        if (!isGlobalRef(node.object)) return;
        if (node.parent?.type === "UnaryExpression" && node.parent.operator === "typeof") return;
        if (isAdapted(node)) return;
        context.report({
          node,
          messageId: "uncheckedGlobal",
          data: { name: sourceCode.getText(node), global: node.object.name },
        });
      },

      CallExpression(node: AnyNode) {
        const root = rootIdentifier(node.callee);
        if (!root) return;
        const module = isTrackedBinding(root);
        if (!module || isAdapted(node)) return;
        context.report({
          node,
          messageId: "unchecked",
          data: { name: sourceCode.getText(node.callee), module },
        });
      },
    };
  },
};

export default rule;
