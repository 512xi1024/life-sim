export type AppErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "STORAGE_ERROR"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_FILE_TYPE"
  | "ALREADY_UNLOCKED"
  | "NOT_OBTAINED"
  | "SLOT_MISMATCH"
  | "BACKUP_INVALID"
  | "BACKUP_VERSION_UNSUPPORTED"
  | "UNKNOWN";

/** 所有业务错误都使用 AppError，Service 不吞异常 */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly details?: unknown;

  constructor(code: AppErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.details = details;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toAppError(error: unknown): AppError {
  if (isAppError(error)) return error;
  if (error instanceof Error) {
    return new AppError("UNKNOWN", error.message || "发生未知错误");
  }
  return new AppError("UNKNOWN", "发生未知错误");
}

export function errorMessage(error: unknown): string {
  return toAppError(error).message;
}
