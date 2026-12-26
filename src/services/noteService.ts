import { AppError } from "../domain/errors";
import { createId, nowIso } from "../domain/id";
import { createNoteSchema, parseWithSchema, updateNoteSchema } from "../domain/schemas";
import { getDb } from "../infra/db";
import type { Note } from "../types";

export interface CreateNoteInput {
  title?: string;
  content: string;
}

export interface UpdateNoteInput {
  title?: string;
  content?: string;
}

export const noteService = {
  async listNotes(): Promise<Note[]> {
    try {
      return await getDb().notes.orderBy("createdAt").reverse().toArray();
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "读取笔记失败", error);
    }
  },

  async getNote(id: string): Promise<Note | null> {
    const note = await getDb().notes.get(id);
    return note ?? null;
  },

  async createNote(data: CreateNoteInput): Promise<Note> {
    const input = parseWithSchema(createNoteSchema, data);
    const now = nowIso();
    const note: Note = {
      id: createId("note"),
      title: input.title,
      content: input.content,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await getDb().notes.add(note);
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "保存笔记失败", error);
    }
    return note;
  },

  async updateNote(id: string, data: UpdateNoteInput): Promise<Note> {
    const patch = parseWithSchema(updateNoteSchema, data);
    const existing = await getDb().notes.get(id);
    if (!existing) throw new AppError("NOT_FOUND", "笔记不存在或已被删除");
    const updated: Note = {
      ...existing,
      title: patch.title ?? existing.title,
      content: patch.content ?? existing.content,
      updatedAt: nowIso(),
    };
    try {
      await getDb().notes.put(updated);
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "更新笔记失败", error);
    }
    return updated;
  },

  async deleteNote(id: string): Promise<void> {
    const existing = await getDb().notes.get(id);
    if (!existing) throw new AppError("NOT_FOUND", "笔记不存在或已被删除");
    try {
      await getDb().notes.delete(id);
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "删除笔记失败", error);
    }
  },
};