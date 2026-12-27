import type { RewardSet } from "../types";

/**
 * 系统内置奖励套装（收藏品模板在 seedData 中注册，无解锁规则）：
 * - 日常任务完成时随机抽取，可能重复；
 * - 长期项目点亮节点时按 templateIds 顺序发放下一件尚未拥有的收藏品，绝不重复。
 */
export const REWARD_SETS: RewardSet[] = [
  {
    id: "set_birds",
    name: "林间羽伴",
    templateIds: ["c_bird_sparrow", "c_bird_swallow", "c_bird_owl", "c_bird_robin"],
    accent: "#5B7BA6",
    iconAssetKey: "icon.birds",
  },
  {
    id: "set_flowers",
    name: "四季花房",
    templateIds: ["c_flower_tulip", "c_flower_sunflower", "c_flower_sakura", "c_flower_lavender"],
    accent: "#D98E8E",
    iconAssetKey: "icon.flowers",
  },
  {
    id: "set_stars",
    name: "口袋星图",
    templateIds: ["c_star_moon", "c_star_comet", "c_star_meteor", "c_star_planet"],
    accent: "#8FB6C9",
    iconAssetKey: "icon.stars",
  },
  {
    id: "set_cards",
    name: "时光收藏卡",
    templateIds: ["c_card_focus", "c_card_diligence", "c_card_inspiration", "c_card_perseverance"],
    accent: "#C9A66B",
    iconAssetKey: "icon.cards",
  },
  {
    id: "set_furniture",
    name: "小屋家具",
    templateIds: [
      "c_furn_desk",
      "c_furn_chair",
      "c_furn_chair2",
      "c_furn_chair3",
      "c_furn_table",
      "c_furn_bed",
      "c_furn_window",
      "c_furn_vase",
      "c_furn_books",
    ],
    accent: "#B07E4F",
    iconAssetKey: "furniture.showcase",
  },
];

/** 收藏图鉴 / 任务奖励选择器 / 房间侧边栏共用的套装分组名 */
export const REWARD_SET_LABELS: Record<string, string> = {
  set_birds: "鸟类组",
  set_flowers: "花卉组",
  set_stars: "星光组",
  set_cards: "时光收藏卡",
  set_furniture: "家具组",
};

export function getRewardSet(id?: string): RewardSet | undefined {
  if (!id) return undefined;
  return REWARD_SETS.find((set) => set.id === id);
}