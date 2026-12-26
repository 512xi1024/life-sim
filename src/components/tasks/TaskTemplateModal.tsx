import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { errorMessage } from "../../domain/errors";
import { useProjectStore } from "../../stores/useProjectStore";
import { useTaskStore } from "../../stores/useTaskStore";
import { toast } from "../../stores/useUIStore";
import { TASK_CATEGORIES, TASK_CATEGORY_LABELS, type TaskCategory, type TaskTemplate } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { RepeatFields } from "./RepeatFields";
import { defaultRepeatDraft, fromRepeatRule, toRepeatRule, type RepeatDraft } from "./repeatDraft";

interface TaskTemplateModalProps {
  open: boolean;
  onClose: () => void;
  template: TaskTemplate | null;
}

/** 编辑重复模板：影响未来未完成的实例，已完成的历史实例保持不变 */
export function TaskTemplateModal({ open, onClose, template }: TaskTemplateModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<TaskCategory>("life");
  const [projectId, setProjectId] = useState("");
  const [repeat, setRepeat] = useState<RepeatDraft>(defaultRepeatDraft);
  const [saving, setSaving] = useState(false);

  const projects = useProjectStore((s) => s.projects);
  const updateTemplate = useTaskStore((s) => s.updateTemplate);

  useEffect(() => {
    if (!open || !template) return;
    setTitle(template.title);
    setDescription(template.description ?? "");
    setCategory(template.category);
    setProjectId(template.projectId ?? "");
    setRepeat(fromRepeatRule(template.repeat));
    setSaving(false);
    if (useProjectStore.getState().projects.length === 0) {
      void useProjectStore.getState().loadProjects();
    }
  }, [open, template]);

  const handleSubmit = async () => {
    if (!template) return;
    if (!title.trim()) {
      toast.error("请填写任务标题");
      return;
    }
    if (repeat.frequency === "weekly" && repeat.weekdays.length === 0) {
      toast.error("每周重复至少选择一天");
      return;
    }
    setSaving(true);
    try {
      await updateTemplate(template.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        projectId: projectId || undefined,
        repeat: toRepeatRule(repeat),
      });
      toast.success("重复规则已更新，未来未完成的实例已同步");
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
      title="编辑重复任务"
      subtitle={
        template
          ? `模板开始于 ${template.startDate}。修改只同步到未来尚未完成的实例，已完成的实例与历史记录保持原样。`
          : undefined
      }
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button variant="primary" size="sm" onClick={() => void handleSubmit()} disabled={saving}>
            {saving && <LoaderCircle size={15} className="animate-spin" aria-hidden />}
            保存并同步未来实例
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 pt-1">
        <div>
          <label className="field-label" htmlFor="tpl-title">
            任务标题 *
          </label>
          <input
            id="tpl-title"
            className="input"
            value={title}
            maxLength={80}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="tpl-desc">
            描述（可选）
          </label>
          <textarea
            id="tpl-desc"
            className="input !min-h-[64px]"
            value={description}
            maxLength={1000}
            rows={2}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div className="form-grid">
          <div>
            <label className="field-label" htmlFor="tpl-category">
              分类
            </label>
            <select
              id="tpl-category"
              className="input"
              value={category}
              onChange={(event) => setCategory(event.target.value as TaskCategory)}
            >
              {TASK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {TASK_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="tpl-project">
              关联长期项目
            </label>
            <select
              id="tpl-project"
              className="input"
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
            >
              <option value="">不关联项目</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title}
                </option>
              ))}
            </select>
          </div>
        </div>
        <RepeatFields value={repeat} onChange={setRepeat} />
      </div>
    </Modal>
  );
}
