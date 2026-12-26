import { getDb } from "./db";
import { collectionRepo } from "./repositories/collectionRepo";
import { friendRepo } from "./repositories/friendRepo";
import { projectRepo } from "./repositories/projectRepo";
import { userRepo, SETTING_KEYS } from "./repositories/userRepo";
import {
  buildDefaultProfile,
  buildSeedFriends,
  buildSeedMessages,
  buildWelcomeProject,
  SEED_RULES,
  SEED_TEMPLATES,
} from "./seedData";

/**
 * 应用启动初始化（幂等）：
 * 1. 补齐内置收藏品模板与解锁规则（允许后续版本追加，不覆盖已有数据）；
 * 2. 仅在首次使用时写入模拟好友、示例项目与默认档案；已有用户数据绝不覆盖。
 */
export async function initializeDatabase(): Promise<void> {
  const database = getDb();
  try {
    await database.transaction(
      "rw",
      [
        database.collectibleTemplates,
        database.unlockRules,
        database.friends,
        database.messages,
        database.settings,
        database.projects,
        database.projectNodes,
        database.projectNodeLinks,
      ],
      async () => {
        for (const template of SEED_TEMPLATES) {
          const existing = await collectionRepo.getTemplate(template.id);
          if (!existing) await collectionRepo.putTemplate(template);
        }
        for (const rule of SEED_RULES) {
          const existing = await collectionRepo.getRule(rule.id);
          if (!existing) await collectionRepo.putRule(rule);
        }

        const initialized = await userRepo.getSetting<boolean>(SETTING_KEYS.initialized);
        if (initialized) return;

        const hasFriends = (await database.friends.count()) > 0;
        if (!hasFriends) {
          for (const friend of buildSeedFriends()) {
            await friendRepo.putFriend(friend);
          }
        }
        const hasMessages = (await database.messages.count()) > 0;
        if (!hasMessages) {
          for (const message of buildSeedMessages()) {
            await friendRepo.addMessage(message);
          }
        }
        const hasProfile = await userRepo.getProfile();
        if (!hasProfile) {
          await userRepo.setProfile(buildDefaultProfile());
        }
        const hasProjects = (await database.projects.count()) > 0;
        if (!hasProjects) {
          const { project, nodes, links } = buildWelcomeProject();
          await projectRepo.addProject(project);
          for (const node of nodes) await projectRepo.addNode(node);
          for (const link of links) await projectRepo.addLink(link);
        }
        await userRepo.setSetting(SETTING_KEYS.initialized, true);
      },
    );
  } catch (error) {
    throw new Error(
      `初始化本地数据库失败：${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}
