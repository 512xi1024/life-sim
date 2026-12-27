import {
  Archive,
  Check,
  Edit3,
  GitBranch,
  Link2,
  ListTree,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  RefreshCcw,
  Trash2,
  Unlink,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "../components/common/Button";
import { Drawer } from "../components/common/Drawer";
import { Modal } from "../components/common/Modal";
import { GamePage } from "../components/layout/GamePage";
import { EmptyState, LoadingState } from "../components/common/States";
import { ProjectFormModal } from "../components/projects/ProjectFormModal";
import { getArtwork, getProjectCover } from "../assets/artwork";
import { formatDateTimeLabel } from "../domain/date";
import { errorMessage } from "../domain/errors";
import { momentService, type MomentEntry } from "../services/momentService";
import { rewardService, type RewardSetProgress } from "../services/rewardService";
import { taskService } from "../services/taskService";
import { useProjectStore } from "../stores/useProjectStore";
import { confirmAction, toast } from "../stores/useUIStore";
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  NODE_TYPE_LABELS,
  PROJECT_STATUS_LABELS,
  type ProjectNode,
  type ProjectNodeType,
} from "../types";

const MIN_SCALE = 1;
const MAX_SCALE = 3;

const NODE_TYPES: ProjectNodeType[] = ["start", "explore", "experience", "work", "reflection"];

const NODE_COLORS: Record<ProjectNodeType, string> = {
  start: "#6C7864",
  explore: "#A8B99D",
  experience: "#D8A68B",
  work: "#D9B25F",
  reflection: "#8B7B6E",
};

const NODE_GLYPH: Record<ProjectNodeType, string> = {
  start: "起",
  explore: "探",
  experience: "验",
  work: "行",
  reflection: "思",
};

function clamp(value: number, min: number, max: number): number {
  if (max < min) return (min + max) / 2;
  return Math.min(max, Math.max(min, value));
}

function defaultView() {
  return { x: (MAP_WIDTH - MAP_WIDTH / 1.25) / 2, y: (MAP_HEIGHT - MAP_HEIGHT / 1.25) / 2, scale: 1.25 };
}

function titleLines(title: string): string[] {
  const clean = title.trim();
  if (clean.length <= 9) return [clean];
  return [clean.slice(0, 9), `${clean.slice(9, 17)}${clean.length > 17 ? "…" : ""}`];
}

interface NodeFormState {
  title: string;
  content: string;
  type: ProjectNodeType;
  status: ProjectNode["status"];
  positionX: number;
  positionY: number;
}

