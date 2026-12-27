import { getCollectibleArt } from "../assets/artwork";
import type {
  CollectibleTemplate,
  Friend,
  Message,
  Project,
  ProjectNode,
  ProjectNodeLink,
  UnlockRule,
  UserProfile,
} from "../types";

function tpl(
  id: string,
  name: string,
  category: CollectibleTemplate["category"],
  description: string,
  displaySlots: string[],
  rarity: string,
  accent: string,
  unlockRuleId?: string,
): CollectibleTemplate {
  return {
    id,
    name,
    category,
    description,
    imageUrl: getCollectibleArt(id),
    silhouetteUrl: getCollectibleArt(id),
    rarity,
    unlockRuleId,
    displaySlots,
    accent,
  };
}

export const SEED_TEMPLATES: CollectibleTemplate[] = [
  tpl("c_mug", "晨间马克杯", "daily", "盛过许多个认真开始的清晨。每一次完成，都是给生活倒的一杯温水。", ["desk", "shelf"], "普通", "#D8A68B", "rule_first_steps"),
  tpl("c_lamp", "阅读台灯", "daily", "灯光落在书页上，也落在那些安静专注的夜晚。", ["desk"], "珍贵", "#D9B25F", "rule_reading"),
  tpl("c_plant", "舒展绿植", "daily", "身体像叶子一样慢慢舒展开来，是需要练习的事。", ["floor", "desk", "window"], "普通", "#A8B99D", "rule_health"),
  tpl("c_telescope", "观星望远镜", "interest", "把目光从书桌移向很远的地方，好奇心就有了形状。", ["window", "floor"], "珍贵", "#8C9BB5", "rule_study"),
  tpl("c_map", "手绘地图", "interest", "走过的路被一笔一笔画下来，就成了只属于你的地图。", ["wall"], "普通", "#D8A68B", "rule_moments_first"),
  tpl("c_brush", "灵感画笔", "interest", "念头落地的瞬间，世界多了一点新的颜色。", ["desk", "shelf"], "珍贵", "#C98F86", "rule_creative"),
  tpl("c_camera", "旧相机", "memory", "它不拍完美，只拍真实发生过的生活。", ["shelf", "desk"], "珍贵", "#B5A48F", "rule_moments_three"),
  tpl("c_ticket", "电影票根", "memory", "散场之后，故事还在心里继续放映。", ["wall", "shelf"], "限定", "#D99C8E", "rule_movie"),
  tpl("c_polaroid", "拍立得相片", "memory", "六次按下快门，记忆开始显影。", ["wall", "shelf"], "珍贵", "#9FB3A8", "rule_moments_six"),
  tpl("c_envelope", "友谊信封", "friendship", "来自好友的问候，被小心地收进信封里。", ["desk", "shelf", "wall"], "纪念", "#D8A68B"),
  tpl("c_umbrella", "共享雨伞", "friendship", "雨再大也没关系，有人愿意和你共撑一把。", ["floor"], "纪念", "#8FA7B8"),
  tpl("c_photo_duo", "双人合照", "friendship", "和好朋友在一起的时刻，值得摆在看得见的地方。", ["wall", "shelf"], "纪念", "#CBA6B8"),
  tpl("c_compass", "探险者指南针", "special", "当你在项目地图上点亮第三个节点，方向就清晰了。", ["shelf", "desk"], "珍贵", "#C9A66B", "rule_nodes"),
  tpl("c_monument", "落成纪念碑", "special", "一个项目被好好归档，它的价值不因结束而消失。", ["floor", "shelf"], "限定", "#A9A49A", "rule_archive"),
  tpl("c_scroll", "星图卷轴", "special", "八个探索节点连成一片星图，记录着长期主义的轨迹。", ["wall", "shelf"], "限定", "#8E9CC4", "rule_nodes_many"),
  tpl("c_cabin", "林间小屋模型", "special", "两次完整归档之后，你已经有了一座可以回去的小屋。", ["floor", "shelf"], "限定", "#A3B58C", "rule_archive_two"),
  /* ---- 奖励套装收藏品：自定义任务完成后按套装顺序发放，无解锁规则 ---- */
  // 鸟类组「林间羽伴」
  tpl("c_bird_sparrow", "麻雀·屋檐客", "interest", "在屋檐下啾啾讨论晚饭的小事，是最平凡的陪伴。", ["window", "shelf"], "普通", "#A89987"),
  tpl("c_bird_swallow", "家燕·春归羽", "interest", "剪刀尾巴绕梁一圈，把春天剪进了窗子里。", ["window", "shelf"], "珍贵", "#5B7BA6"),
  tpl("c_bird_owl", "猫头鹰·夜巡者", "interest", "你熬夜的时候，它也在树的另一头陪着你。", ["shelf", "window"], "珍贵", "#8C6B4F"),
  tpl("c_bird_robin", "知更鸟·清晨歌者", "interest", "天刚亮就开嗓，把第一个完成的任务唱给你听。", ["window", "shelf"], "普通", "#C97B5A"),
  // 花卉组「四季花房」
  tpl("c_flower_tulip", "郁金香·春信", "daily", "杯状的花杯子，举起整个春天的问候。", ["desk", "shelf"], "普通", "#D98E8E"),
  tpl("c_flower_sunflower", "向日葵·逐光", "daily", "永远朝着光的方向，像认真生活的你。", ["desk", "window"], "普通", "#E3B23C"),
  tpl("c_flower_sakura", "樱花·瞬逝", "daily", "开得轰烈，落得干脆，提醒每个当下都算数。", ["shelf", "wall"], "珍贵", "#E8B4C8"),
  tpl("c_flower_lavender", "薰衣草·安神", "daily", "把傍晚的风吹成紫色，烦恼会被香气压低。", ["desk", "shelf"], "普通", "#9B8EC4"),
  // 星空组「口袋星图」
  tpl("c_star_moon", "月亮·缺与圆", "special", "缺的时候也在发光，低谷期也一样。", ["wall", "window"], "珍贵", "#E8DCC0"),
  tpl("c_star_comet", "彗星·过客", "special", "只路过一次，但整片夜空都记住了它。", ["wall"], "限定", "#8FB6C9"),
  tpl("c_star_meteor", "流星·许愿", "special", "许过的愿望，至少有一个正在路上。", ["wall", "shelf"], "普通", "#D9A66A"),
  tpl("c_star_planet", "行星·远行", "special", "绕着太阳慢慢走，也有自己的节奏。", ["shelf", "wall"], "珍贵", "#C98F6B"),
  // 收藏卡组「时光收藏卡」
  tpl("c_card_focus", "专注卡·静默沙漏", "special", "沙子安静落完的时候，世界被重新调成了静音。", ["wall", "shelf"], "珍贵", "#7E9BBF"),
  tpl("c_card_diligence", "勤奋卡·发芽书页", "special", "认真翻过的日子，会长出悄悄向上的新芽。", ["wall", "shelf"], "珍贵", "#D9B25F"),
  tpl("c_card_inspiration", "灵感卡·灯下火花", "special", "念头亮起的那一下，像汽水瓶被「啵」地打开。", ["wall", "shelf"], "珍贵", "#E3A66A"),
  tpl("c_card_perseverance", "坚持卡·登高阶梯", "special", "走得慢没关系，每一步都在靠近那面小旗。", ["wall", "shelf"], "限定", "#A8B99D"),
  /* ---- 家具类收藏品：专注完成时按概率掉落，可摆进房间展示位/替换（无解锁规则） ---- */
  tpl("c_furn_desk", "木质书桌", "furniture", "一张扎实的木桌，摊开书本或摆上电脑，就是每天安坐角落的一方专注。", ["desk"], "珍贵", "#B07E4F"),
  tpl("c_furn_chair", "软垫圆凳", "furniture", "软软的椅垫接住疲惫，坐下去的那一刻，呼吸就慢了下来。", ["floor"], "普通", "#C98F6B"),
  tpl("c_furn_chair2", "矮脚木凳", "furniture", "矮矮的木凳不抢位置，谁来坐一会儿都刚刚好。", ["floor"], "普通", "#B98A63"),
  tpl("c_furn_chair3", "三脚圆凳", "furniture", "三条腿站得稳稳的，像一个不太会倒的小小心愿。", ["floor"], "普通", "#A97B55"),
  tpl("c_furn_table", "矮木桌", "furniture", "一张低低的木桌，放得下茶壶、书页，还有慢慢聊的下午。", ["floor"], "珍贵", "#B88C5E"),
  tpl("c_furn_bed", "温暖小床", "furniture", "再晚也有一张床收留你，把一天的辛苦都叠好放整齐。", ["floor"], "珍贵", "#9FB3A8"),
  tpl("c_furn_window", "木格窗", "furniture", "木格窗把四季框成画，阳光好的时候，整面墙都是暖的。", ["window"], "珍贵", "#8FA7B8"),
  tpl("c_furn_vase", "青瓷花瓶", "furniture", "插一枝当季的花，空着也好看，是给桌角的一点留白。", ["desk", "shelf"], "普通", "#A8B99D"),
  tpl("c_furn_books", "一摞书", "furniture", "读过的、想读的叠成一摞，每一本都算数。", ["shelf", "desk"], "普通", "#D8A68B"),
];

