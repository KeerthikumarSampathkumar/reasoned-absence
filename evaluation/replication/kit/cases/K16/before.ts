// Case K16. Code extracted from an open-source TypeScript project.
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
    return this.safeParseAsync;
  },
  set spa(value: ZodType['safeParseAsync']) {
    util.own(this, 'spa', value);
  },
}; // simplified
