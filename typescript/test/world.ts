/**
 * The "outside world" for the example programs: the same data and
 * scenarios as the Python prototype (examples/corpus.py).
 */
import { Absent, absent, isAbsent, lifecycle, wrapUnchecked } from "../src/index.js";

export interface Address { city: string }
export interface User {
  name: string;
  address: Address | Absent<"NotApplicable">;
  email: string | Absent<"Withheld">;
}
export interface ListNode { val: number; next: ListNode | Absent<"End"> }
export interface Employee { name: string; manager: Employee | Absent<"NotApplicable"> }
export interface Conn { url: string }
export interface App { db: Conn | Absent<"Pending"> }
export interface Resource { handle: string | Absent<"Released"> }

export interface Env {
  users: Record<number, [name: string, city: string | null, email: string]>;
  uid: number;
  network: boolean;
  listLen: number;
  hasManager: boolean;
  startupSetsDb: boolean;
}

function buildUser(env: Env, id: number): User | Absent<"NotFound"> {
  const rec = env.users[id];
  if (!rec) return absent("NotFound", `no user with id ${id}`);
  const [name, city, email] = rec;
  return {
    name,
    address: city ? { city } : absent("NotApplicable", "no address on file"),
    email: email === "WITHHELD" ? absent("Withheld", "user hid their email") : email,
  };
}

export const findUser = (env: Env, id: number): User | Absent<"NotFound"> => buildUser(env, id);

export const fetchProfile = (env: Env, id: number): User | Absent<"Unavailable" | "NotFound"> =>
  env.network ? buildUser(env, id) : absent("Unavailable", "profile service timed out after 3000 ms");

/**
 * A legacy library whose type definition claims it always returns a User,
 * but which really returns null for missing users (as untyped JavaScript does).
 */
export const legacyLookupRaw = (env: Env, id: number): User => {
  const u = buildUser(env, id);
  return (isAbsent(u) ? null : u) as unknown as User;
};
/** The same library imported through the boundary adapter. */
export const legacyLookup = wrapUnchecked(legacyLookupRaw, "legacyLookup");

export const parseNumber = (s: string): number | Absent<"Failed"> =>
  /^-?\d+$/.test(s) ? Number(s) : absent("Failed", `'${s}' is not a number`);

export const makeList = (env: Env): ListNode | Absent<"End"> => {
  let node: ListNode | Absent<"End"> = absent("End");
  for (let v = env.listLen; v >= 1; v--) node = { val: v, next: node };
  return node;
};

export const getEmployee = (env: Env): Employee => {
  const boss: Employee = { name: "Meera", manager: absent("NotApplicable", "top of hierarchy") };
  return { name: "Arun", manager: env.hasManager ? boss : absent("NotApplicable", "no manager") };
};

export const newLife = () => lifecycle(["Construct", "Startup", "Running"] as const);

export const startup = (env: Env, app: App): void => {
  if (env.startupSetsDb) app.db = { url: "pg://db.internal:5432" };
};

export const release = (r: Resource): void => {
  r.handle = absent("Released", "handle closed");
};

export const inputText = (env: Env): string => (env.uid === 1 ? "42" : "4x2");

export function scenarios(): Env[] {
  const users: Env["users"] = { 1: ["Asha", "Pune", "asha@example.com"], 2: ["Ravi", null, "WITHHELD"] };
  const out: Env[] = [];
  for (const uid of [1, 2, 3])
    for (const network of [true, false])
      for (const listLen of [0, 1, 3])
        for (const hasManager of [true, false])
          for (const startupSetsDb of [true, false])
            out.push({ users, uid, network, listLen, hasManager, startupSetsDb });
  return out;
}
