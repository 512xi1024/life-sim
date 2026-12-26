import { create } from "zustand";
import { errorMessage } from "../domain/errors";
import {
  taskService,
  type CreateTaskInput,
  type UpdateTaskInput,
  type UpdateTaskTemplateInput,
} from "../services/taskService";
import type { Task, TaskTemplate } from "../types";

interface TaskState {
  tasks: Task[];
  templates: TaskTemplate[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
  /** 全量加载（不传日期） */
  loadAll: () => Promise<void>;
  /** 加载某一天：按重复规则补齐实例并合并进 store */
  loadForDate: (date: string) => Promise<void>;
  refresh: () => Promise<void>;
  createTask: (input: CreateTaskInput) => Promise<Task>;
  updateTask: (id: string, input: UpdateTaskInput) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  completeTask: (id: string) => Promise<void>;
  reopenTask: (id: string) => Promise<void>;
  updateTemplate: (id: string, input: UpdateTaskTemplateInput) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;
}

function mergeTasks(current: Task[], incoming: Task[]): Task[] {
  const map = new Map(current.map((t) => [t.id, t]));
  for (const task of incoming) map.set(task.id, task);
  return Array.from(map.values());
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  templates: [],
  loading: false,
  loaded: false,
  error: null,

  loadAll: async () => {
    set({ loading: true, error: null });
    try {
      const [tasks, templates] = await Promise.all([
        taskService.getTasks(),
        taskService.getTemplates(),
      ]);
      set({ tasks, templates, loading: false, loaded: true });
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
    }
  },

  loadForDate: async (date) => {
    if (!get().loaded) set({ loading: true, error: null });
    try {
      const [dayTasks, templates] = await Promise.all([
        taskService.getTasks(date),
        get().templates.length ? Promise.resolve(get().templates) : taskService.getTemplates(),
      ]);
      set((state) => {
        // 保留其他日期与无日期任务；当天任务以最新查询结果为准
        const others = state.tasks.filter((t) => t.dueDate !== date);
        const merged = mergeTasks(others, dayTasks);
        return { tasks: merged, templates, loading: false, loaded: true, error: null };
      });
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
      throw error;
    }
  },

  refresh: async () => {
    try {
      const [tasks, templates] = await Promise.all([
        taskService.getTasks(),
        taskService.getTemplates(),
      ]);
      set({ tasks, templates, loaded: true, error: null });
    } catch (error) {
      set({ error: errorMessage(error) });
      throw error;
    }
  },

  createTask: async (input) => {
    const task = await taskService.createTask(input);
    await get().refresh();
    return task;
  },

  updateTask: async (id, input) => {
    await taskService.updateTask(id, input);
    await get().refresh();
  },

  deleteTask: async (id) => {
    await taskService.deleteTask(id);
    await get().refresh();
  },

  completeTask: async (id) => {
    await taskService.completeTask(id);
    await get().refresh();
  },

  reopenTask: async (id) => {
    await taskService.reopenTask(id);
    await get().refresh();
  },

  updateTemplate: async (id, input) => {
    await taskService.updateTemplate(id, input);
    await get().refresh();
  },

  deleteTemplate: async (id) => {
    await taskService.deleteTemplate(id);
    await get().refresh();
  },
}));
