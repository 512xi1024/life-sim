/** 生成带前缀的唯一 id，不依赖 crypto.randomUUID（兼容非安全上下文） */
export function createId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36);
  return `${prefix}_${time}${random}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
