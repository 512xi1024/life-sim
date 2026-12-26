/**
 * 分层 SVG「换装虚拟伙伴」渲染器（Q 版人类小伙伴）。
 *
 * 与 artwork.ts 完全一致的编码约定：SVG 字符串 → encodeURIComponent → data URI，
 * 可直接用作 <img src>。仅使用 shapes/paths，无 <text>、无脚本、无外部字体。
 * 未知或缺失的部件 id 一律优雅回退到 DEFAULT_AVATAR 对应的部件（绝不 throw）。
 *
 * 图层顺序（后→前）：后发层 → 身体/皮肤 → 衣服 → 脸 → 前发/刘海。
 */

const svgUrl = (svg: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/* ------------------------------ 基础色板 ------------------------------ */

const INK = "#54463A"; // 暖深色描边/眼睛（不用死黑）
const SKIN = "#F6D7C0"; // 单一暖肤色（无肤色配置项）
const BLUSH = "#E8B4C8"; // 脸颊淡腮红
const PAPER = "#F8F0E3"; // 暖纸底色（发色色板背景）
const CREAM = "#FFF9EE"; // 高光/点缀

/* ------------------------------ 部件清单 ------------------------------ */

export interface AvatarConfig {
  hairStyle: string;
  hairColor: string;
  face: string;
  outfit: string;
}

export interface AvatarPartDef {
  id: string;
  name: string;
}

export interface AvatarColorDef {
  id: string;
  name: string;
  hex: string;
}

export const HAIR_STYLES: AvatarPartDef[] = [
  { id: "art_hair_1", name: "花饰麻花辫" },
  { id: "art_hair_2", name: "栗棕卷发" },
  { id: "art_hair_3", name: "粉樱波波" },
  { id: "art_hair_4", name: "森系双马尾" },
  { id: "art_hair_5", name: "星紫侧马尾" },
  { id: "hair_short", name: "短发" },
  { id: "hair_bob", name: "波波头" },
  { id: "hair_tails", name: "双马尾" },
  { id: "hair_pony", name: "高马尾" },
  { id: "hair_curly", name: "卷发" },
  { id: "hair_bun", name: "丸子头" },
];

export const HAIR_COLORS: AvatarColorDef[] = [
  { id: "color_black", name: "黑发", hex: "#2E2A28" },
  { id: "color_chestnut", name: "栗棕", hex: "#6B4A36" },
  { id: "color_brown", name: "暖棕", hex: "#8A5E3E" },
  { id: "color_honey", name: "蜜茶", hex: "#B07E4F" },
  { id: "color_ash", name: "雾灰", hex: "#7E7A76" },
  { id: "color_pink", name: "樱花粉", hex: "#D98E9E" },
  { id: "color_blue", name: "靛蓝", hex: "#5B7BA6" },
  { id: "color_silver", name: "银白", hex: "#C9C4BC" },
];

/** 每个发色的加深色（发带/罗纹/披风褶皱等细节用）。 */
const HAIR_SHADES: Record<string, string> = {
  color_black: "#201D1B",
  color_chestnut: "#54382A",
  color_brown: "#6F4A31",
  color_honey: "#8F6440",
  color_ash: "#66625E",
  color_pink: "#BC7486",
  color_blue: "#486286",
  color_silver: "#A9A29A",
};
const HAIR_SHADE_FALLBACK = "#54382A";

export const FACES: AvatarPartDef[] = [
  { id: "art_face_1", name: "异色瞳" },
  { id: "art_face_2", name: "绿眸" },
  { id: "art_face_3", name: "粉眸" },
  { id: "art_face_4", name: "困困眼" },
  { id: "art_face_5", name: "甜笑" },
  { id: "face_round", name: "圆圆眼" },
  { id: "face_sleepy", name: "困困" },
  { id: "face_star", name: "星星眼" },
];

/** 美术版完整脸部立绘（与美术版发型组合时使用 looks 合照）。 */
export const FACE_ART: Record<string, { full: string; thumb: string }> = {
  art_face_1: { full: "/ui/wardrobe/faces/art_face_1.webp", thumb: "/ui/wardrobe/faces/art_face_1_thumb.webp" },
  art_face_2: { full: "/ui/wardrobe/faces/art_face_2.webp", thumb: "/ui/wardrobe/faces/art_face_2_thumb.webp" },
  art_face_3: { full: "/ui/wardrobe/faces/art_face_3.webp", thumb: "/ui/wardrobe/faces/art_face_3_thumb.webp" },
  art_face_4: { full: "/ui/wardrobe/faces/art_face_4.webp", thumb: "/ui/wardrobe/faces/art_face_4_thumb.webp" },
  art_face_5: { full: "/ui/wardrobe/faces/art_face_5.webp", thumb: "/ui/wardrobe/faces/art_face_5_thumb.webp" },
};

/** 美术版发型缩略图（与美术版脸部组合时使用 looks 合照）。 */
export const HAIR_ART: Record<string, { thumb: string }> = {
  art_hair_1: { thumb: "/ui/wardrobe/hair/art_hair_1_thumb.webp" },
  art_hair_2: { thumb: "/ui/wardrobe/hair/art_hair_2_thumb.webp" },
  art_hair_3: { thumb: "/ui/wardrobe/hair/art_hair_3_thumb.webp" },
  art_hair_4: { thumb: "/ui/wardrobe/hair/art_hair_4_thumb.webp" },
  art_hair_5: { thumb: "/ui/wardrobe/hair/art_hair_5_thumb.webp" },
};

export const OUTFITS: AvatarPartDef[] = [
  { id: "art_outfit_1", name: "麦穗田园装" },
  { id: "art_outfit_2", name: "小青蛙背带" },
  { id: "art_outfit_3", name: "猫爪斗篷" },
  { id: "art_outfit_4", name: "黑白洛丽塔" },
  { id: "art_outfit_5", name: "雏菊工装" },
  { id: "outfit_tee", name: "白T恤" },
  { id: "outfit_sweater", name: "针织衫" },
  { id: "outfit_pajama", name: "睡衣" },
  { id: "outfit_hoodie", name: "连帽卫衣" },
  { id: "outfit_uniform", name: "学院制服" },
  { id: "outfit_cloak", name: "魔法披风" },
];

/** 美术版衣服缩略图（与美术版脸、发型组成三件套合照）。 */
export const OUTFIT_ART: Record<string, { thumb: string }> = {
  art_outfit_1: { thumb: "/ui/wardrobe/outfits/art_outfit_1_thumb.webp" },
  art_outfit_2: { thumb: "/ui/wardrobe/outfits/art_outfit_2_thumb.webp" },
  art_outfit_3: { thumb: "/ui/wardrobe/outfits/art_outfit_3_thumb.webp" },
  art_outfit_4: { thumb: "/ui/wardrobe/outfits/art_outfit_4_thumb.webp" },
  art_outfit_5: { thumb: "/ui/wardrobe/outfits/art_outfit_5_thumb.webp" },
};

export const DEFAULT_AVATAR: AvatarConfig = {
  hairStyle: "art_hair_1",
  hairColor: "color_chestnut",
  face: "art_face_1",
  outfit: "art_outfit_1",
};

/* ---------------------------- 解析与优雅回退 ---------------------------- */

/** 在清单中查找 id；缺失/未知时回退到 fallbackId（fallbackId 必须来自清单）。 */
function pickId(list: AvatarPartDef[], id: unknown, fallbackId: string): string {
  if (typeof id === "string" && list.some((d) => d.id === id)) return id;
  return fallbackId;
}

function pickColorId(id: unknown): string {
  if (typeof id === "string" && HAIR_COLORS.some((c) => c.id === id)) {
    return id;
  }
  return DEFAULT_AVATAR.hairColor;
}

interface ResolvedAvatar {
  hairStyle: string;
  hairHex: string;
  hairShade: string;
  face: string;
  outfit: string;
}

/** 把任意（可能残缺/非法）的配置解析成一组保证合法的部件 id + 发色值。 */
function resolveAvatar(raw: AvatarConfig): ResolvedAvatar {
  const config: AvatarConfig =
    raw && typeof raw === "object" ? raw : DEFAULT_AVATAR;
  const hairColor = pickColorId(config.hairColor);
  const colorDef = HAIR_COLORS.find((c) => c.id === hairColor) ?? HAIR_COLORS[1];
  return {
    hairStyle: pickId(HAIR_STYLES, config.hairStyle, DEFAULT_AVATAR.hairStyle),
    hairHex: colorDef.hex,
    hairShade: HAIR_SHADES[hairColor] ?? HAIR_SHADE_FALLBACK,
    face: pickId(FACES, config.face, DEFAULT_AVATAR.face),
    outfit: pickId(OUTFITS, config.outfit, DEFAULT_AVATAR.outfit),
  };
}

/** 预览上下文：base 中每个字段独立解析，非法字段回退默认。 */
export function resolveConfig(base?: Partial<AvatarConfig>): AvatarConfig {
  const b: Partial<AvatarConfig> = base && typeof base === "object" ? base : {};
  return {
    hairStyle: pickId(HAIR_STYLES, b.hairStyle, DEFAULT_AVATAR.hairStyle),
    hairColor: pickColorId(b.hairColor),
    face: pickId(FACES, b.face, DEFAULT_AVATAR.face),
    outfit: pickId(OUTFITS, b.outfit, DEFAULT_AVATAR.outfit),
  };
}

/** 四角星闪光（星星眼高光 / 披风点缀）。 */
function star4(cx: number, cy: number, r: number): string {
  const k = r * 0.3;
  return `M${cx} ${cy - r} L${cx + k} ${cy - k} L${cx + r} ${cy} L${cx + k} ${cy + k} L${cx} ${cy + r} L${cx - k} ${cy + k} L${cx - r} ${cy} L${cx - k} ${cy - k} Z`;
}

/* ------------------------------- 身体/皮肤 ------------------------------- */

function bodyLayer(): string {
  return `
    <ellipse cx="120" cy="226" rx="54" ry="9" fill="${INK}" opacity=".12"/>
    <rect x="98" y="196" width="15" height="28" rx="7" fill="${SKIN}"/>
    <rect x="127" y="196" width="15" height="28" rx="7" fill="${SKIN}"/>
    <rect x="95" y="213" width="21" height="13" rx="6.5" fill="#8E6C50"/>
    <rect x="124" y="213" width="21" height="13" rx="6.5" fill="#8E6C50"/>
    <path d="M99 150 Q87 160 89 181" stroke="${SKIN}" stroke-width="12" fill="none" stroke-linecap="round"/>
    <path d="M141 150 Q153 160 151 181" stroke="${SKIN}" stroke-width="12" fill="none" stroke-linecap="round"/>
    <rect x="110" y="124" width="20" height="18" rx="7" fill="${SKIN}"/>
    <rect x="90" y="134" width="60" height="72" rx="22" fill="${SKIN}"/>
    <ellipse cx="120" cy="86" rx="57" ry="54" fill="${SKIN}"/>
  `;
}

/* --------------------------------- 头发 --------------------------------- */

/** 后发层（画在身体之前，被头部/身体遮挡部分形成自然覆压）。 */
function hairBackLayer(styleId: string, hex: string, shade: string): string {
  switch (styleId) {
    case "hair_bob":
      return `<path d="M55 92 Q55 24 120 22 Q185 24 185 92 V126 Q185 146 165 146 H75 Q55 146 55 126 Z" fill="${hex}"/>`;
    case "hair_tails":
      return `
        <ellipse cx="120" cy="78" rx="60" ry="53" fill="${hex}"/>
        <ellipse cx="49" cy="98" rx="15" ry="26" fill="${hex}"/>
        <ellipse cx="53" cy="140" rx="11" ry="16" fill="${hex}"/>
        <rect x="41" y="116" width="17" height="8" rx="4" fill="${shade}"/>
        <ellipse cx="191" cy="98" rx="15" ry="26" fill="${hex}"/>
        <ellipse cx="187" cy="140" rx="11" ry="16" fill="${hex}"/>
        <rect x="182" y="116" width="17" height="8" rx="4" fill="${shade}"/>
      `;
    case "hair_pony":
      return `
        <ellipse cx="120" cy="79" rx="59" ry="53" fill="${hex}"/>
        <path d="M146 30 Q158 26 168 34" stroke="${hex}" stroke-width="12" fill="none" stroke-linecap="round"/>
        <ellipse cx="176" cy="52" rx="17" ry="33" fill="${hex}" transform="rotate(14 176 52)"/>
        <ellipse cx="192" cy="94" rx="11" ry="15" fill="${hex}" transform="rotate(28 192 94)"/>
        <circle cx="146" cy="30" r="8" fill="${shade}"/>
      `;
    case "hair_curly":
      return `
        <g fill="${hex}">
          <circle cx="72" cy="48" r="17"/><circle cx="104" cy="32" r="18"/><circle cx="140" cy="32" r="18"/><circle cx="170" cy="50" r="17"/>
          <circle cx="58" cy="84" r="15"/><circle cx="182" cy="84" r="15"/>
          <circle cx="62" cy="118" r="13"/><circle cx="178" cy="118" r="13"/>
        </g>
        <circle cx="88" cy="44" r="7" fill="${shade}" opacity=".45"/>
        <circle cx="154" cy="42" r="6" fill="${shade}" opacity=".45"/>
        <circle cx="60" cy="100" r="5.5" fill="${shade}" opacity=".45"/>
        <circle cx="180" cy="100" r="5.5" fill="${shade}" opacity=".45"/>
      `;
    case "hair_bun":
      return `
        <ellipse cx="120" cy="80" rx="59" ry="53" fill="${hex}"/>
        <circle cx="120" cy="22" r="17" fill="${hex}"/>
        <rect x="106" y="33" width="28" height="9" rx="4.5" fill="${shade}"/>
      `;
    case "hair_short":
      return `<ellipse cx="120" cy="79" rx="60" ry="55" fill="${hex}"/>`;
    default:
      return `<ellipse cx="120" cy="79" rx="60" ry="55" fill="${hex}"/>`;
  }
}

/** 前发/刘海层（画在最前，覆盖额头；每个发型轮廓不同）。 */
function hairFrontLayer(styleId: string, hex: string): string {
  const sheen = `<ellipse cx="98" cy="42" rx="15" ry="6.5" fill="${CREAM}" opacity=".18" transform="rotate(-20 98 42)"/>`;
  switch (styleId) {
    case "hair_bob":
      return `<path d="M63 82 Q59 28 120 25 Q181 28 177 82 Q178 89 170 89 Q120 97 70 89 Q62 89 63 82 Z" fill="${hex}"/>${sheen}`;
    case "hair_tails":
      return `<path d="M63 86 Q59 30 120 26 Q181 30 177 86 Q166 64 130 72 Q123 74 120 79 Q117 74 110 72 Q74 64 63 86 Z" fill="${hex}"/>${sheen}`;
    case "hair_pony":
      return `<path d="M63 84 Q59 30 120 26 Q181 30 177 84 Q170 64 148 69 Q126 76 102 70 Q80 64 63 84 Z" fill="${hex}"/>${sheen}`;
    case "hair_curly":
      return `<path d="M64 86 Q60 30 120 26 Q180 30 176 86 Q170 66 158 74 Q152 58 138 68 Q130 54 116 64 Q104 54 94 66 Q84 58 76 72 Q68 66 64 86 Z" fill="${hex}"/><circle cx="66" cy="90" r="9" fill="${hex}"/><circle cx="174" cy="90" r="9" fill="${hex}"/>${sheen}`;
    case "hair_bun":
      return `<path d="M63 84 Q59 30 120 26 Q181 30 177 84 Q166 68 144 72 Q118 80 92 72 Q72 66 63 84 Z" fill="${hex}"/>${sheen}`;
    case "hair_short":
      return `<path d="M63 86 Q59 30 120 26 Q181 30 177 86 Q167 68 149 73 Q136 58 120 67 Q104 58 91 73 Q73 68 63 86 Z" fill="${hex}"/>${sheen}`;
    default:
      return `<path d="M63 86 Q59 30 120 26 Q181 30 177 86 Q167 68 149 73 Q136 58 120 67 Q104 58 91 73 Q73 68 63 86 Z" fill="${hex}"/>${sheen}`;
  }
}

/* --------------------------------- 衣服 --------------------------------- */

function outfitLayer(outfitId: string): string {
  switch (outfitId) {
    case "outfit_sweater":
      return `
        <path d="M100 148 Q88 158 90 176" stroke="#C98F86" stroke-width="14" fill="none" stroke-linecap="round"/>
        <path d="M140 148 Q152 158 150 176" stroke="#C98F86" stroke-width="14" fill="none" stroke-linecap="round"/>
        <rect x="88" y="136" width="64" height="70" rx="20" fill="#C98F86"/>
        <path d="M104 158 Q108 170 104 182 M120 156 Q124 170 120 184 M136 158 Q140 170 136 182" stroke="#B07A70" stroke-width="2.5" fill="none" opacity=".65"/>
        <rect x="101" y="134" width="38" height="13" rx="6.5" fill="#B07A70"/>
        <path d="M109 136 V145 M120 136 V145 M131 136 V145" stroke="#9E6A61" stroke-width="2"/>
        <rect x="88" y="192" width="64" height="14" rx="7" fill="#B07A70"/>
        <path d="M98 194 V204 M112 194 V204 M128 194 V204 M142 194 V204" stroke="#9E6A61" stroke-width="2"/>
      `;
    case "outfit_pajama":
      return `
        <path d="M100 148 Q88 158 90 176" stroke="#9FB6BC" stroke-width="14" fill="none" stroke-linecap="round"/>
        <path d="M140 148 Q152 158 150 176" stroke="#9FB6BC" stroke-width="14" fill="none" stroke-linecap="round"/>
        <rect x="88" y="136" width="64" height="70" rx="20" fill="#9FB6BC"/>
        <path d="M105 137 L120 158 L135 137 Z" fill="#F2F7F8"/>
        <path d="M105 137 L120 158 L135 137" stroke="#7E979E" stroke-width="3" fill="none" stroke-linejoin="round"/>
        <path d="M120 158 V202" stroke="#7E979E" stroke-width="2" opacity=".55"/>
        <circle cx="120" cy="168" r="2.6" fill="#F6EDDD"/>
        <circle cx="120" cy="180" r="2.6" fill="#F6EDDD"/>
        <circle cx="120" cy="192" r="2.6" fill="#F6EDDD"/>
      `;
    case "outfit_hoodie":
      return `
        <path d="M100 148 Q88 158 90 176" stroke="#E3C98F" stroke-width="14" fill="none" stroke-linecap="round"/>
        <path d="M140 148 Q152 158 150 176" stroke="#E3C98F" stroke-width="14" fill="none" stroke-linecap="round"/>
        <rect x="88" y="136" width="64" height="70" rx="20" fill="#E3C98F"/>
        <path d="M94 142 Q120 154 146 142 Q140 157 120 159 Q100 157 94 142 Z" fill="#D2B46F"/>
        <path d="M96 145 Q90 153 92 163 Q98 159 101 151 Z" fill="#D2B46F"/>
        <path d="M144 145 Q150 153 148 163 Q142 159 139 151 Z" fill="#D2B46F"/>
        <path d="M112 150 Q110 158 112 165" stroke="#F6EDDD" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M128 150 Q130 158 128 165" stroke="#F6EDDD" stroke-width="3" fill="none" stroke-linecap="round"/>
        <circle cx="112" cy="167" r="2.2" fill="#F6EDDD"/>
        <circle cx="128" cy="167" r="2.2" fill="#F6EDDD"/>
        <rect x="98" y="176" width="44" height="24" rx="10" fill="#D2B46F"/>
        <path d="M101 181 L98 189 M139 181 L142 189" stroke="#B99B5F" stroke-width="2.5" stroke-linecap="round"/>
      `;
    case "outfit_uniform":
      return `
        <path d="M100 148 Q88 158 90 176" stroke="#5B7BA6" stroke-width="14" fill="none" stroke-linecap="round"/>
        <path d="M140 148 Q152 158 150 176" stroke="#5B7BA6" stroke-width="14" fill="none" stroke-linecap="round"/>
        <rect x="88" y="136" width="64" height="70" rx="20" fill="#5B7BA6"/>
        <path d="M103 137 L120 162 L137 137 Z" fill="#F6F1E7"/>
        <path d="M101 138 Q108 154 120 163 L112 138 Z" fill="#486286"/>
        <path d="M139 138 Q132 154 120 163 L128 138 Z" fill="#486286"/>
        <path d="M115 146 L125 146 L123 154 L117 154 Z" fill="#C98F86"/>
        <path d="M117 154 L123 154 L126 172 L120 179 L114 172 Z" fill="#C98F86"/>
        <circle cx="120" cy="188" r="2.4" fill="#E3C98F"/>
        <circle cx="120" cy="198" r="2.4" fill="#E3C98F"/>
      `;
    case "outfit_cloak":
      return `
        <path d="M98 140 Q70 152 65 190 Q63 206 80 206 H160 Q177 206 175 190 Q170 152 142 140 Q131 149 120 149 Q109 149 98 140 Z" fill="#7C6FA8"/>
        <path d="M104 152 Q96 176 99 202 M136 152 Q144 176 141 202" stroke="#665B8E" stroke-width="3" fill="none" opacity=".7"/>
        <circle cx="109" cy="147" r="4.5" fill="#E3C98F"/>
        <circle cx="131" cy="147" r="4.5" fill="#E3C98F"/>
        <path d="${star4(82, 168, 5)}" fill="#E3C98F" opacity=".85"/>
        <path d="${star4(158, 184, 4)}" fill="#E3C98F" opacity=".85"/>
      `;
    case "outfit_tee":
      return `
        <path d="M100 148 Q88 154 88 164" stroke="#F7F2E8" stroke-width="15" fill="none" stroke-linecap="round"/>
        <path d="M140 148 Q152 154 152 164" stroke="#F7F2E8" stroke-width="15" fill="none" stroke-linecap="round"/>
        <rect x="88" y="136" width="64" height="70" rx="20" fill="#F7F2E8" stroke="#DCCFBB" stroke-width="2.5"/>
        <path d="M107 140 Q120 150 133 140" stroke="#DCCFBB" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M94 198 Q120 203 146 198" stroke="#DCCFBB" stroke-width="2.5" fill="none"/>
      `;
    default:
      return `
        <path d="M100 148 Q88 154 88 164" stroke="#F7F2E8" stroke-width="15" fill="none" stroke-linecap="round"/>
        <path d="M140 148 Q152 154 152 164" stroke="#F7F2E8" stroke-width="15" fill="none" stroke-linecap="round"/>
        <rect x="88" y="136" width="64" height="70" rx="20" fill="#F7F2E8" stroke="#DCCFBB" stroke-width="2.5"/>
        <path d="M107 140 Q120 150 133 140" stroke="#DCCFBB" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M94 198 Q120 203 146 198" stroke="#DCCFBB" stroke-width="2.5" fill="none"/>
      `;
  }
}

/* ---------------------------------- 脸 ---------------------------------- */

function faceLayer(faceId: string): string {
  const blush = `<circle cx="83" cy="105" r="7" fill="${BLUSH}" opacity=".5"/><circle cx="157" cy="105" r="7" fill="${BLUSH}" opacity=".5"/>`;
  switch (faceId) {
    case "face_smile":
      return `
        <path d="M89 92 Q97 84 105 92" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>
        <path d="M135 92 Q143 84 151 92" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>
        <path d="M109 108 Q120 120 131 108" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        ${blush}
      `;
    case "face_round":
      return `
        <circle cx="97" cy="92" r="8" fill="${INK}"/><circle cx="100" cy="89" r="2.8" fill="${CREAM}"/><circle cx="94.5" cy="95" r="1.4" fill="${CREAM}" opacity=".8"/>
        <circle cx="143" cy="92" r="8" fill="${INK}"/><circle cx="146" cy="89" r="2.8" fill="${CREAM}"/><circle cx="140.5" cy="95" r="1.4" fill="${CREAM}" opacity=".8"/>
        <ellipse cx="120" cy="112" rx="3.5" ry="4.5" fill="#C98F86"/>
        ${blush}
      `;
    case "face_sleepy":
      return `
        <path d="M89 91 Q97 98 105 91" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M135 91 Q143 98 151 91" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M89 91 L86 94" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M151 91 L154 94" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>
        <ellipse cx="120" cy="112" rx="3" ry="3.8" fill="#C98F86"/>
        ${blush}
      `;
    case "face_star":
      return `
        <circle cx="97" cy="92" r="7.5" fill="${INK}"/>
        <path d="${star4(97, 92, 4.6)}" fill="#FFF3CF"/>
        <circle cx="143" cy="92" r="7.5" fill="${INK}"/>
        <path d="${star4(143, 92, 4.6)}" fill="#FFF3CF"/>
        <path d="M111 108 Q120 118 129 108" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="${star4(161, 76, 3.4)}" fill="#E3C98F" opacity=".9"/>
        ${blush}
      `;
    case "face_gentle":
      return `
        <ellipse cx="97" cy="92" rx="5" ry="6.5" fill="${INK}"/><circle cx="99" cy="89.5" r="1.8" fill="${CREAM}"/>
        <ellipse cx="143" cy="92" rx="5" ry="6.5" fill="${INK}"/><circle cx="145" cy="89.5" r="1.8" fill="${CREAM}"/>
        <path d="M112 110 Q120 117 128 110" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
        ${blush}
      `;
    default:
      return `
        <ellipse cx="97" cy="92" rx="5" ry="6.5" fill="${INK}"/><circle cx="99" cy="89.5" r="1.8" fill="${CREAM}"/>
        <ellipse cx="143" cy="92" rx="5" ry="6.5" fill="${INK}"/><circle cx="145" cy="89.5" r="1.8" fill="${CREAM}"/>
        <path d="M112 110 Q120 117 128 110" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
        ${blush}
      `;
  }
}

/* ------------------------------ 角色组装 ------------------------------ */

/** 按契约图层顺序（后→前）组装完整 240×240 角色主体。 */
function avatarBody(raw: AvatarConfig): string {
  const r = resolveAvatar(raw);
  return `
    ${hairBackLayer(r.hairStyle, r.hairHex, r.hairShade)}
    ${bodyLayer()}
    ${outfitLayer(r.outfit)}
    ${faceLayer(r.face)}
    ${hairFrontLayer(r.hairStyle, r.hairHex)}
  `;
}

/** 发色色板缩略图：圆形色板 + 发丝剪影（128 画布）。 */
function hairColorSwatch(colorId: string): string {
  const colorDef = HAIR_COLORS.find((c) => c.id === colorId) ?? HAIR_COLORS[1];
  const shade = HAIR_SHADES[colorId] ?? HAIR_SHADE_FALLBACK;
  return `
    <rect x="6" y="6" width="116" height="116" rx="30" fill="${PAPER}"/>
    <circle cx="64" cy="58" r="34" fill="${colorDef.hex}"/>
    <circle cx="64" cy="58" r="34" fill="none" stroke="${shade}" stroke-width="2.5" opacity=".55"/>
    <ellipse cx="52" cy="44" rx="12" ry="6.5" fill="${CREAM}" opacity=".3" transform="rotate(-24 52 44)"/>
    <path d="M40 98 Q52 108 64 100 Q76 92 88 102" stroke="${shade}" stroke-width="5" fill="none" stroke-linecap="round"/>
  `;
}

/* ------------------------------- 公共 API ------------------------------- */

/**
 * 完整方形角色 data URI（正方形 viewBox，Q 版大头比例）。
 * @param config 换装配置；未知/缺失 id 自动回退默认部件。
 * @param size 输出 width/height 属性（默认 240；非法值回退 240）。
 */
export function renderAvatar(config: AvatarConfig, size?: number): string {
  // 美术版脸 + 美术版发型 + 美术版衣服：直接使用预生成的三件套立绘
  if (config && typeof config === "object") {
    const face = FACE_ART[config.face];
    const hair = HAIR_ART[config.hairStyle];
    const outfit = OUTFIT_ART[config.outfit];
    if (face && hair && outfit) {
      return `/ui/wardrobe/looks/${config.face}_${config.hairStyle}_${config.outfit}.webp`;
    }
  }
  const s =
    typeof size === "number" && Number.isFinite(size) && size > 0
      ? Math.round(size)
      : 240;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="${s}" height="${s}">${avatarBody(config)}</svg>`;
  return svgUrl(svg);
}

/**
 * 换装选择器网格用的方形缩略图 data URI。
 * - hairStyle：头肩胸像，戴该发型（base 决定脸/发色/衣服上下文）
 * - hairColor：该发色的圆形色板 + 发丝剪影
 * - face：脸部特写（仅头部放大）
 * - outfit：躯干预览穿该衣服（头部用默认发型做上下文）
 */
export function renderPartPreview(
  kind: "hairStyle" | "hairColor" | "face" | "outfit",
  id: string,
  base?: Partial<AvatarConfig>,
): string {
  if (kind === "hairStyle" && HAIR_ART[id]) return HAIR_ART[id].thumb;
  if (kind === "face" && FACE_ART[id]) return FACE_ART[id].thumb;
  if (kind === "outfit" && OUTFIT_ART[id]) return OUTFIT_ART[id].thumb;
  const ctx = resolveConfig(base);
  if (kind === "hairColor") {
    const swatch = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="120" height="120">${hairColorSwatch(pickColorId(id))}</svg>`;
    return svgUrl(swatch);
  }
  let viewBox = "32 4 172 172";
  let preview: AvatarConfig = ctx;
  if (kind === "hairStyle") {
    viewBox = "28 4 184 184";
    preview = { ...ctx, hairStyle: pickId(HAIR_STYLES, id, DEFAULT_AVATAR.hairStyle) };
  } else if (kind === "face") {
    preview = { ...ctx, face: pickId(FACES, id, DEFAULT_AVATAR.face) };
  } else {
    viewBox = "30 76 164 164";
    preview = {
      ...ctx,
      outfit: pickId(OUTFITS, id, DEFAULT_AVATAR.outfit),
      hairStyle: DEFAULT_AVATAR.hairStyle,
    };
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="120" height="120">${avatarBody(preview)}</svg>`;
  return svgUrl(svg);
}