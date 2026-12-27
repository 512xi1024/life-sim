import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { GamePage } from "../components/layout/GamePage";
import { getRewardSet, REWARD_SETS } from "../domain/rewardSets";
import { errorMessage } from "../domain/errors";
import { projectService } from "../services/projectService";
import { sound } from "../services/soundService";
import { toast } from "../stores/useUIStore";
import { useProjectStore } from "../stores/useProjectStore";
import {
  PROJECT_STATUS_LABELS,
  type Project,
  type ProjectStatus,
} from "../types";
import { cx } from "../utils/cx";

const SET_LABELS: Record<string, string> = {
  set_birds: "鸟类组",
  set_flowers: "花卉组",
  set_stars: "星光组",
  set_cards: "时光卡",
};

const MAP_SLOTS = [
  { left: "5.2%", top: "19.5%", pin: "bird", accent: "#a45331", on: "#e58c55" },
  { left: "5%", top: "76.8%", pin: "book", accent: "#20795e", on: "#39a684" },
  { left: "65.5%", top: "73.8%", pin: "cook", accent: "#765846", on: "#c7ad8d" },
  { left: "38%", top: "42%", pin: "book", accent: "#20795e", on: "#39a684" },
  { left: "68%", top: "14%", pin: "bird", accent: "#a45331", on: "#e58c55" },
  { left: "36%", top: "72%", pin: "cook", accent: "#765846", on: "#c7ad8d" },
];

const PIN_IMAGES: Record<string, string> = {
  bird: "/ui/projects-pin-bird.webp",
  book: "/ui/projects-pin-book.webp",
  cook: "/ui/projects-pin-cook.webp",
};

function ProjectMapCard({
  project,
  index,
  total,
  explored,
  onOpen,
}: {
  project: Project;
  index: number;
  total: number;
  explored: number;
  onOpen: () => void;
}) {
  const slot = MAP_SLOTS[index % MAP_SLOTS.length];
  const segCount = Math.min(Math.max(total, 6), 20);
  const onCount = total > 0 ? Math.round((explored / total) * segCount) : 0;
  const setId = project.rewardSetId;
  const rewardSet = getRewardSet(setId);
  const idle = project.status !== "active";
  return (
    <button
      type="button"
      className="pj-map-card"
      style={
        {
          left: slot.left,
          top: `${index >= MAP_SLOTS.length ? 95 + (index - MAP_SLOTS.length) * 18 : parseFloat(slot.top)}%`,
          "--pj-accent": slot.accent,
          "--pj-on": slot.on,
        } as React.CSSProperties
      }
      onClick={onOpen}
      aria-label={`打开项目：${project.title}`}
    >
      <span className="pj-map-pin" aria-hidden>
        <img src={PIN_IMAGES[slot.pin]} alt="" draggable={false} />
      </span>
      <span className="pj-map-top">
        <span className="pj-map-title">{project.title}</span>
        <span className="pj-map-count">
          {total > 0 ? `${explored} / ${total}` : "0 / 0"}
        </span>
      </span>
      <span className="pj-segs" aria-hidden>
        {Array.from({ length: segCount }).map((_, i) => (
          <span key={i} className={cx("pj-seg", i < onCount && "is-on")} />
        ))}
      </span>
      <span className="pj-map-meta">
        <span className={cx("pj-map-status", idle && "is-idle")}>
          {PROJECT_STATUS_LABELS[project.status as ProjectStatus]}
        </span>
        <span className="pj-map-set">
          {setId ? (SET_LABELS[setId] ?? rewardSet?.name ?? "奖励套装") : "无套装"}
        </span>
        <span className="pj-map-more">项目详情 ›</span>
      </span>
    </button>
  );
}

