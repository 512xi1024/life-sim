import type { CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { Camera } from "lucide-react";
import { Modal } from "../common/Modal";
import { Button } from "../common/Button";
import { EmptyState } from "../common/States";
import { FileImage } from "../common/FileImage";
import { useMomentStore } from "../../stores/useMomentStore";

/** 每张拍立得固定的小倾角，让照片墙看起来是随手挂上去的 */
const TILTS = [-2.4, 1.9, -1.1, 2.7, -3.1, 1.3];

function dayLabel(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/**
 * 照片墙：点击墙上挂着的照片，照片会「取下来」展示——
 * 用户上传的瞬间以拍立得样式一张张贴在软木板上。
 */
export function PhotoWallOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const entries = useMomentStore((s) => s.entries);
  const loaded = useMomentStore((s) => s.loaded);
  const withPhotos = entries.filter((entry) => entry.images.length > 0);

  const openMoment = (momentId: string) => {
    onClose();
    navigate(`/moments/${momentId}`);
  };

  return (
    <Modal open={open} onClose={onClose} title="照片墙" subtitle="生活里的瞬间，一张一张挂上来" size="xl">
      {!loaded && <p className="py-10 text-center text-[13px] text-ink-soft">正在冲洗照片…</p>}
      {loaded && withPhotos.length === 0 && (
        <EmptyState
          icon={<Camera size={22} />}
          title="照片墙还空着"
          description="去记录一个瞬间，照片就会自己挂上墙。"
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                onClose();
                navigate("/moments");
              }}
            >
              去记录此刻
            </Button>
          }
        />
      )}
      {loaded && withPhotos.length > 0 && (
        <div className="polaroid-wall">
          {withPhotos.map((entry, index) => (
            <button
              key={entry.moment.id}
              type="button"
              className="polaroid"
              style={{ "--tilt": `${TILTS[index % TILTS.length]}deg` } as CSSProperties}
              onClick={() => openMoment(entry.moment.id)}
            >
              <div className="polaroid-photo">
                <FileImage fileId={entry.images[0]?.fileId} alt={entry.moment.title?.trim() || "瞬间照片"} />
              </div>
              <div className="polaroid-caption">
                <span className="polaroid-title">{entry.moment.title?.trim() || "没有名字的瞬间"}</span>
                <span className="polaroid-date">{dayLabel(entry.moment.createdAt)}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}