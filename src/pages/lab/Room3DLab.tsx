import { useRef, useState } from "react";
import Room3DStage, {
  ROOM3D_FURNITURE_LABEL,
  standOff,
  type Room3DFurniture,
  type Room3DSlot,
  type WalkApi,
} from "../../components/room3d/Room3DStage";
import { sound } from "../../services/soundService";
import { toast } from "../../stores/useUIStore";

/**
 * 3D 房间实验页（不属于正式功能）。
 *
 * 房间本体在 `components/room3d/Room3DStage.tsx`，首页的「3D 房间」开关用的是同一个组件。
 * 这一页只负责验证与演示：把画布里的每个可点物体都列成画布外的等价按钮，并统计触发次数。
 */
export default function Room3DLab() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [furniture, setFurniture] = useState<Room3DFurniture[]>([]);
  const [slots, setSlots] = useState<Room3DSlot[]>([]);
  const api = useRef<WalkApi | null>(null);

  const bump = (key: string) => setCounts((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));

  const handleFurniture = (name: string) => {
    sound.play("open");
    bump(name);
    toast.info(`3D：走到了${ROOM3D_FURNITURE_LABEL[name] ?? name}（正式版会在这里打开对应功能）`);
  };
  const handleSlot = (slotId: string) => {
    sound.play("place");
    bump(slotId);
    toast.info(`3D：走到了展示位 ${slotId}（正式版会打开摆放弹窗）`);
  };

  const goFurniture = (item: Room3DFurniture) => {
    const walk = api.current;
    if (!walk) return;
    const dx = walk.position.x - item.x;
    const dz = walk.position.z - item.z;
    const distance = Math.hypot(dx, dz) || 1;
    const gap = standOff(item.radius);
    walk.walkTo(item.x + (dx / distance) * gap, item.z + (dz / distance) * gap, () => handleFurniture(item.name));
  };
  const goSlot = (item: Room3DSlot) => {
    const walk = api.current;
    if (!walk) return;
    const dx = walk.position.x - item.x;
    const dz = walk.position.z - item.z;
    const distance = Math.hypot(dx, dz) || 1;
    const gap = standOff(0.2);
    walk.walkTo(item.x + (dx / distance) * gap, item.z + (dz / distance) * gap, () => handleSlot(item.id));
  };

  return (
    <div className="flex h-full flex-col">
      <header className="page-header">
        <div className="min-w-0 flex-1">
          <h1 className="page-header-title">3D 房间实验（M1）</h1>
          <p className="page-header-subtitle">
            Blender 脚本生成的 GLB 房间 · 可以走进去 · 点家具或展示位会自动走到跟前并转过去
          </p>
        </div>
      </header>

      <div className="page-scroll scroll-area">
        <div className="page-container flex flex-col gap-3">
          <div className="card overflow-hidden p-2">
            <div className="lab-stage">
              <Room3DStage
                showSlots
                showJoystick
                onFurniture={handleFurniture}
                onSlot={handleSlot}
                onReady={(info, walk) => {
                  api.current = walk;
                  setFurniture(info.furniture);
                  setSlots(info.slots);
                }}
              />
            </div>
          </div>

          {/* 键盘 / 读屏的等价入口 */}
          <section className="card card-pad" aria-label="等价操作">
            <h2 className="text-[15px] font-bold text-ink">等价操作（键盘可达）</h2>
            <p className="mt-1 text-[12.5px] text-ink-soft">
              画布里的每个可点物体在这里都有对应按钮，效果与走过去点它相同；正式版必须保留这类入口。
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {furniture.map((item) => (
                <button key={item.name} type="button" className="btn btn-ghost btn-sm" onClick={() => goFurniture(item)}>
                  {ROOM3D_FURNITURE_LABEL[item.name] ?? item.name}
                  {counts[item.name] ? `（${counts[item.name]}）` : ""}
                </button>
              ))}
              {slots.map((item) => (
                <button key={item.id} type="button" className="btn btn-soft btn-sm" onClick={() => goSlot(item)}>
                  展示位 {item.id}
                  {counts[item.id] ? `（${counts[item.id]}）` : ""}
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
