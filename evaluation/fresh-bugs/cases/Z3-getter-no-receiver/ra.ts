// zod 212b9417^ packages/zod/src/v4/classic/schemas.ts (ZodType prototype methods)
// Converted by the fixed rules. No rule applies: nothing in the code says `this` may be missing
// (the outside caller is a test framework, not a value entering through an import or global).
// The code is unchanged.
interface SafeParseResult { success: boolean }
interface ZodType {
  safeParseAsync(data: unknown): Promise<SafeParseResult>;
  spa: ZodType['safeParseAsync'];
}
declare const util: { own<T extends object, K extends string, V>(obj: T, key: K, value: V): V };
declare function safeParseAsync(schema: ZodType, data: unknown): Promise<SafeParseResult>;

export const ZodTypeProto: ZodType & ThisType<ZodType> = {
  async safeParseAsync(data) {
    return safeParseAsync(this, data);
  },
  // `spa` is an alias: same function object as `safeParseAsync`, as before.
  get spa(): ZodType['safeParseAsync'] {
    return this.safeParseAsync; // BUG
  },
  set spa(value: ZodType['safeParseAsync']) {
    util.own(this, 'spa', value);
  },
}; // simplified