/** 长期项目（Figma「长期项目」）：溪谷探索地图，点「新建项目」才展开右侧新建面板。 */
export function ProjectsPage() {
  const navigate = useNavigate();
  const titleRef = useRef<HTMLInputElement>(null);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [milestones, setMilestones] = useState("");
  const [setId, setSetId] = useState("set_birds");
  const [saving, setSaving] = useState(false);
  const [counts, setCounts] = useState<Record<string, { total: number; explored: number }>>({});

  const projects = useProjectStore((s) => s.projects);
  const loading = useProjectStore((s) => s.loading);
  const error = useProjectStore((s) => s.error);

  useEffect(() => {
    void useProjectStore.getState().loadProjects();
  }, []);

  useEffect(() => {
    if (!creating) return;
    const frame = window.requestAnimationFrame(() => titleRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [creating]);

  useEffect(() => {
    let cancelled = false;
    const loadCounts = async () => {
      const pairs = await Promise.all(
        projects.map(async (project) => {
          try {
            const nodes = await projectService.getNodes(project.id);
            return [
              project.id,
              {
                total: nodes.length,
                explored: nodes.filter((n) => n.status === "explored").length,
              },
            ] as const;
          } catch {
            return [project.id, { total: 0, explored: 0 }] as const;
          }
        }),
      );
      if (!cancelled) setCounts(Object.fromEntries(pairs));
    };
    if (projects.length) void loadCounts();
    return () => {
      cancelled = true;
    };
  }, [projects]);

  const sorted = useMemo(
    () =>
      [...projects].sort((a, b) => {
        const rank = (status: ProjectStatus) => (status === "active" ? 0 : status === "paused" ? 1 : 2);
        return rank(a.status) - rank(b.status) || b.updatedAt.localeCompare(a.updatedAt);
      }),
    [projects],
  );

  const handleCreate = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      toast.error("先给项目起个名字吧");
      titleRef.current?.focus();
      return;
    }
    const milestoneCount = Math.min(Math.max(Number.parseInt(milestones, 10) || 0, 0), 12);
    setSaving(true);
    try {
      const project = await useProjectStore.getState().createProject({
        title: trimmed,
        description: goal.trim() || undefined,
        cover: "hill",
        themeColor: "#A8B99D",
        rewardSetId: setId || undefined,
      });
      for (let i = 0; i < milestoneCount; i += 1) {
        await useProjectStore.getState().createNode({
          projectId: project.id,
          title: `里程碑 ${i + 1}`,
          type: "start",
          positionX: 260 + (i % 4) * 360,
          positionY: 240 + Math.floor(i / 4) * 240,
        });
      }
      setTitle("");
      setGoal("");
      setMilestones("");
      setCreating(false);
      sound.play("unlock");
      toast.success(`「${trimmed}」已经铺在地图上啦`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <GamePage
      tone="#f9d9aa"
      icon="/ui/home/projects.webp"
      title="长期项目"
      subtitle={`把想长期做的事铺成一张地图 · ${projects.length} 个项目`}
      actions={
        <button
          type="button"
          className={cx("qp-btn primary pj-new-btn", creating && "is-open")}
          aria-expanded={creating}
          aria-controls="pj-create-form"
          onClick={() => {
            setCreating((open) => !open);
            sound.play("click");
          }}
        >
          {creating ? "收起新建" : "＋ 新建项目"}
        </button>
      }
    >
      <div className={cx("pj-layout", creating && "is-open")}>
        <div className="pj-map">
          {loading && projects.length === 0 && (
            <div className="pj-map-empty">正在展开你的地图…</div>
          )}
          {!loading && error && projects.length === 0 && (
            <div className="pj-map-empty">
              {error}
              <button
                type="button"
                className="qp-btn ghost small"
                onClick={() => void useProjectStore.getState().loadProjects()}
              >
                再试一次
              </button>
            </div>
          )}
          {!loading && !error && sorted.length === 0 && (
            <div className="pj-map-empty">
              地图还是空的，点右上角「＋ 新建项目」创建第一个长期项目吧。
            </div>
          )}
          {sorted.map((project, index) => (
            <ProjectMapCard
              key={project.id}
              project={project}
              index={index}
              total={counts[project.id]?.total ?? 0}
              explored={counts[project.id]?.explored ?? 0}
              onOpen={() => {
                sound.play("open");
                navigate(`/projects/${project.id}`);
              }}
            />
          ))}
        </div>

        {creating ? (
        <form
          id="pj-create-form"
          className="pj-form"
          onSubmit={(event) => {
            event.preventDefault();
            void handleCreate();
          }}
        >
          <div className="pj-form-head">
            <h2>新建项目</h2>
            <button
              type="button"
              className="pj-form-close"
              aria-label="关闭新建项目"
              onClick={() => {
                setCreating(false);
                sound.play("click");
              }}
            >
              <X size={20} strokeWidth={2.6} aria-hidden />
            </button>
          </div>
          <div className="pj-field">
            <label htmlFor="pj-title">名称</label>
            <input
              id="pj-title"
              ref={titleRef}
              className="qp-input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="输入项目名称"
              maxLength={60}
            />
          </div>
          <div className="pj-field">
            <label htmlFor="pj-goal">目标</label>
            <input
              id="pj-goal"
              className="qp-input"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="设置目标数量"
              maxLength={200}
            />
          </div>
          <div className="pj-field">
            <label htmlFor="pj-milestones">里程碑</label>
            <input
              id="pj-milestones"
              className="qp-input"
              type="number"
              min={0}
              max={12}
              value={milestones}
              onChange={(event) => setMilestones(event.target.value)}
              placeholder="添加阶段目标（数量）"
            />
          </div>
          <div className="pj-field-line">
            <span className="pj-field-label">奖励套装</span>
            <div className="pj-set-pills">
              {REWARD_SETS.map((set) => (
                <button
                  key={set.id}
                  type="button"
                  className={cx("pj-set-btn", setId === set.id && "is-active")}
                  onClick={() => {
                    setSetId(set.id);
                    sound.play("click");
                  }}
                >
                  {SET_LABELS[set.id] ?? set.name}
                </button>
              ))}
              <button
                type="button"
                className={cx("pj-set-btn", setId === "" && "is-active")}
                onClick={() => {
                  setSetId("");
                  sound.play("click");
                }}
              >
                不绑套装
              </button>
            </div>
          </div>
          <p className="pj-form-note">
            套装决定收藏模板和掉落池。长期项目每点亮一个里程碑节点，
            必定获得套装内下一件尚未拥有的收藏品。
          </p>
          <button type="submit" className="pj-form-submit" disabled={saving}>
            {saving ? "正在建造中…" : "＋ 创建项目"}
          </button>
        </form>
        ) : null}
      </div>
    </GamePage>
  );
}
