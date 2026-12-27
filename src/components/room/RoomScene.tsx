import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getArtwork } from "../../assets/artwork";
import { ROOM_SCENE, ROOM_SLOT_Z } from "../../domain/scene";
import {
  ROOM_BASE_HEIGHT,
  ROOM_BASE_WIDTH,
  type CollectibleTemplate,
  type RoomLayer,
  type RoomSlot,
  type UserCollectible,
} from "../../types";

export interface PlacedRoomEntry {
  slotId: string;
  templateId: string;
  name: string;
  imageUrl: string;
}

/**
 * 由 roomItems（或草稿里的 {slotId, collectibleId} 列表）与已获得收藏品、模板表
 * 构造房间渲染用的摆放列表；找不到对应收藏品/模板的记录会被忽略。
 */
export function buildPlacedEntries(
  items: Array<{ slotId: string; collectibleId: string }>,
  owned: UserCollectible[],
  templates: CollectibleTemplate[],
): PlacedRoomEntry[] {
  const templateMap = new Map(templates.map((t) => [t.id, t]));
  const ownedMap = new Map(owned.map((o) => [o.id, o]));
  const result: PlacedRoomEntry[] = [];
  for (const item of items) {
    const uc = ownedMap.get(item.collectibleId);
    const template = uc ? templateMap.get(uc.templateId) : undefined;
    if (!template) continue;
    result.push({
      slotId: item.slotId,
      templateId: template.id,
      name: template.name,
      imageUrl: template.imageUrl,
    });
  }
  return result;
}

interface RoomSceneProps {
  placed: PlacedRoomEntry[];
  mode?: "home" | "friend";
  onFurnitureClick?: (layer: RoomLayer) => void;
  onEmptySlotClick?: (slot: RoomSlot) => void;
  onPlacedClick?: (slot: RoomSlot, entry: PlacedRoomEntry) => void;
  /** 每次自增都会让房间给出一次「庆祝」反应（完成任务、摆放收藏品时用） */
  celebrate?: number;
  /**
   * 画面适配方式：contain（完整显示，默认）/ cover（铺满容器，超出裁切；首页当底图时用）。
   * cover 下若容器比例与 16:9 不同，画面会居中裁切。
   */
  fit?: "contain" | "cover";
  /** 首页等场景叠加的实时角色立绘（与「打扮伙伴」同源的 renderAvatar 输出） */
  heroSrc?: string;
  /** 拖拽收藏品时可放入的展示位 id（高亮提示） */
  compatibleSlotIds?: string[];
  /** 拖拽悬停目标：ok=false 表示该展示位类型不匹配，红色提示 */
  dropTarget?: { slotId: string; ok: boolean } | null;
}

type DayPhase = "morning" | "noon" | "dusk" | "night";

/** 按设备本地时间决定房间的光照阶段 */
export function getDayPhase(hour = new Date().getHours()): DayPhase {
  if (hour >= 6 && hour < 11) return "morning";
  if (hour >= 11 && hour < 17) return "noon";
  if (hour >= 17 && hour < 19) return "dusk";
  return "night";
}

const PHASE_LABEL: Record<DayPhase, string> = {
  morning: "清晨",
  noon: "白天",
  dusk: "傍晚",
  night: "夜晚",
};

export function getPhaseLabel(phase: DayPhase = getDayPhase()): string {
  return PHASE_LABEL[phase];
}

/** 浮尘：位置固定（不随机），避免每次渲染抖动 */
const DUST = [
  { left: 16, top: 58, size: 5, delay: 0, duration: 9 },
  { left: 28, top: 34, size: 4, delay: 1.6, duration: 11 },
  { left: 41, top: 66, size: 6, delay: 3.1, duration: 10 },
  { left: 55, top: 44, size: 4, delay: 0.8, duration: 12 },
  { left: 64, top: 72, size: 5, delay: 2.4, duration: 9.5 },
  { left: 73, top: 38, size: 6, delay: 4.2, duration: 11.5 },
  { left: 82, top: 60, size: 4, delay: 1.1, duration: 10.5 },
  { left: 90, top: 30, size: 5, delay: 3.7, duration: 12.5 },
];

/** 庆祝粒子的角度（度），固定 10 个方向 */
const BURST_ANGLES = [-150, -120, -95, -70, -45, -20, 10, 35, 60, 85];

function rect(left: number, top: number, width: number, height: number, zIndex: number) {
  return {
    left: `${(left / ROOM_BASE_WIDTH) * 100}%`,
    top: `${(top / ROOM_BASE_HEIGHT) * 100}%`,
    width: `${(width / ROOM_BASE_WIDTH) * 100}%`,
    height: `${(height / ROOM_BASE_HEIGHT) * 100}%`,
    zIndex,
  } as const;
}