export const SEED_RULES: UnlockRule[] = [
  { id: "rule_first_steps", collectibleTemplateId: "c_mug", type: "task_completion_count", targetValue: 3, enabled: true },
  { id: "rule_reading", collectibleTemplateId: "c_lamp", type: "task_specific_completion_count", targetValue: 3, filters: { keyword: "阅读" }, enabled: true },
  { id: "rule_health", collectibleTemplateId: "c_plant", type: "task_specific_completion_count", targetValue: 5, filters: { category: "health" }, enabled: true },
  { id: "rule_study", collectibleTemplateId: "c_telescope", type: "task_specific_completion_count", targetValue: 3, filters: { category: "study" }, enabled: true },
  { id: "rule_creative", collectibleTemplateId: "c_brush", type: "task_specific_completion_count", targetValue: 3, filters: { category: "creative" }, enabled: true },
  { id: "rule_moments_first", collectibleTemplateId: "c_map", type: "moment_count", targetValue: 2, enabled: true },
  { id: "rule_moments_three", collectibleTemplateId: "c_camera", type: "moment_count", targetValue: 3, enabled: true },
  { id: "rule_movie", collectibleTemplateId: "c_ticket", type: "moment_count", targetValue: 1, filters: { tag: "电影" }, enabled: true },
  { id: "rule_moments_six", collectibleTemplateId: "c_polaroid", type: "moment_count", targetValue: 6, enabled: true },
  { id: "rule_nodes", collectibleTemplateId: "c_compass", type: "project_node_count", targetValue: 3, enabled: true },
  { id: "rule_nodes_many", collectibleTemplateId: "c_scroll", type: "project_node_count", targetValue: 8, enabled: true },
  { id: "rule_archive", collectibleTemplateId: "c_monument", type: "project_archived", targetValue: 1, enabled: true },
  { id: "rule_archive_two", collectibleTemplateId: "c_cabin", type: "project_archived", targetValue: 2, enabled: true },
];

