import { useEffect, useState } from "react";
import { Modal } from "../common/Modal";
import { todayKey } from "../../domain/date";
import { projectService } from "../../services/projectService";
import { sound } from "../../services/soundService";
import { taskService } from "../../services/taskService";
import {
  FREE_TARGET,
  pickCheerLine,
  type StudyTarget,
} from "../../services/studyRoomService";
import { toast } from "../../stores/useUIStore";
import { NODE_TYPE_LABELS, type Project, type ProjectNode, type Task } from "../../types";
import { cx } from "../../utils/cx";

interface StudyTargetPickerProps {
  open: boolean;
  onClose: () => void;
  value: StudyTarget;
  onChange: (target: StudyTarget) => void;
}

type PickerTab = "today" | "projects" | "create";

function isSelected(value: StudyTarget, kind: StudyTarget["kind"], id: string, parentTitle?: string): boolean {
  if (value.kind !== kind) return false;
  if (kind === "free") return true;
  if (value.id !== id) return false;
  if (kind === "node" && parentTitle) return (value.parentTitle ?? "") === parentTitle;
  return true;
}

function CheckMark() {
  return (
    <span className="st-picker-check" aria-hidden>
      ✓
    </span>
  );
}

/** 学习任务选择器：今日任务 / 长期目标（含小目标节点） / 新建今日任务。 */
export function StudyTargetPicker({ open, onClose, value, onChange }: StudyTargetPickerProps) {
  const [tab, setTab] = useState<PickerTab>("today");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [nodesByProject, setNodesByProject] = useState<Record<string, ProjectNode[]>>({});
  const [loading, setLoading] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab(value.kind === "project" || value.kind === "node" ? "projects" : "today");
    setNewTitle("");
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const [allTasks, allProjects] = await Promise.all([
          taskService.getTasks(todayKey()),
          projectService.getProjects(),
        ]);
        const visibleProjects = allProjects.filter((project) => project.status !== "archived");
        const entries = await Promise.all(
          visibleProjects.map(async (project) => [project.id, await projectService.getNodes(project.id)] as const),
        );
        if (cancelled) return;
        setTasks(allTasks.filter((task) => task.status === "pending"));
        setProjects(visibleProjects);
        setNodesByProject(Object.fromEntries(entries));
      } catch {
        if (!cancelled) toast.error("学习任务加载失败，请稍后再试");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // 只在打开弹窗时刷新一次数据
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pick = (next: StudyTarget) => {
    sound.play("click");
    onChange(next);
    onClose();
  };

  const handleCreate = async () => {
    const title = newTitle.trim();
    if (!title || creating) return;
    setCreating(true);
    try {
      const task = await taskService.createTask({
        title,
        category: "study",
        dueDate: todayKey(),
      });
      sound.play("complete");
      setNewTitle("");
      onChange({ kind: "task", id: task.id, title: task.title });
      toast.success("已新建今日任务，并设为本轮学习目标");
      onClose();
    } catch {
      toast.error("新建任务失败，请稍后再试");
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="选择这一轮的学习任务"
      subtitle="从今日任务里挑，或直接对齐一个长期目标 / 它下面的小目标。"
      size="lg"
      className="st-picker-modal"
    >
      <div className="st-picker">
        <div className="st-picker-tabs" role="tablist" aria-label="任务来源">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "today"}
            className={cx("qp-tab small", tab === "today" && "is-active")}
            onClick={() => setTab("today")}
          >
            今日任务{tasks.length > 0 ? <small>{tasks.length}</small> : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "projects"}
            className={cx("qp-tab small", tab === "projects" && "is-active")}
            onClick={() => setTab("projects")}
          >
            长期目标{projects.length > 0 ? <small>{projects.length}</small> : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "create"}
            className={cx("qp-tab small", tab === "create" && "is-active")}
            onClick={() => setTab("create")}
          >
            ＋ 新建任务
          </button>
        </div>

        {tab === "today" && (
          <div className="st-picker-panel" role="tabpanel">
            {loading ? (
              <p className="st-picker-empty">正在翻找你的任务本…</p>
            ) : (
              <div className="st-picker-list">
                <button
                  type="button"
                  className={cx("st-picker-item", isSelected(value, "free", "") && "is-active")}
                  onClick={() => pick(FREE_TARGET)}
                >
                  <span className="st-picker-item-icon" aria-hidden>
                    ✨
                  </span>
                  <span className="st-picker-item-text">
                    <strong>自由专注</strong>
                    <small>不绑定任务，单纯陪自己安静专注一会儿</small>
                  </span>
                  {isSelected(value, "free", "") && <CheckMark />}
                </button>
                {tasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    className={cx("st-picker-item", isSelected(value, "task", task.id) && "is-active")}
                    onClick={() => pick({ kind: "task", id: task.id, title: task.title })}
                  >
                    <span className="st-picker-item-icon is-task" aria-hidden>
                      📝
                    </span>
                    <span className="st-picker-item-text">
                      <strong>{task.title}</strong>
                      <small>今日任务 · 完成后可正常获得奖励</small>
                    </span>
                    {isSelected(value, "task", task.id) && <CheckMark />}
                  </button>
                ))}
                {tasks.length === 0 && (
                  <p className="st-picker-empty">
                    今天还没有待办任务，切到「新建任务」写一个吧。
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "projects" && (
          <div className="st-picker-panel" role="tabpanel">
            {loading ? (
              <p className="st-picker-empty">正在打开你的目标地图…</p>
            ) : projects.length === 0 ? (
              <p className="st-picker-empty">还没有长期目标，先去「长期项目」里种下一颗种子吧。</p>
            ) : (
              <div className="st-picker-list">
                {projects.map((project) => {
                  const nodes = nodesByProject[project.id] ?? [];
                  const explored = nodes.filter((node) => node.status === "explored").length;
                  const projectSelected = isSelected(value, "project", project.id);
                  return (
                    <div key={project.id} className="st-picker-project">
                      <button
                        type="button"
                        className={cx("st-picker-item is-project", projectSelected && "is-active")}
                        onClick={() =>
                          pick({ kind: "project", id: project.id, title: project.title, projectId: project.id })
                        }
                      >
                        <span
                          className="st-picker-item-icon is-project"
                          style={{ background: `${project.themeColor}33` }}
                          aria-hidden
                        >
                          🗺️
                        </span>
                        <span className="st-picker-item-text">
                          <strong>{project.title}</strong>
                          <small>
                            整个长期目标 · 已点亮 {explored}/{nodes.length} 个小目标
                            {project.status === "paused" ? " · 已暂停" : ""}
                          </small>
                        </span>
                        {projectSelected && <CheckMark />}
                      </button>
                      {nodes.length > 0 && (
                        <div className="st-picker-nodes" aria-label={`${project.title} 的小目标`}>
                          {nodes.map((node) => {
                            const nodeSelected = isSelected(value, "node", node.id, project.title);
                            return (
                              <button
                                key={node.id}
                                type="button"
                                className={cx("st-picker-node", nodeSelected && "is-active")}
                                onClick={() =>
                                  pick({
                                    kind: "node",
                                    id: node.id,
                                    title: node.title,
                                    parentTitle: project.title,
                                    projectId: project.id,
                                  })
                                }
                              >
                                <span
                                  className={cx("st-picker-node-dot", node.status === "explored" && "is-explored")}
                                  aria-hidden
                                />
                                <span className="st-picker-node-text">
                                  <strong>{node.title}</strong>
                                  <small>
                                    {NODE_TYPE_LABELS[node.type]} ·{" "}
                                    {node.status === "explored" ? "已点亮" : "待探索"}
                                  </small>
                                </span>
                                {nodeSelected && <CheckMark />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === "create" && (
          <div className="st-picker-panel" role="tabpanel">
            <form
              className="st-picker-create"
              onSubmit={(event) => {
                event.preventDefault();
                void handleCreate();
              }}
            >
              <label className="st-picker-create-label" htmlFor="st-picker-new-title">
                任务名称
              </label>
              <input
                id="st-picker-new-title"
                className="qp-input st-picker-create-input"
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="例如：背 30 个单词、读完一章书、整理错题"
                maxLength={40}
                autoFocus
              />
              <p className="st-picker-create-hint">
                会作为「今日任务 · 学习」创建，完成后照常解锁收藏品与奖励。
              </p>
              <p className="st-picker-create-quote">「{pickCheerLine()}」</p>
              <div className="st-picker-create-row">
                <button
                  type="button"
                  className="qp-btn ghost"
                  onClick={() => {
                    onChange(FREE_TARGET);
                    onClose();
                  }}
                >
                  不设任务，自由专注
                </button>
                <button type="submit" className="qp-btn primary" disabled={!newTitle.trim() || creating}>
                  {creating ? "创建中…" : "创建并设为本轮目标"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </Modal>
  );
}
