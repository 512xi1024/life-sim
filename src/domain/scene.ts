import type { SceneConfig } from "../types";
import { ROOM_BASE_HEIGHT, ROOM_BASE_WIDTH } from "../types";

/**
 * 房间静态场景配置（逻辑坐标系 1920×1080）。
 * 背景是一张完整的手绘房间插画（`/ui/room/room-bg.webp`）；家具与收藏品摆放
 * 不写在这里，保存在 roomItems 表中。
 *
 * 坐标说明：
 * - 背景图 1920×1080：左墙三层搁板、拱形窗（窗台）、长木台面、小木柜、
 *   右侧壁炉、木地板与蓝白地毯。
 * - layers 中的 hotspot 图层不渲染贴图，只用矩形区域承接点击并显示标签，
 *   坐标对准背景图里对应的家具。
 */
export const ROOM_SCENE: SceneConfig = {
  baseWidth: ROOM_BASE_WIDTH,
  baseHeight: ROOM_BASE_HEIGHT,
  backgroundAssetKey: "room.bg",
  layers: [
    {
      id: "fireplace",
      type: "furniture",
      hotspot: true,
      x: 1210,
      y: 250,
      width: 610,
      height: 610,
      zIndex: 8,
      interactive: true,
      overlay: "journal",
      label: "魔女日记",
    },
    {
      id: "photo-wall",
      type: "furniture",
      hotspot: true,
      x: 40,
      y: 10,
      width: 300,
      height: 185,
      zIndex: 9,
      interactive: true,
      route: "/moments",
      overlay: "photowall",
      label: "照片墙",
    },
    {
      id: "window",
      type: "furniture",
      hotspot: true,
      x: 400,
      y: 95,
      width: 540,
      height: 450,
      zIndex: 10,
      interactive: true,
      route: "/moments",
      label: "生活瞬间",
    },
    {
      id: "desk",
      type: "furniture",
      hotspot: true,
      x: 30,
      y: 600,
      width: 390,
      height: 235,
      zIndex: 11,
      interactive: true,
      route: "/daily",
      label: "今日任务",
    },
    {
      id: "bookshelf",
      type: "furniture",
      hotspot: true,
      x: 30,
      y: 200,
      width: 320,
      height: 285,
      zIndex: 12,
      interactive: true,
      route: "/projects",
      label: "长期项目",
    },
    {
      id: "showcase",
      type: "furniture",
      hotspot: true,
      x: 1058,
      y: 515,
      width: 180,
      height: 305,
      zIndex: 13,
      interactive: true,
      route: "/collection",
      label: "收藏图鉴",
    },
    {
      id: "notebook",
      type: "furniture",
      assetKey: "furniture.notebook",
      x: 715,
      y: 500,
      width: 146,
      height: 105,
      zIndex: 14,
      interactive: true,
      overlay: "notebook",
      label: "笔记本",
    },
  ],
  // 展示位只放在首页不被左侧木牌菜单挡住、也不被角色立绘压住的位置：
  // 窗右侧墙面、窗台、长台面两处、地毯左右两侧（左墙搁板在首页会被菜单遮住，故不设展示位）。
  slots: [
    {
      id: "wall_1",
      type: "wall",
      label: "墙面挂位",
      x: 1020,
      y: 80,
      width: 160,
      height: 200,
    },
    {
      id: "window_1",
      type: "window",
      label: "窗台",
      x: 700,
      y: 360,
      width: 140,
      height: 140,
    },
    {
      id: "desk_1",
      type: "desk",
      label: "台面左侧",
      x: 500,
      y: 470,
      width: 140,
      height: 130,
    },
    {
      id: "desk_2",
      type: "desk",
      label: "台面右侧",
      x: 900,
      y: 470,
      width: 140,
      height: 130,
    },
    {
      id: "floor_1",
      type: "floor",
      label: "地毯左侧",
      x: 540,
      y: 830,
      width: 200,
      height: 190,
    },
    {
      id: "floor_2",
      type: "floor",
      label: "地毯右侧",
      x: 1450,
      y: 810,
      width: 200,
      height: 200,
    },
  ],
};

/** 每个展示位的层级，保证收藏品渲染在对应家具之上 */
export const ROOM_SLOT_Z: Record<string, number> = {
  wall_1: 20,
  window_1: 22,
  desk_1: 30,
  desk_2: 30,
  floor_1: 26,
  floor_2: 28,
};

export function getSlot(slotId: string) {
  return ROOM_SCENE.slots.find((slot) => slot.id === slotId);
}
