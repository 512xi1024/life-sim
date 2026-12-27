import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileArchive,
  HardDrive,
  Info,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
  Upload,
  Volume2,
  Wind,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { APP_NAME, APP_VERSION, DATA_MODE } from "../config";
import { formatDateTimeLabel } from "../domain/date";
import { errorMessage } from "../domain/errors";
import {
  backupFileName,
  downloadBlob,
  exportBackupBlob,
  importBackup,
  inspectBackup,
  type BackupSummary,
} from "../services/exportService";
import { useCollectionStore } from "../stores/useCollectionStore";
import { useFriendStore } from "../stores/useFriendStore";
import { useMomentStore } from "../stores/useMomentStore";
import { useProjectStore } from "../stores/useProjectStore";
import { useRoomStore } from "../stores/useRoomStore";
import { useTaskStore } from "../stores/useTaskStore";
import { toast } from "../stores/useUIStore";
import { useUserStore } from "../stores/useUserStore";
import { DB_VERSION } from "../types";
import { Button } from "../components/common/Button";
import { Modal } from "../components/common/Modal";
import { GamePage } from "../components/layout/GamePage";

const TABLE_LABELS: Array<[string, string]> = [
  ["tasks", "日常任务"],
  ["taskLogs", "完成历史"],
  ["taskTemplates", "重复模板"],
  ["projects", "长期项目"],
  ["projectNodes", "项目节点"],
  ["moments", "生活瞬间"],
  ["momentImages", "瞬间图片关联"],
  ["tags", "标签"],
  ["collectibleTemplates", "收藏品模板"],
  ["userCollectibles", "已获得收藏品"],
  ["unlockRules", "解锁规则"],
  ["roomItems", "房间摆放"],
  ["friends", "好友"],
  ["messages", "好友留言"],
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function SummaryView({ summary, compact = false }: { summary: BackupSummary; compact?: boolean }) {
  const rows = TABLE_LABELS.filter(([key]) => summary.counts[key] !== undefined);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 text-[12.5px]">
        <div className="rounded-2xl bg-paper/70 px-3 py-2">
          <div className="text-[11px] text-ink-faint">导出时间</div>
          <div className="font-semibold text-ink">{formatDateTimeLabel(summary.exportedAt)}</div>
        </div>
        <div className="rounded-2xl bg-paper/70 px-3 py-2">
          <div className="text-[11px] text-ink-faint">应用 / 数据库版本</div>
          <div className="font-semibold text-ink">
            v{summary.appVersion} / DB v{summary.dbVersion}
          </div>
        </div>
        <div className="rounded-2xl bg-paper/70 px-3 py-2">
          <div className="text-[11px] text-ink-faint">图片文件</div>
          <div className="font-semibold text-ink">
            {summary.fileCount} 个 · {formatBytes(summary.totalFileBytes)}
          </div>
        </div>
        <div className="rounded-2xl bg-paper/70 px-3 py-2">
          <div className="text-[11px] text-ink-faint">包含数据表</div>
          <div className="font-semibold text-ink">{rows.length} 张业务表</div>
        </div>
      </div>

      <div className={`grid gap-1.5 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"}`}>
        {rows.map(([key, label]) => (
          <div
            key={key}
            className="flex min-h-[38px] items-center justify-between gap-2 rounded-xl bg-paper/60 px-2.5 py-1 text-[12.5px]"
          >
            <span className="truncate text-ink-soft">{label}</span>
            <span className="shrink-0 font-semibold text-ink">{summary.counts[key]}</span>
          </div>
        ))}
      </div>

      {summary.warnings.length > 0 && (
        <div className="rounded-2xl bg-[#f7efd9] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#7a5d1c]">
          <div className="mb-1 flex items-center gap-1.5 font-semibold">
            <AlertTriangle size={14} aria-hidden />
            备份预览提示（{summary.warnings.length}）
          </div>
          <ul className="list-inside list-disc space-y-0.5">
            {summary.warnings.slice(0, 6).map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function SettingsPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [lastExport, setLastExport] = useState<{ fileName: string; summary: BackupSummary; at: string } | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<BackupSummary | null>(null);
  const [importConfirmed, setImportConfirmed] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [reduceBusy, setReduceBusy] = useState(false);
  const [soundBusy, setSoundBusy] = useState(false);

  const reduceMotion = useUserStore((s) => s.reduceMotion);
  const soundEnabled = useUserStore((s) => s.soundEnabled);
  const profile = useUserStore((s) => s.profile);
  const stats = useUserStore((s) => s.stats);

  async function refreshAllStores(): Promise<void> {
    await Promise.allSettled([
      useUserStore.getState().init(),
      useUserStore.getState().loadStats(),
      useTaskStore.getState().loadAll(),
      useProjectStore.getState().loadProjects(),
      useMomentStore.getState().load({}),
      useCollectionStore.getState().load(),
      useRoomStore.getState().load(),
      useFriendStore.getState().loadFriends(),
    ]);
    useProjectStore.getState().clearCurrent();
  }

  useEffect(() => {
    void useUserStore.getState().loadProfile();
    if (!useUserStore.getState().stats) {
      void useUserStore.getState().loadStats().catch(() => undefined);
    }
    if (useProjectStore.getState().projects.length === 0) {
      void useProjectStore.getState().loadProjects();
    }
  }, []);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await exportBackupBlob();
      // 先读取一次大小/摘要展示，再触发下载
      const summary = await inspectBackup(blob);
      const fileName = backupFileName();
      downloadBlob(blob, fileName);
      setLastExport({ fileName, summary, at: new Date().toISOString() });
      toast.success(`备份已生成：${fileName}（${formatBytes(blob.size)}）`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(false);
    }
  };

  const handlePickFile = async (file: File | undefined) => {
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file) return;
    setInspecting(true);
    setImportError(null);
    try {
      const summary = await inspectBackup(file);
      setPendingFile(file);
      setPreview(summary);
      setImportConfirmed(false);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setInspecting(false);
    }
  };

  const closeImportModal = () => {
    if (importing) return;
    setPendingFile(null);
    setPreview(null);
    setImportConfirmed(false);
    setImportError(null);
  };

  const handleImport = async () => {
    if (!pendingFile || !preview || !importConfirmed) return;
    setImporting(true);
    setImportError(null);
    try {
      const summary = await importBackup(pendingFile);
      // 导入会整体替换数据，重新加载所有 Store
      await refreshAllStores();
      setPendingFile(null);
      setPreview(null);
      setImportConfirmed(false);
      toast.success(`备份导入成功：恢复了 ${summary.counts.tasks ?? 0} 个任务、${summary.counts.moments ?? 0} 条生活瞬间`);
    } catch (error) {
      setImportError(errorMessage(error));
    } finally {
      setImporting(false);
    }
  };

  const handleToggleReduceMotion = async () => {
    if (reduceBusy) return;
    setReduceBusy(true);
    try {
      const next = !reduceMotion;
      await useUserStore.getState().setReduceMotion(next);
      toast.info(next ? "已开启减少动效" : "已恢复默认动效");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setReduceBusy(false);
    }
  };

  const handleToggleSound = async () => {
    if (soundBusy) return;
    setSoundBusy(true);
    try {
      const next = !soundEnabled;
      await useUserStore.getState().setSoundEnabled(next);
      toast.info(next ? "已开启音效" : "已关闭音效");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSoundBusy(false);
    }
  };

  return (
    <GamePage
      tone="#cfdcea"
      icon="/ui/home/settings.svg"
      title="设置与备份"
      subtitle="数据都藏在这台设备里，记得常来备份呀～"
    >
      <div className="qp-scroll gp-scroll">
        <div className="gp-inner">
          <div className="grid gap-3 lg:grid-cols-2">
            {/* 导出 */}
            <section className="card card-pad flex flex-col" aria-label="导出备份">
              <div className="flex items-center gap-2.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sage-soft text-forest-deep">
                  <Download size={21} aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-[16px] font-bold text-ink">导出备份</h2>
                  <p className="text-[12px] text-ink-soft">打包为一个 ZIP 文件下载到本机</p>
                </div>
              </div>
              <p className="mt-2.5 text-[13px] leading-relaxed text-ink-soft">会把小屋和图片一起装进 ZIP，只存在你的电脑里哦～</p>
              <div className="mt-3.5">
                <Button variant="primary" onClick={() => void handleExport()} disabled={exporting}>
                  {exporting ? <LoaderCircle size={17} className="animate-spin" aria-hidden /> : <FileArchive size={17} aria-hidden />}
                  {exporting ? "正在打包…" : "导出 ZIP 备份"}
                </Button>
              </div>
              {lastExport && (
                <div className="mt-3 rounded-2xl border border-sage/40 bg-sage-soft/40 p-3">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-forest-deep">
                    <CheckCircle2 size={14} aria-hidden />
                    最近一次导出：{lastExport.fileName}
                  </div>
                  <div className="mt-1 text-[11.5px] text-ink-soft">
                    {formatDateTimeLabel(lastExport.at)} · 已交给浏览器下载，请确认文件在下载目录中
                  </div>
                  <div className="mt-2">
                    <SummaryView summary={lastExport.summary} compact />
                  </div>
                </div>
              )}
            </section>

            {/* 导入 */}
            <section className="card card-pad flex flex-col" aria-label="导入备份">
              <div className="flex items-center gap-2.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-terracotta-soft text-[#8f5e43]">
                  <Upload size={21} aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-[16px] font-bold text-ink">导入备份</h2>
                  <p className="text-[12px] text-ink-soft">先检查内容，确认后再整体覆盖</p>
                </div>
              </div>
              <p className="mt-2.5 text-[13px] leading-relaxed text-ink-soft">先看看备份里有什么，确认好了再换掉现在的小屋～</p>
              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  id="backup-file-input"
                  type="file"
                  accept=".zip,application/zip"
                  className="hidden"
                  onChange={(event) => void handlePickFile(event.target.files?.[0])}
                  aria-label="选择备份 ZIP 文件"
                />
                <Button
                  variant="terracotta"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={inspecting || importing}
                >
                  {inspecting ? <LoaderCircle size={17} className="animate-spin" aria-hidden /> : <Upload size={17} aria-hidden />}
                  {inspecting ? "正在检查备份…" : "选择备份文件"}
                </Button>
              </div>
              <div className="mt-3 rounded-2xl bg-[#f7efd9] px-3 py-2 text-[12px] leading-relaxed text-[#7a5d1c]">
                <span className="font-semibold">注意：</span>
                导入会换掉现在的小屋哦，先导出一份旧备份更安心～
              </div>
            </section>
          </div>

          {/* 体验 */}
          <section className="card card-pad mt-3" aria-label="体验设置">
            <h2 className="flex items-center gap-1.5 text-[16px] font-bold text-ink">
              <Wind size={17} className="text-forest" aria-hidden />
              体验
            </h2>
            <div className="mt-3 flex items-center gap-3 rounded-2xl bg-paper/60 p-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
                  <Volume2 size={15} className="text-forest" aria-hidden />
                  音效
                </div>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-soft">点家具、完成任务、摆放和解锁时的小提示音～</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={soundEnabled}
                aria-label="音效"
                disabled={soundBusy}
                onClick={() => void handleToggleSound()}
                className={`cozy-switch relative h-8 w-[58px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-60 ${
                  soundEnabled ? "bg-forest" : "bg-ink-faint/45"
                }`}
              >
                <motion.span
                  layout
                  transition={{ type: "spring", stiffness: 480, damping: 32 }}
                  className={`absolute top-1 flex h-6 w-6 items-center justify-center rounded-full bg-cream text-forest shadow ${
                    soundEnabled ? "left-[28px]" : "left-1"
                  }`}
                >
                  {soundEnabled && <CheckCircle2 size={13} aria-hidden />}
                </motion.span>
              </button>
            </div>
            <div className="mt-2 flex items-center gap-3 rounded-2xl bg-paper/60 p-3">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold text-ink">减少动效</div>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-soft">关掉弹窗和房间的小动画，清静一点～</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={reduceMotion}
                aria-label="减少动效"
                disabled={reduceBusy}
                onClick={() => void handleToggleReduceMotion()}
                className={`cozy-switch relative h-8 w-[58px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-60 ${
                  reduceMotion ? "bg-forest" : "bg-ink-faint/45"
                }`}
              >
                <motion.span
                  layout
                  transition={{ type: "spring", stiffness: 480, damping: 32 }}
                  className={`absolute top-1 flex h-6 w-6 items-center justify-center rounded-full bg-cream text-forest shadow ${
                    reduceMotion ? "left-[28px]" : "left-1"
                  }`}
                >
                  {reduceMotion && <CheckCircle2 size={13} aria-hidden />}
                </motion.span>
              </button>
            </div>
          </section>

          {/* 数据与隐私 */}
          <section className="card card-pad mt-3" aria-label="数据与隐私">
            <h2 className="flex items-center gap-1.5 text-[16px] font-bold text-ink">
              <ShieldCheck size={17} className="text-forest" aria-hidden />
              本地数据与隐私
            </h2>
            <div className="mt-2.5 grid grid-cols-2 gap-2 text-[12.5px] sm:grid-cols-4">
              <div className="rounded-2xl bg-paper/70 px-3 py-2.5">
                <div className="flex items-center gap-1 text-[11px] text-ink-faint">
                  <Database size={12} aria-hidden /> 存储方式
                </div>
                <div className="mt-0.5 font-semibold text-ink">浏览器 IndexedDB</div>
              </div>
              <div className="rounded-2xl bg-paper/70 px-3 py-2.5">
                <div className="flex items-center gap-1 text-[11px] text-ink-faint">
                  <HardDrive size={12} aria-hidden /> 数据模式
                </div>
                <div className="mt-0.5 font-semibold text-ink">{DATA_MODE} · 无后端</div>
              </div>
              <div className="rounded-2xl bg-paper/70 px-3 py-2.5">
                <div className="flex items-center gap-1 text-[11px] text-ink-faint">
                  <Info size={12} aria-hidden /> 应用版本
                </div>
                <div className="mt-0.5 font-semibold text-ink">
                  {APP_NAME} v{APP_VERSION} · DB v{DB_VERSION}
                </div>
              </div>
              <div className="rounded-2xl bg-paper/70 px-3 py-2.5">
                <div className="flex items-center gap-1 text-[11px] text-ink-faint">
                  <Sparkles size={12} aria-hidden /> 当前档案
                </div>
                <div className="mt-0.5 truncate font-semibold text-ink">{profile?.nickname ?? "—"}</div>
              </div>
            </div>
            <p className="mt-2.5 text-[12px] leading-relaxed text-ink-soft">
              数据都待在这台设备的浏览器里，不会同步也不会外传哦～换设备前记得备份呀！
            </p>
            {stats && (
              <p className="mt-1.5 text-[12px] text-ink-faint">
                当前本地存档：{stats.tasksCompleted} 次任务完成记录 · {stats.moments} 条生活瞬间 · {stats.projectsTotal} 个长期项目 ·{" "}
                {stats.collectiblesOwned}/{stats.templatesTotal} 件收藏。
              </p>
            )}
          </section>
        </div>
      </div>

      {/* 导入预览与确认 */}
      <Modal
        open={Boolean(preview && pendingFile)}
        onClose={closeImportModal}
        title="确认导入这份备份？"
        subtitle={
          pendingFile
            ? `${pendingFile.name} · ${formatBytes(pendingFile.size)}`
            : undefined
        }
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={closeImportModal} disabled={importing}>
              取消
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={!importConfirmed || importing}
              onClick={() => void handleImport()}
            >
              {importing && <LoaderCircle size={15} className="animate-spin" aria-hidden />}
              {importing ? "正在导入…" : "覆盖并导入"}
            </Button>
          </>
        }
      >
        {preview && pendingFile && (
          <div className="flex flex-col gap-3 pb-1">
            <div className="rounded-2xl bg-danger-soft px-3.5 py-3 text-[13px] leading-relaxed text-[#8b3f30]">
              <div className="flex items-start gap-2">
                <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden />
                <div>
                  <div className="font-semibold">导入会整体覆盖当前设备上的全部本地数据</div>
                  <div className="mt-0.5 text-[12.5px] opacity-90">
                    任务、瞬间、项目、收藏、房间和好友留言都会被这份备份替换哦～
                  </div>
                </div>
              </div>
            </div>

            <SummaryView summary={preview} />

            {importError && (
              <div className="rounded-2xl bg-danger-soft px-3.5 py-2.5 text-[13px] leading-relaxed text-[#8b3f30]" role="alert">
                导入失败：{importError}
                <div className="mt-1 text-[12px] opacity-85">原来的数据没事哦，可以再选一次文件试试～</div>
              </div>
            )}

            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-ink/10 bg-paper/60 px-3.5 py-3">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#6C7864]"
                checked={importConfirmed}
                onChange={(event) => setImportConfirmed(event.target.checked)}
                disabled={importing}
              />
              <span className="text-[13px] leading-relaxed text-ink">我知道会换掉现在的小屋，导入吧！</span>
            </label>
          </div>
        )}
      </Modal>
    </GamePage>
  );
}