/** 首次初始化时写入一份示例项目，便于直接体验项目探索地图 */
export function buildWelcomeProject(): {
  project: Project;
  nodes: ProjectNode[];
  links: ProjectNodeLink[];
} {
  const now = new Date().toISOString();
  const project: Project = {
    id: "proj_welcome",
    title: "我的第一个长期项目",
    description:
      "这是一个示例项目。你可以随意修改它、探索下面的节点，或者把它归档，看看会发生什么。",
    cover: "hill",
    themeColor: "#A8B99D",
    status: "active",
    createdAt: now,
    updatedAt: now,
  };
  const base = { projectId: project.id, createdAt: now, updatedAt: now };
  const nodes: ProjectNode[] = [
    { ...base, id: "node_w1", title: "为什么想做这件事", content: "写下最初的动机，它会成为地图的起点。", type: "start", status: "unexplored", positionX: 380, positionY: 420 },
    { ...base, id: "node_w2", title: "迈出一小步", content: "给项目添加一个具体可做的小行动节点，并把它标记为已探索。", type: "explore", status: "unexplored", positionX: 900, positionY: 300 },
    { ...base, id: "node_w3", title: "记录一次体验", content: "完成之后，别忘了去「生活瞬间」记录下真实发生的经历。", type: "experience", status: "unexplored", positionX: 1420, positionY: 520 },
  ];
  const links: ProjectNodeLink[] = [
    { id: "link_w1", sourceNodeId: "node_w1", targetNodeId: "node_w2" },
    { id: "link_w2", sourceNodeId: "node_w2", targetNodeId: "node_w3" },
  ];
  return { project, nodes, links };
}