function NodeFormModal({
  open,
  onClose,
  node,
  initialPosition,
  projectId,
}: {
  open: boolean;
  onClose: () => void;
  node: ProjectNode | null;
  initialPosition: { x: number; y: number };
  projectId: string;
}) {
  const [form, setForm] = useState<NodeFormState>({
    title: "",
    content: "",
    type: "explore",
    status: "unexplored",
    positionX: initialPosition.x,
    positionY: initialPosition.y,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (node) {
      setForm({
        title: node.title,
        content: node.content ?? "",
        type: node.type,
        status: node.status,
        positionX: node.positionX,
        positionY: node.positionY,
      });
    } else {
      setForm({
        title: "",
        content: "",
        type: "explore",
        status: "unexplored",
        positionX: Math.round(initialPosition.x),
        positionY: Math.round(initialPosition.y),
      });
    }
    setSaving(false);
    // initialPosition 只在打开时取一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, node]);

  const handleSubmit = async () => {
    if (!form.title.trim()) {
      toast.error("请填写节点标题");
      return;
    }
    setSaving(true);
    try {
      if (node) {
        await useProjectStore.getState().updateNode(node.id, {
          title: form.title.trim(),
          content: form.content.trim(),
          type: form.type,
          status: form.status,
          positionX: form.positionX,
          positionY: form.positionY,
        });
        toast.success("节点已更新");
      } else {
        await useProjectStore.getState().createNode({
          projectId,
          title: form.title.trim(),
          content: form.content.trim() || undefined,
          type: form.type,
          positionX: Math.round(clamp(form.positionX, 70, MAP_WIDTH - 70)),
          positionY: Math.round(clamp(form.positionY, 70, MAP_HEIGHT - 70)),
        });
        toast.success("地图上多了一个新节点");
      }
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={node ? "编辑节点" : "新建地图节点"}
      subtitle={
        node
          ? "节点标题、内容、类型与探索状态都可以随时修改。首次标记为已探索时会检查收藏品解锁。"
          : "起点、想探索的方向、一次体验、一次实践或一段反思，都可以成为地图上的节点。"
      }
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button variant="primary" size="sm" onClick={() => void handleSubmit()} disabled={saving}>
            {saving && <LoaderCircle size={15} className="animate-spin" aria-hidden />}
            {node ? "保存节点" : "放置节点"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 pt-1">
        <div>
          <label className="field-label" htmlFor="node-title">
            节点标题 *
          </label>
          <input
            id="node-title"
            className="input"
            value={form.title}
            maxLength={60}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            placeholder="例如：去城郊的旧书店看看"
            autoFocus
          />
        </div>
        <div>
          <label className="field-label" htmlFor="node-content">
            记录与想法（可选）
          </label>
          <textarea
            id="node-content"
            className="input !min-h-[96px]"
            value={form.content}
            maxLength={2000}
            rows={4}
            onChange={(event) => setForm((prev) => ({ ...prev, content: event.target.value }))}
            placeholder="为什么想去？到了之后发生了什么？"
          />
        </div>
        <div>
          <span className="field-label">节点类型</span>
          <div className="flex flex-wrap gap-1.5">
            {NODE_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                className={`chip chip-btn !min-h-[40px] ${form.type === type ? "selected" : ""}`}
                onClick={() => setForm((prev) => ({ ...prev, type }))}
                aria-pressed={form.type === type}
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: NODE_COLORS[type] }}
                  aria-hidden
                />
                {NODE_TYPE_LABELS[type]}
              </button>
            ))}
          </div>
        </div>
        <div className="form-grid">
          <div>
            <label className="field-label" htmlFor="node-x">
              地图横坐标（0–{MAP_WIDTH}）
            </label>
            <input
              id="node-x"
              type="number"
              className="input"
              min={60}
              max={MAP_WIDTH - 60}
              value={Math.round(form.positionX)}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  positionX: clamp(Number(event.target.value) || 0, 60, MAP_WIDTH - 60),
                }))
              }
            />
          </div>
          <div>
            <label className="field-label" htmlFor="node-y">
              地图纵坐标（0–{MAP_HEIGHT}）
            </label>
            <input
              id="node-y"
              type="number"
              className="input"
              min={60}
              max={MAP_HEIGHT - 60}
              value={Math.round(form.positionY)}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  positionY: clamp(Number(event.target.value) || 0, 60, MAP_HEIGHT - 60),
                }))
              }
            />
          </div>
        </div>
        <div>
          <span className="field-label">探索状态</span>
          <div className="flex gap-1.5">
            {(
              [
                ["unexplored", "还没探索"],
                ["explored", "已经探索"],
              ] as Array<[ProjectNode["status"], string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`chip chip-btn !min-h-[40px] ${form.status === value ? "selected" : ""}`}
                onClick={() => setForm((prev) => ({ ...prev, status: value }))}
                aria-pressed={form.status === value}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="field-hint">也可以拖动地图上的节点调整位置，松手后会自动保存；键盘聚焦节点后可用方向键微调。</p>
        </div>
      </div>
    </Modal>
  );
}

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState(defaultView);
  const viewRef = useRef(view);
  viewRef.current = view;
  const panRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    startScale: number;
  } | null>(null);
  const nodeDragRef = useRef<{
    pointerId: number;
    nodeId: string;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const [panning, setPanning] = useState(false);
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodeFormOpen, setNodeFormOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<ProjectNode | null>(null);
  const [newPosition, setNewPosition] = useState({ x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 });
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [connectTargetId, setConnectTargetId] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkedTasks, setLinkedTasks] = useState<Array<{ id: string; title: string; status: string; dueDate?: string }>>([]);
  const [linkedMoments, setLinkedMoments] = useState<MomentEntry[]>([]);
  const [linkedLoading, setLinkedLoading] = useState(false);
  const [rewardProgress, setRewardProgress] = useState<RewardSetProgress | null>(null);

  const project = useProjectStore((s) => s.currentProject);
  const nodes = useProjectStore((s) => s.nodes);
  const links = useProjectStore((s) => s.links);
  const detailLoading = useProjectStore((s) => s.detailLoading);

  const load = useCallback(async () => {
    if (!id) return;
    await useProjectStore.getState().loadProject(id);
  }, [id]);

  useEffect(() => {
    setSelectedNodeId(null);
    setView(defaultView());
    setDragPos(null);
    void load();
  }, [load]);

  useEffect(() => {
    if (project && project.id === id) setView(defaultView());
  }, [project?.id, id]); // eslint-disable-line react-hooks/exhaustive-deps

  // 项目奖励套装进度（点亮节点后刷新）
  useEffect(() => {
    if (!project?.rewardSetId) {
      setRewardProgress(null);
      return;
    }
    let cancelled = false;
    void rewardService
      .getSetProgress(project.rewardSetId)
      .then((progress) => {
        if (!cancelled) setRewardProgress(progress);
      })
      .catch(() => {
        if (!cancelled) setRewardProgress(null);
      });
    return () => {
      cancelled = true;
    };
  }, [project?.id, project?.rewardSetId, nodes]);

  // 关联任务与生活瞬间
  useEffect(() => {
    if (!id || !project) return;
    let cancelled = false;
    setLinkedLoading(true);
    Promise.all([
      taskService.getTasks().catch(() => []),
      momentService.getMomentEntries({ projectId: id }).catch(() => []),
    ])
      .then(([allTasks, moments]) => {
        if (cancelled) return;
        setLinkedTasks(
          allTasks
            .filter((task) => task.projectId === id)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        );
        setLinkedMoments(moments);
      })
      .finally(() => {
        if (!cancelled) setLinkedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, project]);

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const positionOf = useCallback(
    (node: ProjectNode) => {
      if (dragPos && dragPos.id === node.id) return { x: dragPos.x, y: dragPos.y };
      return { x: node.positionX, y: node.positionY };
    },
    [dragPos],
  );

  const clampView = useCallback((next: { x: number; y: number; scale: number }) => {
    const scale = clamp(next.scale, MIN_SCALE, MAX_SCALE);
    const visibleW = MAP_WIDTH / scale;
    const visibleH = MAP_HEIGHT / scale;
    return {
      scale,
      x: clamp(next.x, 0, MAP_WIDTH - visibleW),
      y: clamp(next.y, 0, MAP_HEIGHT - visibleH),
    };
  }, []);

  const zoomBy = useCallback(
    (factor: number) => {
      setView((prev) => {
        const nextScale = clamp(prev.scale * factor, MIN_SCALE, MAX_SCALE);
        const centerX = prev.x + MAP_WIDTH / prev.scale / 2;
        const centerY = prev.y + MAP_HEIGHT / prev.scale / 2;
        return clampView({
          scale: nextScale,
          x: centerX - MAP_WIDTH / nextScale / 2,
          y: centerY - MAP_HEIGHT / nextScale / 2,
        });
      });
    },
    [clampView],
  );

  // 拖拽平移 / 拖动节点：window 级监听，指针移出地图也不丢失
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const pan = panRef.current;
      const drag = nodeDragRef.current;
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const current = viewRef.current;
      const unitsPerPixel = MAP_WIDTH / current.scale / rect.width;
      if (pan && pan.pointerId === event.pointerId) {
        const dx = (event.clientX - pan.startClientX) * unitsPerPixel;
        const dy = (event.clientY - pan.startClientY) * unitsPerPixel;
        setView(() => {
          const nextScale = pan.startScale;
          const visibleW = MAP_WIDTH / nextScale;
          const visibleH = MAP_HEIGHT / nextScale;
          return {
            scale: nextScale,
            x: clamp(pan.startX - dx, 0, MAP_WIDTH - visibleW),
            y: clamp(pan.startY - dy, 0, MAP_HEIGHT - visibleH),
          };
        });
      } else if (drag && drag.pointerId === event.pointerId) {
        if (!drag.moved && Math.hypot(event.clientX - drag.startClientX, event.clientY - drag.startClientY) > 5) {
          drag.moved = true;
        }
        if (drag.moved) {
          const x = clamp(drag.startX + (event.clientX - drag.startClientX) * unitsPerPixel, 60, MAP_WIDTH - 60);
          const y = clamp(drag.startY + (event.clientY - drag.startClientY) * unitsPerPixel, 60, MAP_HEIGHT - 60);
          setDragPos({ id: drag.nodeId, x, y });
        }
      }
    };

    const onUp = (event: PointerEvent) => {
      const pan = panRef.current;
      if (pan && pan.pointerId === event.pointerId) {
        panRef.current = null;
        setPanning(false);
      }
      const drag = nodeDragRef.current;
      if (drag && drag.pointerId === event.pointerId) {
        nodeDragRef.current = null;
        if (!drag.moved) {
          setDragPos(null);
          setSelectedNodeId(drag.nodeId);
          setConnectTargetId("");
          return;
        }
        const svg = svgRef.current;
        const rect = svg?.getBoundingClientRect();
        const current = viewRef.current;
        const unitsPerPixel = svg && rect && rect.width > 0 ? (MAP_WIDTH / current.scale) / rect.width : 0;
        const x = Math.round(
          clamp(drag.startX + (event.clientX - drag.startClientX) * unitsPerPixel, 60, MAP_WIDTH - 60),
        );
        const y = Math.round(
          clamp(drag.startY + (event.clientY - drag.startClientY) * unitsPerPixel, 60, MAP_HEIGHT - 60),
        );
        const originalX = drag.startX;
        const originalY = drag.startY;
        setDragPos({ id: drag.nodeId, x, y });
        void (async () => {
          try {
            if (x !== Math.round(originalX) || y !== Math.round(originalY)) {
              await useProjectStore.getState().updateNode(drag.nodeId, { positionX: x, positionY: y });
            }
          } catch (error) {
            toast.error(errorMessage(error));
          } finally {
            setDragPos(null);
          }
        })();
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);

  const handleMapPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if ((event.target as Element | null)?.closest?.("[data-node]")) return;
    panRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: viewRef.current.x,
      startY: viewRef.current.y,
      startScale: viewRef.current.scale,
    };
    setPanning(true);
  };

  const handleNodePointerDown = (event: ReactPointerEvent<SVGGElement>, node: ProjectNode) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();
    nodeDragRef.current = {
      pointerId: event.pointerId,
      nodeId: node.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: node.positionX,
      startY: node.positionY,
      moved: false,
    };
  };

  const handleAddNode = () => {
    const current = viewRef.current;
    const centerX = current.x + MAP_WIDTH / current.scale / 2;
    const centerY = current.y + MAP_HEIGHT / current.scale / 2;
    setNewPosition({
      x: clamp(centerX + (Math.random() - 0.5) * 180, 100, MAP_WIDTH - 100),
      y: clamp(centerY + (Math.random() - 0.5) * 140, 100, MAP_HEIGHT - 100),
    });
    setEditingNode(null);
    setNodeFormOpen(true);
  };

  const handleEditNode = (node: ProjectNode) => {
    setEditingNode(node);
    setNewPosition({ x: node.positionX, y: node.positionY });
    setNodeFormOpen(true);
  };

  const handleToggleExplored = async (node: ProjectNode) => {
    const next = node.status === "explored" ? "unexplored" : "explored";
    try {
      await useProjectStore.getState().updateNode(node.id, { status: next });
      toast.success(next === "explored" ? "节点已标记为探索完成" : "已撤销探索标记");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handleDeleteNode = async (node: ProjectNode) => {
    const ok = await confirmAction({
      title: "删除这个节点？",
      message: `「${node.title}」以及它和相邻节点之间的连线会被删除。节点内容无法恢复。`,
      confirmLabel: "删除节点",
      danger: true,
    });
    if (!ok) return;
    try {
      await useProjectStore.getState().deleteNode(node.id);
      setSelectedNodeId(null);
      toast.success("节点已删除");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handleConnect = async (node: ProjectNode) => {
    if (!connectTargetId) {
      toast.error("先选择一个要连接的节点");
      return;
    }
    setLinking(true);
    try {
      await useProjectStore.getState().linkNodes(node.id, connectTargetId);
      setConnectTargetId("");
      toast.success("节点已连接");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLinking(false);
    }
  };

  const handleUnlink = async (linkId: string) => {
    try {
      await useProjectStore.getState().unlinkNodes(linkId);
      toast.success("已断开连接");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handlePause = async () => {
    if (!project) return;
    try {
      await useProjectStore.getState().pauseProject(project.id);
      toast.info("项目已暂停，随时可以重新开启");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handleArchive = async () => {
    if (!project) return;
    const ok = await confirmAction({
      title: "归档这个项目？",
      message: "归档后项目会收进「已归档」，不再出现在进行中的项目里，但地图、节点、进度都完整保留，之后可以重新开启。",
      confirmLabel: "归档项目",
    });
    if (!ok) return;
    try {
      await useProjectStore.getState().archiveProject(project.id);
      toast.success("项目已归档");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handleReopen = async () => {
    if (!project) return;
    try {
      await useProjectStore.getState().reopenProject(project.id);
      toast.success("项目已重新开启");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;
    const ok = await confirmAction({
      title: "删除这个长期项目？",
      message: `「${project.title}」、它的所有节点与连线会被永久删除。\n关联的任务和生活瞬间会保留下来，只是不再属于这个项目。此操作无法撤销。`,
      confirmLabel: "删除项目",
      danger: true,
    });
    if (!ok) return;
    try {
      await useProjectStore.getState().deleteProject(project.id);
      toast.success("项目已删除");
      navigate("/projects", { replace: true });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const selectedNode = selectedNodeId ? nodeById.get(selectedNodeId) ?? null : null;
  const nodeLinks = selectedNode ? links.filter((l) => l.sourceNodeId === selectedNode.id || l.targetNodeId === selectedNode.id) : [];
  const linkedNodeIds = new Set(nodeLinks.map((l) => (l.sourceNodeId === selectedNode?.id ? l.targetNodeId : l.sourceNodeId)));
  const connectCandidates = selectedNode
    ? nodes.filter((n) => n.id !== selectedNode.id && !linkedNodeIds.has(n.id))
    : [];

  const visibleW = MAP_WIDTH / view.scale;
  const visibleH = MAP_HEIGHT / view.scale;
  const zoomPercent = Math.round(((view.scale - MIN_SCALE) / (MAX_SCALE - MIN_SCALE)) * 100);

  return (
    <GamePage
      tone="#f9d9aa"
      icon="/ui/home/projects.webp"
      title={project?.title ?? "项目地图"}
      subtitle={
        project
          ? `${PROJECT_STATUS_LABELS[project.status]} · ${nodes.filter((n) => n.status === "explored").length}/${nodes.length} 节点已探索`
          : undefined
      }
      actions={
        project ? (
          <>
            <button
              type="button"
              className="qp-btn ghost small"
              onClick={() => setProjectFormOpen(true)}
              aria-label="编辑项目信息"
            >
              <Edit3 size={16} aria-hidden />
              编辑项目
            </button>
            <button type="button" className="qp-btn primary" onClick={handleAddNode}>
              <Plus size={16} aria-hidden />
              加节点
            </button>
          </>
        ) : undefined
      }
      onClose={() => navigate("/projects")}
    >
      <div className="qp-scroll gp-scroll">
        <div className="gp-inner" style={{ width: "100%", maxWidth: 1180, margin: "0 auto" }}>
          {detailLoading && !project && <LoadingState label="展开项目地图…" />}
          {!detailLoading && !project && (
            <div className="card">
              <EmptyState
                title="这个项目不存在"
                description="它可能已经被删除了，或者链接有误。"
                action={
                  <Button variant="primary" size="sm" onClick={() => navigate("/projects")}>
                    回到项目列表
                  </Button>
                }
              />
            </div>
          )}

          {project && (
            <div className="flex flex-col gap-3">
              {/* 地图 */}
              <section className="card overflow-hidden p-2 sm:p-2.5" aria-label="项目节点地图">
                <div className="relative">
                  <svg
                    ref={svgRef}
                    className={`map-canvas ${panning ? "cursor-grabbing" : "cursor-grab"}`}
                    viewBox={`${view.x} ${view.y} ${visibleW} ${visibleH}`}
                    onPointerDown={handleMapPointerDown}
                    preserveAspectRatio="xMidYMid meet"
                    role="application"
                    aria-label={`项目地图，共 ${nodes.length} 个节点。可拖动空白处平移，拖动节点调整位置；键盘聚焦节点后可用方向键微调位置（按住 Shift 加速），Enter 查看详情`}
                    style={{ aspectRatio: "16 / 10", maxHeight: "58dvh" }}
                  >
                    {/* 连线 */}
                    {links.map((link) => {
                      const source = nodeById.get(link.sourceNodeId);
                      const target = nodeById.get(link.targetNodeId);
                      if (!source || !target) return null;
                      const a = positionOf(source);
                      const b = positionOf(target);
                      return (
                        <line
                          key={link.id}
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="rgba(101,87,77,0.35)"
                          strokeWidth={6}
                          strokeLinecap="round"
                          strokeDasharray="4 18"
                          pointerEvents="none"
                        />
                      );
                    })}

                    {/* 节点 */}
                    {nodes.map((node) => {
                      const pos = positionOf(node);
                      const explored = node.status === "explored";
                      const color = NODE_COLORS[node.type];
                      const lines = titleLines(node.title);
                      const isDragging = dragPos?.id === node.id;
                      return (
                        <g
                          key={node.id}
                          data-node={node.id}
                          transform={`translate(${pos.x} ${pos.y})`}
                          onPointerDown={(event) => handleNodePointerDown(event, node)}
                          className="map-node"
                          style={{ cursor: isDragging ? "grabbing" : "grab", touchAction: "none" }}
                          role="button"
                          tabIndex={0}
                          aria-label={`节点：${node.title}，${NODE_TYPE_LABELS[node.type]}，${explored ? "已探索" : "未探索"}`}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedNodeId(node.id);
                              setConnectTargetId("");
                              return;
                            }
                            if (event.key.startsWith("Arrow")) {
                              event.preventDefault();
                              const step = event.shiftKey ? 80 : 24;
                              const dx =
                                event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
                              const dy =
                                event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
                              const nextX = Math.round(clamp(node.positionX + dx, 60, MAP_WIDTH - 60));
                              const nextY = Math.round(clamp(node.positionY + dy, 60, MAP_HEIGHT - 60));
                              if (nextX === Math.round(node.positionX) && nextY === Math.round(node.positionY)) return;
                              void useProjectStore
                                .getState()
                                .updateNode(node.id, { positionX: nextX, positionY: nextY })
                                .catch((error) => toast.error(errorMessage(error)));
                            }
                          }}
                        >
                          <circle cx={0} cy={0} r={84} fill="transparent" />
                          {explored ? (
                            <circle cx={0} cy={0} r={58} fill={color} stroke="#FFFDF8" strokeWidth={9} />
                          ) : (
                            <circle
                              cx={0}
                              cy={0}
                              r={58}
                              fill="rgba(251,245,235,0.92)"
                              stroke={color}
                              strokeWidth={9}
                              strokeDasharray="14 10"
                            />
                          )}
                          <text
                            x={0}
                            y={13}
                            textAnchor="middle"
                            fontSize={44}
                            fontWeight={700}
                            fill={explored ? "#FFFDF8" : color}
                            fontFamily="Noto Serif SC, Songti SC, Georgia, serif"
                            pointerEvents="none"
                          >
                            {NODE_GLYPH[node.type]}
                          </text>
                          {explored && (
                            <>
                              <circle cx={44} cy={-42} r={22} fill="#FFFDF8" stroke={color} strokeWidth={6} />
                              <path
                                d="M34 -42 L42 -34 L55 -49"
                                fill="none"
                                stroke={color}
                                strokeWidth={7}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                pointerEvents="none"
                              />
                            </>
                          )}
                          <text
                            x={0}
                            y={108}
                            textAnchor="middle"
                            fontSize={36}
                            fontWeight={700}
                            fill="#4E4239"
                            stroke="rgba(251,245,235,0.92)"
                            strokeWidth={9}
                            paintOrder="stroke"
                            fontFamily="Noto Serif SC, Songti SC, Georgia, serif"
                            pointerEvents="none"
                          >
                            {lines.map((line, index) => (
                              <tspan key={index} x={0} dy={index === 0 ? 0 : 40}>
                                {line}
                              </tspan>
                            ))}
                          </text>
                        </g>
                      );
                    })}
                  </svg>

                  {nodes.length === 0 && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                      <div className="pointer-events-auto card max-w-[360px] bg-cream/95 text-center">
                        <EmptyState
                          compact
                          icon={<ListTree size={24} aria-hidden />}
                          title="地图上还没有节点"
                          description="从「起点」开始，或者先放一个想探索的方向。之后随时可以拖动节点调整地图布局。"
                          action={
                            <Button variant="terracotta" size="sm" onClick={handleAddNode}>
                              <Plus size={16} aria-hidden />
                              放置第一个节点
                            </Button>
                          }
                        />
                      </div>
                    </div>
                  )}

                  {/* 缩放控件 */}
                  <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full border border-ink/10 bg-cream/90 p-1 shadow-sm backdrop-blur-sm sm:bottom-3 sm:right-3">
                    <button
                      type="button"
                      className="icon-btn !min-h-[38px] !min-w-[38px] !rounded-full"
                      onClick={() => zoomBy(1 / 1.2)}
                      disabled={view.scale <= MIN_SCALE + 0.01}
                      aria-label="缩小地图"
                    >
                      <ZoomOut size={18} />
                    </button>
                    <span className="w-[42px] text-center text-[11.5px] font-semibold text-ink-soft">{zoomPercent}%</span>
                    <button
                      type="button"
                      className="icon-btn !min-h-[38px] !min-w-[38px] !rounded-full"
                      onClick={() => zoomBy(1.2)}
                      disabled={view.scale >= MAX_SCALE - 0.01}
                      aria-label="放大地图"
                    >
                      <ZoomIn size={18} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn !min-h-[38px] !min-w-[38px] !rounded-full"
                      onClick={() => setView(defaultView())}
                      aria-label="重置地图视图"
                    >
                      <RefreshCcw size={16} />
                    </button>
                  </div>

                  <div className="pointer-events-none absolute left-2 top-2 flex flex-wrap gap-1 sm:left-3 sm:top-3">
                    {NODE_TYPES.map((type) => (
                      <span
                        key={type}
                        className="inline-flex items-center gap-1 rounded-full bg-cream/85 px-2 py-0.5 text-[10.5px] font-medium text-ink-soft shadow-sm backdrop-blur-sm"
                      >
                        <span className="h-2 w-2 rounded-full" style={{ background: NODE_COLORS[type] }} aria-hidden />
                        {NODE_TYPE_LABELS[type]}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1.5 pb-1 text-[12px] text-ink-faint">
                  <span className="flex items-center gap-1.5">
                    <GitBranch size={13} aria-hidden />
                    拖动空白处平移 · 拖动节点调整位置（松手自动保存）· 键盘聚焦节点后方向键微调（Shift 加速）· 点击节点查看 / 连接
                  </span>
                  <span>
                    视图 {Math.round(visibleW)}×{Math.round(visibleH)} / {MAP_WIDTH}×{MAP_HEIGHT}
                  </span>
                </div>
              </section>

              {/* 项目概况与操作 */}
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
                <div className="flex min-w-0 flex-col gap-3">
                  <section className="card overflow-hidden">
                    <div className="relative h-[96px] w-full sm:h-[120px]">
                      <img
                        src={getProjectCover(project.cover)}
                        alt=""
                        aria-hidden
                        className="h-full w-full object-cover"
                        draggable={false}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[rgba(60,47,38,0.55)] via-transparent to-transparent" />
                      <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2">
                        <h2 className="font-serif text-[20px] font-bold leading-tight text-cream drop-shadow">
                          {project.title}
                        </h2>
                        <span className="chip bg-cream/90 text-ink">{PROJECT_STATUS_LABELS[project.status]}</span>
                      </div>
                    </div>
                    <div className="p-3.5">
                      {project.description ? (
                        <p className="whitespace-pre-line break-words text-[13.5px] leading-relaxed text-ink-soft">
                          {project.description}
                        </p>
                      ) : (
                        <p className="text-[13px] text-ink-faint">这个项目还没有写描述，可以点击右上角编辑补充。</p>
                      )}
                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11.5px] text-ink-faint">
                        <span className="chip chip-outline">创建于 {formatDateTimeLabel(project.createdAt)}</span>
                        <span className="chip chip-outline">最近更新 {formatDateTimeLabel(project.updatedAt)}</span>
                      </div>
                    </div>
                  </section>

                  {/* 节点清单（键盘 / 移动端友好） */}
                  <section className="card card-pad" aria-label="节点列表">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                        <ListTree size={16} className="text-forest" aria-hidden />
                        节点清单
                        <span className="rounded-full bg-paper-deep px-2 py-0.5 text-[11.5px] font-medium text-ink-soft">
                          {nodes.length}
                        </span>
                      </h3>
                    </div>
                    {nodes.length === 0 ? (
                      <p className="mt-2 text-[13px] text-ink-soft">还没有节点，点击上方「加节点」或地图上的空白提示开始。</p>
                    ) : (
                      <ul className="mt-2 flex flex-col gap-1.5">
                        {[...nodes]
                          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
                          .map((node) => (
                            <li key={node.id}>
                              <div className="flex items-center gap-2 rounded-2xl bg-paper/70 px-2.5 py-2">
                                <span
                                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-serif text-[14px] font-bold"
                                  style={{
                                    background: node.status === "explored" ? NODE_COLORS[node.type] : "transparent",
                                    color: node.status === "explored" ? "#FFFDF8" : NODE_COLORS[node.type],
                                    border: `2px solid ${NODE_COLORS[node.type]}`,
                                  }}
                                  aria-hidden
                                >
                                  {NODE_GLYPH[node.type]}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[13.5px] font-semibold text-ink">{node.title}</span>
                                  <span className="block text-[11.5px] text-ink-faint">
                                    {NODE_TYPE_LABELS[node.type]} · {node.status === "explored" ? "已探索" : "未探索"}
                                  </span>
                                </span>
                                {node.status !== "explored" && (
                                  <button
                                    type="button"
                                    className="icon-btn shrink-0 !min-h-[40px] !min-w-[40px] text-forest"
                                    onClick={() => void handleToggleExplored(node)}
                                    aria-label={`标记「${node.title}」为已探索`}
                                    title="标记为已探索"
                                  >
                                    <Check size={18} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="icon-btn shrink-0 !min-h-[40px] !min-w-[40px]"
                                  onClick={() => {
                                    setSelectedNodeId(node.id);
                                    setConnectTargetId("");
                                  }}
                                  aria-label={`查看节点：${node.title}`}
                                >
                                  <Edit3 size={16} />
                                </button>
                              </div>
                            </li>
                          ))}
                      </ul>
                    )}
                  </section>
                </div>

                <aside className="flex min-w-0 flex-col gap-3">
                  {/* 项目奖励套装 */}
                  {project.rewardSetId && (
                    <section className="card card-pad" aria-label="项目奖励套装">
                      <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                        奖励套装
                        <span className="rounded-full bg-sage-soft px-2 py-0.5 text-[11.5px] font-medium text-forest-deep">
                          必得未拥有
                        </span>
                      </h3>
                      {rewardProgress ? (
                        <>
                          <div className="mt-2 flex items-center gap-2.5">
                            <img
                              src={getArtwork(rewardProgress.set.iconAssetKey)}
                              alt=""
                              className="h-11 w-11 shrink-0"
                              draggable={false}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[13.5px] font-semibold text-ink">{rewardProgress.set.name}</div>
                              <div className="text-[11.5px] text-ink-faint">
                                已收集 {rewardProgress.owned}/{rewardProgress.total}
                              </div>
                            </div>
                          </div>
                          <div
                            className="mt-2 h-2 overflow-hidden rounded-full bg-paper-deep"
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={rewardProgress.total}
                            aria-valuenow={rewardProgress.owned}
                          >
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${rewardProgress.total ? (rewardProgress.owned / rewardProgress.total) * 100 : 0}%`,
                                background: rewardProgress.set.accent,
                              }}
                            />
                          </div>
                          {rewardProgress.next ? (
                            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">
                              点亮下一个节点必得：<span className="font-semibold text-ink">{rewardProgress.next.name}</span>
                            </p>
                          ) : (
                            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">
                              这一套已经集齐啦，之后的节点只记录进度。
                            </p>
                          )}
                          <p className="mt-1 text-[11.5px] text-ink-faint">
                            长期项目奖励不会开重复：每点亮一个节点，按顺序发放套装里下一件未曾拥有的收藏品。点亮全部节点完成项目后还有一份通关礼：必定掉落至多 5 件高品质（珍贵/限定）未拥有收藏品，优先这个方向。
                          </p>
                        </>
                      ) : (
                        <p className="mt-2 text-[12.5px] text-ink-faint">读取中…</p>
                      )}
                    </section>
                  )}
                  {/* 状态操作 */}
                  <section className="card card-pad" aria-label="项目状态操作">
                    <h3 className="text-[15px] font-bold text-ink">项目状态</h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">
                      {project.status === "active" && "项目正在进行中。如果暂时想喘口气，可以暂停；完成一个阶段后可以归档。"}
                      {project.status === "paused" && "项目已暂停，所有节点与关联内容都保留着。想继续时随时重新开启。"}
                      {project.status === "archived" && "项目已归档。归档记录会成为一枚收藏，之后也可以重新开启。"}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {project.status === "active" && (
                        <Button variant="ghost" size="sm" onClick={() => void handlePause()}>
                          <Pause size={15} aria-hidden />
                          暂停项目
                        </Button>
                      )}
                      {(project.status === "active" || project.status === "paused") && (
                        <Button variant="terracotta" size="sm" onClick={() => void handleArchive()}>
                          <Archive size={15} aria-hidden />
                          归档项目
                        </Button>
                      )}
                      {project.status !== "active" && (
                        <Button variant="primary" size="sm" onClick={() => void handleReopen()}>
                          <Play size={15} aria-hidden />
                          重新开启
                        </Button>
                      )}
                    </div>
                    <div className="soft-divider my-3" />
                    <Button variant="danger-ghost" size="sm" onClick={() => void handleDeleteProject()}>
                      <Trash2 size={15} aria-hidden />
                      删除项目
                    </Button>
                  </section>

                  {/* 关联任务 */}
                  <section className="card card-pad" aria-label="关联的日常任务">
                    <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                      关联任务
                      <span className="rounded-full bg-paper-deep px-2 py-0.5 text-[11.5px] font-medium text-ink-soft">
                        {linkedTasks.length}
                      </span>
                    </h3>
                    {linkedLoading ? (
                      <p className="mt-2 text-[12.5px] text-ink-faint">读取中…</p>
                    ) : linkedTasks.length === 0 ? (
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">
                        还没有关联任务。在「日常」新建或编辑任务时，可以把任务关联到这个项目。
                      </p>
                    ) : (
                      <ul className="mt-2 flex flex-col gap-1.5">
                        {linkedTasks.slice(0, 6).map((task) => (
                          <li key={task.id}>
                            <Link
                              to="/daily"
                              className="flex min-h-[42px] items-center gap-2 rounded-2xl bg-paper/70 px-3 py-1.5 text-[13px] text-ink transition-colors hover:bg-sage-soft/70"
                            >
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  task.status === "completed" ? "bg-forest" : "bg-terracotta"
                                }`}
                                aria-hidden
                              />
                              <span className={`min-w-0 flex-1 truncate ${task.status === "completed" ? "text-ink-soft line-through" : ""}`}>
                                {task.title}
                              </span>
                              <span className="shrink-0 text-[11px] text-ink-faint">
                                {task.dueDate ? task.dueDate.slice(5) : "随时"}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                    {linkedTasks.length > 0 && (
                      <Link to="/daily" className="mt-2 inline-flex text-[12.5px] font-semibold text-forest-deep underline underline-offset-2">
                        去日常页查看全部
                      </Link>
                    )}
                  </section>

                  {/* 关联瞬间 */}
                  <section className="card card-pad" aria-label="关联的生活瞬间">
                    <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                      关联瞬间
                      <span className="rounded-full bg-paper-deep px-2 py-0.5 text-[11.5px] font-medium text-ink-soft">
                        {linkedMoments.length}
                      </span>
                    </h3>
                    {linkedLoading ? (
                      <p className="mt-2 text-[12.5px] text-ink-faint">读取中…</p>
                    ) : linkedMoments.length === 0 ? (
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-soft">
                        还没有关联的瞬间。记录生活时选择这个项目，经历就会留在地图旁边。
                      </p>
                    ) : (
                      <div className="mt-2 flex flex-col gap-1.5">
                        {linkedMoments.slice(0, 4).map((entry) => (
                          <Link
                            key={entry.moment.id}
                            to={`/moments/${entry.moment.id}`}
                            className="flex min-h-[42px] items-center gap-2 rounded-2xl bg-paper/70 px-3 py-1.5 transition-colors hover:bg-sage-soft/70"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-semibold text-ink">
                                {entry.moment.title || (entry.moment.content ?? "未命名瞬间").slice(0, 20)}
                              </span>
                              <span className="block text-[11px] text-ink-faint">
                                {entry.moment.createdAt.slice(0, 10)}
                              </span>
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </section>
                </aside>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 节点详情抽屉 */}
      <Drawer
        open={Boolean(selectedNode)}
        onClose={() => setSelectedNodeId(null)}
        title={selectedNode?.title ?? "节点详情"}
        subtitle={
          selectedNode
            ? `${NODE_TYPE_LABELS[selectedNode.type]} · ${selectedNode.status === "explored" ? "已探索" : "未探索"}`
            : undefined
        }
      >
        {selectedNode && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-1.5">
              <span
                className={`chip ${selectedNode.status === "explored" ? "chip-forest" : "chip-terracotta"}`}
              >
                {selectedNode.status === "explored" ? "已探索" : "尚未探索"}
              </span>
              <span className="chip chip-sage">{NODE_TYPE_LABELS[selectedNode.type]}</span>
              <span className="chip chip-outline">
                坐标 {Math.round(selectedNode.positionX)}, {Math.round(selectedNode.positionY)}
              </span>
            </div>

            {selectedNode.content ? (
              <p className="whitespace-pre-line break-words rounded-2xl bg-paper/70 p-3.5 text-[14px] leading-relaxed text-ink">
                {selectedNode.content}
              </p>
            ) : (
              <p className="rounded-2xl bg-paper/70 p-3.5 text-[13px] text-ink-faint">
                这个节点还没有记录内容，点击「编辑节点」写下一些想法吧。
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                variant={selectedNode.status === "explored" ? "ghost" : "primary"}
                size="sm"
                onClick={() => void handleToggleExplored(selectedNode)}
              >
                <Check size={15} aria-hidden />
                {selectedNode.status === "explored" ? "撤销探索标记" : "标记为已探索"}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => handleEditNode(selectedNode)}>
                <Edit3 size={15} aria-hidden />
                编辑节点
              </Button>
              <Button variant="danger-ghost" size="sm" onClick={() => void handleDeleteNode(selectedNode)}>
                <Trash2 size={15} aria-hidden />
                删除
              </Button>
            </div>

            <div className="soft-divider" />

            <section aria-label="节点连接">
              <h3 className="flex items-center gap-1.5 text-[14.5px] font-bold text-ink">
                <Link2 size={16} className="text-forest" aria-hidden />
                与它相连的节点
                <span className="rounded-full bg-paper-deep px-2 py-0.5 text-[11.5px] font-medium text-ink-soft">
                  {nodeLinks.length}
                </span>
              </h3>
              {nodeLinks.length === 0 ? (
                <p className="mt-1.5 text-[12.5px] text-ink-soft">
                  还没有连接。在下面选择一个节点，把它们连成一条探索路径。
                </p>
              ) : (
                <ul className="mt-2 flex flex-col gap-1.5">
                  {nodeLinks.map((link) => {
                    const otherId = link.sourceNodeId === selectedNode.id ? link.targetNodeId : link.sourceNodeId;
                    const other = nodeById.get(otherId);
                    if (!other) return null;
                    return (
                      <li
                        key={link.id}
                        className="flex items-center gap-2 rounded-2xl bg-paper/70 px-3 py-2"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ background: NODE_COLORS[other.type] }}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                          {other.title}
                        </span>
                        <button
                          type="button"
                          className="icon-btn !min-h-[38px] !min-w-[38px] hover:!bg-danger-soft hover:!text-danger"
                          onClick={() => void handleUnlink(link.id)}
                          aria-label={`断开与「${other.title}」的连接`}
                          title="断开连接"
                        >
                          <Unlink size={16} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {connectCandidates.length > 0 && (
                <div className="mt-3 flex gap-1.5">
                  <select
                    className="input min-w-0 flex-1"
                    value={connectTargetId}
                    onChange={(event) => setConnectTargetId(event.target.value)}
                    aria-label="选择要连接的节点"
                  >
                    <option value="">选择另一个节点…</option>
                    {connectCandidates.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.title}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={linking || !connectTargetId}
                    onClick={() => void handleConnect(selectedNode)}
                  >
                    {linking ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <Link2 size={15} aria-hidden />}
                    连接
                  </Button>
                </div>
              )}
            </section>

            <p className="text-[11.5px] text-ink-faint">
              小提示：在地图上直接拖动节点可以调整它的位置；松手后位置会立即保存。
            </p>
          </div>
        )}
      </Drawer>

      {project && (
        <>
          <NodeFormModal
            open={nodeFormOpen}
            onClose={() => {
              setNodeFormOpen(false);
              setEditingNode(null);
            }}
            node={editingNode}
            initialPosition={newPosition}
            projectId={project.id}
          />
          <ProjectFormModal
            open={projectFormOpen}
            onClose={() => setProjectFormOpen(false)}
            project={project}
          />
        </>
      )}
    </GamePage>
  );
}
