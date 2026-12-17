/**
 * The example programs the Python prototype ACCEPTS, written in TypeScript.
 * They must compile with no errors, and at run time must never crash:
 * every outcome is a value, a returned absence, or a deliberate AbsenceError.
 */
import { Absent, isAbsent, isPresent, match, withPolicy, fromNullable } from "../src/index.js";
import {
  type App,
  type Env,
  fetchProfile,
  findUser,
  getEmployee,
  inputText,
  legacyLookup,
  makeList,
  newLife,
  parseNumber,
  startup,
} from "./world.js";

const show = (v: string | number | Absent): string | number => (isAbsent(v) ? v.explain() : v);

/** P02: lookup handled with an exhaustive match (Not found). */
export const P02 = (env: Env): string =>
  match(findUser(env, env.uid), { present: (u) => u.name, NotFound: () => "guest" });

/** P03: linked list walked to its end (End of structure). */
export const P03 = (env: Env): number => {
  let node = makeList(env);
  let sum = 0;
  while (isPresent(node)) {
    sum += node.val;
    node = node.next;
  }
  return sum;
};

/** P05: optional manager, boundary policy supplies a default (Not applicable). */
export const P05 = withPolicy(
  "P05",
  { NotApplicable: { action: "default", value: "(no manager)" } },
  (use, env: Env): string => use(getEmployee(env).manager, (m) => m.name),
);

/** P07: configuration read after startup, phase-checked (Not yet set). */
export const P07 = (env: Env): string => {
  const life = newLife();
  const app: App = { db: life.pending("database connection") };
  life.expect(app, "db", "Startup", "App");
  life.enter("Startup");
  startup(env, app);
  life.enter("Running"); // fails early, with a clear message, if startup did not set db
  return life.get(app, "db").url;
};

/** P08: remote profile, absence propagated with its origin (Unavailable / failure). */
const showCity = withPolicy(
  "showCity",
  {
    Unavailable: { action: "propagate" },
    NotFound: { action: "propagate" },
    NotApplicable: { action: "default", value: "(no city)" },
  },
  (use, env: Env) => use(use(fetchProfile(env, env.uid)).address, (a) => a.city),
);
export const P08 = (env: Env): string | number => show(showCity(env));

/** P09: hidden email, policy stops with a clear 403 (Withheld). */
export const P09 = withPolicy(
  "P09",
  {
    Withheld: { action: "fail", message: "403: email is private" },
    NotFound: { action: "fail", message: "404: user not found" },
  },
  (use, env: Env): number => use(use(findUser(env, env.uid)).email).length,
);

/** P12: legacy result handled through the boundary adapter (Legacy interop). */
export const P12 = (env: Env): string =>
  match(legacyLookup(env, env.uid), { present: (u) => u.name, Unknown: () => "guest" });

/** P13: parse failure handled (Failure signal). */
export const P13 = (env: Env): number =>
  match(parseNumber(inputText(env)), { present: (n) => n, Failed: () => 0 });

/** P18a: profile page with a check at every use (Annotation burden). */
export const P18a = (env: Env): number =>
  match(findUser(env, env.uid), {
    present: (u) => {
      const city = match(u.address, { present: (a) => a.city, NotApplicable: () => "(no city)" });
      const email = match(u.email, { present: (e) => e, Withheld: () => "(hidden)" });
      return city.length + email.length;
    },
    NotFound: () => -1,
  });

/** P18b: the same profile page with one boundary policy (Annotation burden). */
const profileLength = withPolicy(
  "P18b",
  {
    NotFound: { action: "propagate" },
    NotApplicable: { action: "default", value: "(no city)" },
    Withheld: { action: "default", value: "(hidden)" },
  },
  (use, env: Env) => {
    const u = use(findUser(env, env.uid));
    return use(u.address, (a) => a.city).length + use(u.email).length;
  },
);
export const P18b = (env: Env): string | number => show(profileLength(env));

/** Extra: the adapter used directly on a nullable value from an untyped source. */
export const X01 = (env: Env): string => {
  const raw = (env.uid === 3 ? null : "value") as string | null;
  return match(fromNullable(raw, "untypedConfig.get"), { present: (v) => v, Unknown: (a) => a.message });
};

/** Extra (0.5): a value typed any, adapted with a type argument, keeps its possible absence. */
export const X03 = (env: Env): string => {
  const raw: any = env.uid === 3 ? undefined : "value"; // eslint-disable-line @typescript-eslint/no-explicit-any
  return match(fromNullable<string>(raw, "untypedMetadata"), { present: (v) => v, Unknown: (a) => a.message });
};

export const ACCEPTED: Record<string, (env: Env) => unknown> = {
  P02, P03, P05, P07, P08, P09, P12, P13, P18a, P18b, X01, X03,
};
