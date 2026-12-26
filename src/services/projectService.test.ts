import { describe, expect, it } from "vitest";
import { collectionService } from "../services/collectionService";
import { momentService } from "../services/momentService";
import { projectService } from "../services/projectService";
import { taskService } from "../services/taskService";
import { unlockService } from "../services/unlockService";
import { expectAppError } from "../test/helpers";

describe("projectService：长期项目地图", () => {
  it("项目的创建、编辑、暂停、恢复、归档与非法状态流转", async () => {
    const project = await projectService.createProject({
      title: "学做陶器",
      description: "每周一次",
      cover: "sea",
      themeColor: "#D8A68B",
    });
    expect(project.status).toBe("active");

    const updated = await projectService.updateProject(project.id, {
      title: "学做陶器与釉色",
      description: "",
    });
    expect(updated.title).toBe("学做陶器与釉色");
    expect(updated.description).toBe("");
    expect(updated.cover).toBe("sea");

    await projectService.pauseProject(project.id);
    expect((await projectService.getProject(project.id))?.status).toBe("paused");
    await projectService.pauseProject(project.id); // 幂等
    expect((await projectService.getProject(project.id))?.status).toBe("paused");

    await projectService.reopenProject(project.id);
    expect((await projectService.getProject(project.id))?.status).toBe("active");
    await projectService.reopenProject(project.id); // 重复恢复保持幂等
    expect((await projectService.getProject(project.id))?.status).toBe("active");

    await projectService.archiveProject(project.id);
    expect((await projectService.getProject(project.id))?.status).toBe("archived");
    await expectAppError(projectService.pauseProject(project.id), "CONFLICT");

    await projectService.reopenProject(project.id);
    expect((await projectService.getProject(project.id))?.status).toBe("active");

    await expectAppError(
      projectService.createProject({ title: "   " }),
      "VALIDATION_ERROR",
    );
    await expectAppError(projectService.pauseProject("proj_missing"), "NOT_FOUND");
  });

  it("点亮第三个节点解锁指南针；归档项目解锁纪念碑；重复归档不会重复解锁", async () => {
    const project = await projectService.createProject({
      title: "第一个长期项目",
      cover: "hill",
      themeColor: "#A8B99D",
    });
    const nodes = [];
    // 建 4 个节点、只点亮前 3 个：验证 rule_nodes 解锁指南针；第 4 个保持未探索，避免「全部点亮」触发通关奖励（5 件高品质）干扰本用例
    for (let i = 0; i < 4; i += 1) {
      nodes.push(
        await projectService.createNode({
          projectId: project.id,
          title: `节点 ${i + 1}`,
          content: `内容 ${i + 1}`,
          type: i === 0 ? "start" : "explore",
          positionX: 200 + i * 100,
          positionY: 300,
        }),
      );
    }
    expect(await collectionService.getUserCollectibles()).toHaveLength(0);

    await projectService.updateNode(nodes[0].id, { status: "explored" });
    // 重复标记为已探索不应重复触发
    await projectService.updateNode(nodes[0].id, { status: "explored" });
    await projectService.updateNode(nodes[1].id, { status: "explored" });
    expect(await unlockService.getRuleProgress("rule_nodes")).toEqual({ progress: 2, target: 3 });
    expect(await collectionService.getUserCollectibles()).toHaveLength(0);

    await projectService.updateNode(nodes[2].id, { status: "explored" });
    let owned = await collectionService.getUserCollectibles();
    const compass = owned.find((o) => o.templateId === "c_compass");
    expect(compass).toBeDefined();
    expect(compass?.sourceType).toBe("project");
    expect(compass?.sourceId).toBe(project.id);
    expect(compass?.ruleId).toBe("rule_nodes");
    expect(owned).toHaveLength(1);

    // 拖动/改名不影响已探索状态
    const moved = await projectService.updateNode(nodes[2].id, { positionX: 1600, positionY: 800, title: "新名字" });
    expect(moved.status).toBe("explored");
    expect(moved.positionX).toBe(1600);

    await projectService.archiveProject(project.id);
    await projectService.archiveProject(project.id); // 幂等
    owned = await collectionService.getUserCollectibles();
    expect(owned.filter((o) => o.templateId === "c_monument")).toHaveLength(1);
    expect(owned.find((o) => o.templateId === "c_monument")?.ruleId).toBe("rule_archive");

    const second = await projectService.createProject({ title: "第二个项目" });
    await projectService.archiveProject(second.id);
    owned = await collectionService.getUserCollectibles();
    expect(owned.find((o) => o.templateId === "c_cabin")?.ruleId).toBe("rule_archive_two");
  });

  it("节点连线：不能连自己、不能跨项目、不能重复连接，删除节点会清理相关连线", async () => {
    const a = await projectService.createProject({ title: "项目 A" });
    const b = await projectService.createProject({ title: "项目 B" });
    const a1 = await projectService.createNode({
      projectId: a.id, title: "A1", type: "start", positionX: 100, positionY: 100,
    });
    const a2 = await projectService.createNode({
      projectId: a.id, title: "A2", type: "explore", positionX: 300, positionY: 300,
    });
    const b1 = await projectService.createNode({
      projectId: b.id, title: "B1", type: "start", positionX: 100, positionY: 100,
    });

    await expectAppError(projectService.linkNodes(a1.id, a1.id), "VALIDATION_ERROR");
    await expectAppError(projectService.linkNodes(a1.id, b1.id), "VALIDATION_ERROR");

    const link = await projectService.linkNodes(a1.id, a2.id);
    await expectAppError(projectService.linkNodes(a1.id, a2.id), "CONFLICT");
    await expectAppError(projectService.linkNodes(a2.id, a1.id), "CONFLICT");

    await projectService.unlinkNodes(link.id);
    await expectAppError(projectService.unlinkNodes(link.id), "NOT_FOUND");

    await projectService.linkNodes(a1.id, a2.id);
    await projectService.deleteNode(a2.id);
    expect(await projectService.getNode(a2.id)).toBeNull();
    const remaining = await projectService.getLinks();
    expect(remaining.some((l) => l.sourceNodeId === a2.id || l.targetNodeId === a2.id)).toBe(false);
    expect(remaining.every((l) => l.sourceNodeId !== a1.id && l.targetNodeId !== a1.id)).toBe(true);

    await expectAppError(
      projectService.createNode({
        projectId: a.id, title: "越界", type: "explore", positionX: 9999, positionY: 10,
      }),
      "VALIDATION_ERROR",
    );
  });

  it("删除项目：保留任务、瞬间与收藏，只清空项目关联与节点/连线", async () => {
    const project = await projectService.createProject({ title: "要删除的项目" });
    const n1 = await projectService.createNode({
      projectId: project.id, title: "N1", type: "start", positionX: 100, positionY: 100,
    });
    const n2 = await projectService.createNode({
      projectId: project.id, title: "N2", type: "explore", positionX: 400, positionY: 200,
    });
    await projectService.linkNodes(n1.id, n2.id);

    const task = await taskService.createTask({
      title: "项目任务",
      category: "creative",
      projectId: project.id,
    });
    const repeated = await taskService.createTask({
      title: "项目重复任务",
      category: "creative",
      projectId: project.id,
      repeat: { frequency: "daily", interval: 1 },
    });
    const moment = await momentService.createMoment({
      content: "项目瞬间",
      projectIds: [project.id],
    });

    await projectService.deleteProject(project.id);

    expect(await projectService.getProject(project.id)).toBeNull();
    expect(await projectService.getNodes(project.id)).toHaveLength(0);
    const nodesGone = await projectService.getLinks();
    expect(
      nodesGone.some((l) => [n1.id, n2.id].includes(l.sourceNodeId) || [n1.id, n2.id].includes(l.targetNodeId)),
    ).toBe(false);

    const keptTask = await taskService.getTask(task.id);
    expect(keptTask).not.toBeNull();
    expect(keptTask?.projectId).toBeUndefined();

    const template = await taskService.getTemplate(repeated.templateId!);
    expect(template).not.toBeNull();
    expect(template?.projectId).toBeUndefined();

    const detail = await momentService.getMomentDetail(moment.id);
    expect(detail).not.toBeNull();
    expect(detail?.projectIds).toEqual([]);

    await expectAppError(projectService.deleteProject(project.id), "NOT_FOUND");
  });
});
