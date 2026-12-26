import "fake-indexeddb/auto";
import { afterEach, beforeEach } from "vitest";
import { getDb, LifeSimDB, resetActiveDb, setActiveDb } from "../infra/db";
import { initializeDatabase } from "../infra/seed";
import { unlockService } from "../services/unlockService";

let counter = 0;

/**
 * 每个测试使用独立的内存 IndexedDB 数据库，并执行与真实应用相同的幂等初始化。
 * 测试之间互不污染，也不依赖开发时浏览器中的数据。
 */
beforeEach(async () => {
  counter += 1;
  const database = new LifeSimDB(`life-sim-test-${counter}-${Date.now()}`);
  setActiveDb(database);
  await initializeDatabase();
});

afterEach(async () => {
  unlockService.clearListeners();
  const database = getDb();
  resetActiveDb();
  try {
    await database.delete();
  } catch {
    // 忽略清理失败
  }
});
