import { expect } from "vitest";
import { AppError } from "../domain/errors";

/** 断言 Promise 以指定错误码的 AppError 拒绝，并返回该错误 */
export async function expectAppError(
  promise: Promise<unknown>,
  code: AppError["code"],
): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe(code);
    return error as AppError;
  }
  throw new Error(`预期抛出 AppError(${code})，但调用成功了`);
}

export function pngFile(name = "photo.png", bytes = [137, 80, 78, 71, 13, 10, 26, 10]): File {
  return new File([new Uint8Array(bytes)], name, { type: "image/png" });
}
