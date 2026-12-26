import { useUIStore } from "../../stores/useUIStore";
import { Button } from "./Button";
import { Modal } from "./Modal";

/** 全局二次确认弹窗：由 useUIStore.confirm() 驱动，避免各页面重复实现 */
export function ConfirmDialog() {
  const options = useUIStore((s) => s.confirmOptions);
  const resolve = useUIStore((s) => s.resolveConfirm);

  return (
    <Modal
      open={Boolean(options)}
      onClose={() => resolve(false)}
      title={options?.title ?? ""}
      size="sm"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={() => resolve(false)}>
            {options?.cancelLabel ?? "取消"}
          </Button>
          <Button
            variant={options?.danger ? "danger" : "primary"}
            size="sm"
            onClick={() => resolve(true)}
          >
            {options?.confirmLabel ?? "确定"}
          </Button>
        </>
      }
    >
      <p className="text-[14px] leading-relaxed text-ink-soft whitespace-pre-line pb-1">
        {options?.message}
      </p>
    </Modal>
  );
}