/**
 * 2D 分层房间渲染。
 * 所有图层使用统一的逻辑坐标系（1920×1080），通过 CSS 百分比定位随容器等比缩放，
 * 因此不需要为每个物件单独计算缩放比例，尺寸变化时布局不会错乱。
 *
 * 环境层（不参与点击）：昼夜色调、窗边光束、浮尘、角色与绿植的待机动画、庆祝粒子。
 */
export function RoomScene({
  placed,
  mode = "home",
  onFurnitureClick,
  onEmptySlotClick,
  onPlacedClick,
  celebrate = 0,
  fit = "contain",
  heroSrc,
  compatibleSlotIds,
  dropTarget,
}: RoomSceneProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [phase, setPhase] = useState<DayPhase>(() => getDayPhase());

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        setFrame({ width: 0, height: 0 });
        return;
      }
      const scaleX = rect.width / ROOM_BASE_WIDTH;
      const scaleY = rect.height / ROOM_BASE_HEIGHT;
      const scale = fit === "cover" ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
      setFrame({
        width: Math.max(1, Math.ceil(ROOM_BASE_WIDTH * scale)),
        height: Math.max(1, Math.ceil(ROOM_BASE_HEIGHT * scale)),
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [fit]);

  // 每分钟检查一次，跨过时间边界时自动换光
  useEffect(() => {
    const timer = window.setInterval(() => setPhase(getDayPhase()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const placedBySlot = useMemo(() => {
    const map = new Map<string, PlacedRoomEntry>();
    for (const entry of placed) map.set(entry.slotId, entry);
    return map;
  }, [placed]);

  const sortedLayers = useMemo(
    () => [...ROOM_SCENE.layers].sort((a, b) => a.zIndex - b.zIndex),
    [],
  );

  const compatible = useMemo(() => new Set(compatibleSlotIds ?? []), [compatibleSlotIds]);

  return (
    <div ref={stageRef} className="room-stage">
      {frame.width > 0 && (
        <div
          className="room-frame"
          style={{ width: frame.width, height: frame.height }}
          data-testid="room-frame"
          data-phase={phase}
        >
          <img
            src={getArtwork(ROOM_SCENE.backgroundAssetKey)}
            alt=""
            aria-hidden
            className="room-layer"
            style={rect(0, 0, ROOM_BASE_WIDTH, ROOM_BASE_HEIGHT, 0)}
            draggable={false}
          />

          {sortedLayers.map((layer) => {
            const style = rect(layer.x, layer.y, layer.width, layer.height, layer.zIndex);

            // 热点层：家具画在背景图里，只渲染一块透明可点击区域和悬停标签
            if (layer.hotspot) {
              if (!(layer.interactive && mode === "home" && onFurnitureClick)) return null;
              return (
                <motion.button
                  key={layer.id}
                  type="button"
                  className="room-layer room-furniture room-hotspot"
                  style={style}
                  onClick={() => onFurnitureClick(layer)}
                  whileTap={{ scale: 0.97 }}
                  aria-label={`${layer.label ?? "家具"}${layer.route ? "，点击进入" : ""}`}
                >
                  {layer.label && <span className="room-furniture-label">{layer.label}</span>}
                </motion.button>
              );
            }

            if (!layer.assetKey) return null;
            const src = getArtwork(layer.assetKey);
            const idleClass =
              layer.id === "character"
                ? " room-idle-breathe"
                : layer.id === "plant"
                  ? " room-idle-sway"
                  : "";

            if (layer.interactive && mode === "home" && onFurnitureClick) {
              const isCharacter = layer.id === "character";
              return (
                <motion.button
                  key={layer.id}
                  type="button"
                  className="room-layer room-furniture"
                  style={style}
                  onClick={() => onFurnitureClick(layer)}
                  whileTap={{ scale: 0.93 }}
                  whileHover={{ scale: 1.05, y: -6 }}
                  transition={{ type: "spring", stiffness: 420, damping: 18 }}
                  aria-label={`${layer.label ?? "家具"}${layer.route ? "，点击进入" : ""}`}
                >
                  {isCharacter && celebrate > 0 ? (
                    <motion.img
                      key={`hop-${celebrate}`}
                      src={src}
                      alt=""
                      aria-hidden
                      className={`h-full w-full object-contain${idleClass}`}
                      initial={{ y: 0 }}
                      animate={{ y: [0, -26, 0, -12, 0] }}
                      transition={{ duration: 0.62, ease: "easeOut" }}
                      draggable={false}
                    />
                  ) : (
                    <img
                      src={src}
                      alt=""
                      aria-hidden
                      className={`h-full w-full object-contain${idleClass}`}
                      draggable={false}
                    />
                  )}
                  {layer.label && <span className="room-furniture-label">{layer.label}</span>}
                </motion.button>
              );
            }
            return (
              <img
                key={layer.id}
                src={src}
                alt=""
                aria-hidden
                className={`room-layer${idleClass}`}
                style={style}
                draggable={false}
              />
            );
          })}

          {heroSrc && (
            <img
              className="room-layer room-hero"
              src={heroSrc}
              alt=""
              aria-hidden
              draggable={false}
              style={rect(960, 330, 480, 640, 7)}
            />
          )}

          {ROOM_SCENE.slots.map((slot) => {
            const entry = placedBySlot.get(slot.id);
            const z = ROOM_SLOT_Z[slot.id] ?? 30;
            const style = rect(slot.x, slot.y, slot.width, slot.height, z);
            const slotClass = `room-slot${
              compatible.has(slot.id) ? " is-compatible" : ""
            }${
              dropTarget?.slotId === slot.id
                ? dropTarget.ok
                  ? " is-drop-ok"
                  : " is-drop-bad"
                : ""
            }`;

            if (!entry) {
              if (!onEmptySlotClick) return null;
              return (
                <motion.button
                  key={slot.id}
                  type="button"
                  className={slotClass}
                  style={style}
                  data-slot-id={slot.id}
                  onClick={() => onEmptySlotClick(slot)}
                  whileTap={{ scale: 0.92 }}
                  whileHover={{ scale: 1.06 }}
                  aria-label={`${slot.label}，空展示位，点击选择收藏品摆放`}
                >
                  <span className="room-slot-empty-mark">
                    <Plus size={20} strokeWidth={2.6} aria-hidden />
                  </span>
                </motion.button>
              );
            }

            return (
              <motion.button
                key={slot.id}
                type="button"
                className={`${slotClass} is-placed${onPlacedClick ? "" : " is-passive"}`}
                style={style}
                data-slot-id={slot.id}
                onClick={() => onPlacedClick?.(slot, entry)}
                whileTap={onPlacedClick ? { scale: 0.92 } : undefined}
                whileHover={onPlacedClick ? { scale: 1.08 } : undefined}
                aria-label={`${slot.label}上摆放着「${entry.name}」${onPlacedClick ? "，点击查看" : ""}`}
                tabIndex={onPlacedClick ? 0 : -1}
              >
                <span className="room-slot-bob">
                  <motion.img
                    key={entry.templateId}
                    src={entry.imageUrl}
                    alt={entry.name}
                    className="room-slot-item"
                    initial={{ scale: 0.4, opacity: 0, y: -30 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    transition={{ type: "spring", stiffness: 320, damping: 15 }}
                    draggable={false}
                  />
                </span>
              </motion.button>
            );
          })}

          {/* 环境层：色调 + 光束/灯光 + 浮尘（全部不拦截点击） */}
          <div className="room-shade" data-phase={phase} aria-hidden />
          <div className="room-beam" aria-hidden />
          <div className="room-lamp" data-phase={phase} aria-hidden />
          <div className="room-dust" aria-hidden>
            {DUST.map((d, index) => (
              <span
                key={index}
                style={{
                  left: `${d.left}%`,
                  top: `${d.top}%`,
                  width: d.size,
                  height: d.size,
                  animationDelay: `${d.delay}s`,
                  animationDuration: `${d.duration}s`,
                }}
              />
            ))}
          </div>

          {/* 庆祝：书桌上方迸出一圈星屑，团子跳一下 */}
          <AnimatePresence>
            {celebrate > 0 && (
              <motion.div
                key={`burst-${celebrate}`}
                className="room-burst"
                style={{ left: "24.3%", top: "62%" }}
                initial={{ opacity: 1 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                aria-hidden
              >
                {BURST_ANGLES.map((angle, index) => {
                  const rad = (angle * Math.PI) / 180;
                  const distance = 90 + (index % 3) * 28;
                  return (
                    <motion.span
                      key={angle}
                      className="room-burst-dot"
                      initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
                      animate={{
                        x: Math.cos(rad) * distance,
                        y: Math.sin(rad) * distance,
                        scale: [0.4, 1.25, 0.8],
                        opacity: [1, 1, 0],
                      }}
                      transition={{ duration: 0.85, ease: "easeOut" }}
                    />
                  );
                })}
                <motion.span
                  className="room-burst-plus"
                  initial={{ y: 0, opacity: 0, scale: 0.6 }}
                  animate={{ y: -96, opacity: [0, 1, 1, 0], scale: 1 }}
                  transition={{ duration: 1.15, ease: "easeOut" }}
                >
                  +1 ✦
                </motion.span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
