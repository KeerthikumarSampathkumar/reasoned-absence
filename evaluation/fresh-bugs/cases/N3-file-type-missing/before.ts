// nestjs 9ac0f1d40^ packages/common/pipes/file/file-type.validator.ts (matchesFileType)
export type FileTypeValidatorOptions = {
  fileType: string | RegExp;
  errorMessage?: string;
  skipMagicNumbersValidation?: boolean;
  fallbackToMimetype?: boolean;
}; // simplified

export class FileTypeValidator {
  constructor(protected readonly validationOptions: FileTypeValidatorOptions) {}

  matchesFileType(mimetype: string): boolean {
    const { fileType } = this.validationOptions;
    // A string is coerced into a RegExp by `String#match`, so MIME types holding
    // regex metacharacters (the `+` in `image/svg+xml`) never match themselves.
    if (typeof fileType === 'string' && mimetype === fileType) {
      return true;
    }
    if (typeof fileType === 'string') {
      return !!mimetype.match(
        /[a-z\d]$/i.test(fileType) ? `(?:${fileType})(?![\\w-])` : fileType,
      );
    }
    return !!mimetype.match(new RegExp(fileType)); // BUG
  }
}
