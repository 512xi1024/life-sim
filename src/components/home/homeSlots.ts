/**
 * 首页场景的热点坐标。
 *
 * 分两类：
 * 1. `HOME_SLOT_SPOTS` —— 收藏品展示位。`id` 必须与数据库 `roomItems.slotId` 一致
 *    （wall_1 / shelf_1 / …），不能随意改名，否则已有摆放会失效。类型
 *    （wall/shelf/desk/window/floor）决定哪些收藏品能摆进来。
 * 2. `HOME_INTERACTION_SPOTS` —— 场景交互物（笔记本 / 照片墙 / 团子的日志），
 *    点击会翻开对应的浮层。`id` 用于映射图标与浮层。
 *
 * `x` / `y` 是热点中心点相对场景图（16:9）的百分比，`size` 是显示边长占场景宽度的百分比。
 * 换场景图或想微调位置时，只改这个文件里的数字就行。`label` 只影响界面文案。
 *
 * 当前场景底图：`public/ui/home/bg.webp`（女巫小屋 · 暖炉夜晚）。
 * 已知面板占位（避免热点被挡）：屋主名片左上、小屋手册右上、今日委托左侧中部、
 * 系统工具左下、布置/记录右下。热点坐标都避开了这些区域。
 */

export interface HomeSlotSpot {
  id: string;
  type: "wall" | "shelf" | "desk" | "window" | "floor";
  label: string;
  x: number;
  y: number;
  size: number;
}

export const HOME_SLOT_SPOTS: HomeSlotSpot[] = [
  { id: "wall_1", type: "wall", label: "石墙一角", x: 64, y: 31, size: 8 },
  { id: "shelf_1", type: "shelf", label: "药架上层", x: 8, y: 15, size: 8 },
  { id: "shelf_2", type: "shelf", label: "药架中层", x: 8, y: 46, size: 8 },
  { id: "desk_1", type: "desk", label: "木桌台面", x: 34, y: 66, size: 7 },
  { id: "window_1", type: "window", label: "小窗台", x: 91, y: 12, size: 5 },
  { id: "floor_1", type: "floor", label: "地板左侧", x: 20, y: 84, size: 8 },
  { id: "floor_2", type: "floor", label: "地板右侧", x: 75, y: 85, size: 8 },
];

export function getHomeSlotSpot(slotId: string): HomeSlotSpot | undefined {
  return HOME_SLOT_SPOTS.find((spot) => spot.id === slotId);
}

export type HomeInteractionId = "notebook" | "photoWall" | "journal";

export interface HomeInteractionSpot {
  id: HomeInteractionId;
  label: string;
  hint: string;
  x: number;
  y: number;
  size: number;
}

/** 场景里可点击的交互物：笔记本在桌上、照片墙在石墙、团子的日志在书堆上。 */
export const HOME_INTERACTION_SPOTS: HomeInteractionSpot[] = [
  { id: "notebook", label: "笔记本", hint: "写下一页心事", x: 26, y: 64, size: 5.5 },
  { id: "photoWall", label: "照片墙", hint: "看看挂起来的瞬间", x: 73, y: 26, size: 5.5 },
  { id: "journal", label: "团子的日志", hint: "小家伙的日记本", x: 12, y: 67, size: 5.5 },
];