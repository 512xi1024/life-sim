import { describe, expect, it } from "vitest";
import { collectionService } from "./collectionService";
import { projectService } from "./projectService";
import { rewardService, type ProjectCompletionEvent } from "./rewardService";

describe("rewardService：项目通关奖励", () => {
  it("掉落至多 5 件高品质未拥有收藏品，套装方向优先且不重复", async () => {
    const project = await projectService.createProject({
      title: "观鸟计划",
      rewardSetId: "set_birds",
    });
    const completionEvents: ProjectCompletionEvent[] = [];
    const unsubscribe = rewardService.subscribeCompletion((event) =>
      completionEvents.push(event),
    );
    try {
      const granted = await rewardService.grantProjectCompletionReward(project);
      // 全新库有 23 件高品质未拥有（珍贵 17 + 限定 6）→ 取前 5
      expect(granted).toHaveLength(5);
      const grantedIds = granted.map((g) => g.templateId);
      // 鸟类套装的高品质（燕子/猫头鹰）优先纳入
      expect(grantedIds).toContain("c_bird_swallow");
      expect(grantedIds).toContain("c_bird_owl");
      // 全部为高品质（珍贵/限定）
      const templates = await collectionService.getTemplates();
      const byId = new Map(templates.map((t) => [t.id, t]));
      for (const g of granted) {
        expect(["珍贵", "限定"]).toContain(byId.get(g.templateId)?.rarity);
      }
      // 不重复
      expect(new Set(grantedIds).size).toBe(grantedIds.length);
      // 通关事件发出
      expect(completionEvents).toHaveLength(1);
      expect(completionEvents[0].project.id).toBe(project.id);
      expect(completionEvents[0].templates).toHaveLength(5);
    } finally {
      unsubscribe();
    }
  });

  it("点亮最后一个节点时自动发放通关奖励（端到端）", async () => {
    const project = await projectService.createProject({
      title: "观鸟计划2",
      rewardSetId: "set_birds",
    });
    const completionEvents: ProjectCompletionEvent[] = [];
    const unsubscribe = rewardService.subscribeCompletion((event) =>
      completionEvents.push(event),
    );
    try {
      const n1 = await projectService.createNode({
        projectId: project.id,
        title: "节点A",
        type: "explore",
        positionX: 100,
        positionY: 100,
      });
      const n2 = await projectService.createNode({
        projectId: project.id,
        title: "节点B",
        type: "explore",
        positionX: 200,
        positionY: 200,
      });
      await projectService.updateNode(n1.id, { status: "explored" });
      expect(completionEvents).toHaveLength(0); // 还有节点未探索，不触发通关
      await projectService.updateNode(n2.id, { status: "explored" });
      expect(completionEvents).toHaveLength(1); // 全部探索 → 通关奖励
      expect(completionEvents[0].project.id).toBe(project.id);
    } finally {
      unsubscribe();
    }
  });
});