export function buildSeedFriends(): Friend[] {
  return [
    {
      id: "friend_lin",
      name: "小满",
      avatarColor: "#D8A68B",
      avatarEmoji: "🌻",
      bio: "喜欢在阳台种香草，正在学习做陶器。",
      statusText: "今天也在慢慢生活",
      interests: ["园艺", "手作", "烘焙"],
      roomItems: [
        { slotId: "desk_1", templateId: "c_mug" },
        { slotId: "floor_1", templateId: "c_plant" },
        { slotId: "wall_1", templateId: "c_map" },
      ],
      challenge: { title: "一起早起七天", description: "每天在九点前完成一件小事", progress: 4, target: 7 },
    },
    {
      id: "friend_zhou",
      name: "阿舟",
      avatarColor: "#8C9BB5",
      avatarEmoji: "🛶",
      bio: "夜跑爱好者，最近在学拍星空。",
      statusText: "刚跑完五公里",
      interests: ["跑步", "摄影", "天文"],
      roomItems: [
        { slotId: "window_1", templateId: "c_telescope" },
        { slotId: "shelf_1", templateId: "c_camera" },
        { slotId: "shelf_2", templateId: "c_compass" },
      ],
      challenge: { title: "夜空观测计划", description: "互相分享一次夜空照片", progress: 1, target: 3 },
    },
    {
      id: "friend_mumu",
      name: "木木",
      avatarColor: "#A8B99D",
      avatarEmoji: "🌿",
      bio: "自由插画师，喜欢把日常画成小漫画。",
      statusText: "画稿进行中",
      interests: ["插画", "阅读", "电影"],
      roomItems: [
        { slotId: "desk_1", templateId: "c_brush" },
        { slotId: "wall_1", templateId: "c_ticket" },
        { slotId: "floor_1", templateId: "c_umbrella" },
      ],
    },
  ];
}

export function buildSeedMessages(): Message[] {
  const now = Date.now();
  return [
    {
      id: "msg_lin_1",
      friendId: "friend_lin",
      from: "friend",
      content: "欢迎来到你的生活空间！我把我种的薄荷画下来送给你啦，希望你喜欢。",
      createdAt: new Date(now - 1000 * 60 * 60 * 5).toISOString(),
    },
    {
      id: "msg_lin_2",
      friendId: "friend_lin",
      from: "friend",
      content: "送你一枚友谊信封，记得常来我的房间坐坐～",
      giftTemplateId: "c_envelope",
      createdAt: new Date(now - 1000 * 60 * 60 * 4.5).toISOString(),
    },
    {
      id: "msg_zhou_1",
      friendId: "friend_zhou",
      from: "friend",
      content: "今晚天气不错，适合看星星。要不要一起完成夜空观测计划？",
      createdAt: new Date(now - 1000 * 60 * 90).toISOString(),
    },
    {
      id: "msg_mumu_1",
      friendId: "friend_mumu",
      from: "friend",
      content: "我最近在看一本关于手绘地图的书，下次分享给你。",
      createdAt: new Date(now - 1000 * 60 * 30).toISOString(),
    },
  ];
}

export function buildDefaultProfile(): UserProfile {
  return {
    nickname: "生活家",
    bio: "慢慢来，比较快。",
    interests: ["阅读", "散步"],
    updatedAt: new Date().toISOString(),
  };
}
