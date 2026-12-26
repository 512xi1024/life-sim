import { describe, expect, it } from "vitest";
import { collectionService } from "./collectionService";
import { projectService } from "./projectService";
import { rewardService, type RewardEvent } from "./rewardService";
import { taskService } from "./taskService";

describe("rewardService：日常任务可重复、长期项目必得未拥有", () => {
  it("日常任务从套装里随机抽取，抽到已拥有的会通知 duplicate 且不新增记录", async () => {
    const task = await taskService.createTask({
      title: "喂一次小鸟",
      category: "life",
      rewardSetId: "set_birds",
    });
    const events: RewardEvent[] = [];
    const unsubscribe = rewardService.subscribe((event) => events.push(event));
    try {
      const first = await rewardService.grantTaskReward(task, () => 0);
      expect(first?.templateId).toBe("c_bird_sparrow");
      const second = await rewardService.grantTaskReward(task, () => 0);
      expect(second).toBeNull();
      expect(events).toHaveLength(2);
      expect(events[1]?.duplicate).toBe(true);
      expect(events[1]?.template.id).toBe("c_bird_sparrow");
      const sparrows = (await collectionService.getUserCollectibles()).filter(
        (item) => item.templateId === "c_bird_sparrow",
      );
      expect(sparrows).toHaveLength(1);
    } finally {
      unsubscribe();
    }
  });

  it("长期项目点亮节点按顺序发放下一件未拥有的收藏品，跳过已拥有", async () => {
    const project = await projectService.createProject({
      title: "观鸟地图",
      rewardSetId: "set_birds",
    });
    expect(project.rewardSetId).toBe("set_birds");
    // 已经手动拥有第一只麻雀，长期项目应从下一只未拥有的开始发
    await collectionService.obtainCollectible("c_bird_sparrow", { sourceType: "manual" });

    const node = await projectService.createNode({
      projectId: project.id,
      title: "清晨的树林",
      type: "explore",
      positionX: 300,
      positionY: 300,
    });
    await projectService.updateNode(node.id, { status: "explored" });

    let owned = await collectionService.getUserCollectibles();
    expect(owned.filter((item) => item.templateId === "c_bird_sparrow")).toHaveLength(1);
    const swallow = owned.find((item) => item.templateId === "c_bird_swallow");
    expect(swallow).toBeDefined();
    expect(swallow?.sourceType).toBe("project");
    expect(swallow?.sourceId).toBe(project.id);

    // 再点亮一个节点，获得下一只未拥有的猫头鹰
    const node2 = await projectService.createNode({
      projectId: project.id,
      title: "黄昏的屋檐",
      type: "explore",
      positionX: 500,
      positionY: 300,
    });
    await projectService.updateNode(node2.id, { status: "explored" });
    owned = await collectionService.getUserCollectibles();
    expect(owned.some((item) => item.templateId === "c_bird_owl")).toBe(true);

    // 取消已探索再重新点亮不会重复发放
    await projectService.updateNode(node2.id, { status: "unexplored" });
    await projectService.updateNode(node2.id, { status: "explored" });
    owned = await collectionService.getUserCollectibles();
    expect(owned.filter((item) => item.templateId === "c_bird_owl")).toHaveLength(1);
  });

  it("长期项目可以修改或清空奖励套装", async () => {
    const project = await projectService.createProject({ title: "学做菜", rewardSetId: "set_flowers" });
    expect(project.rewardSetId).toBe("set_flowers");
    const changed = await projectService.updateProject(project.id, { rewardSetId: "set_cards" });
    expect(changed.rewardSetId).toBe("set_cards");
    const cleared = await projectService.updateProject(project.id, { rewardSetId: "" });
    expect(cleared.rewardSetId).toBeUndefined();
    const untouched = await projectService.updateProject(project.id, { title: "学做家常菜" });
    expect(untouched.rewardSetId).toBeUndefined();
  });
});
