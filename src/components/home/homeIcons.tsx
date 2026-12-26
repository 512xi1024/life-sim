/**
 * 首页图标注册表。
 *
 * 现在全部是 CSS 画的占位图标（色块 + 单字），后续替换成你自己画的图标时：
 * 1. 把图标文件放到 `public/icons/`（或任意可访问路径）；
 * 2. 在 `HOME_ICON_ASSETS` 里填上对应路径，例如 `daily: "/icons/daily.png"`；
 * 3. 不用改任何调用处——有路径就渲染图片，没有就继续用占位。
 *
 * 建议图标规格（可按需调整）：方形、主体居中、四周留 8%~10% 透明边；
 * 按钮里的图标显示尺寸是 28px~40px，2 倍图即可。
 */

import type { CSSProperties } from "react";

export type HomeIconName =
  | "profile"
  | "daily"
  | "projects"
  | "moments"
  | "collection"
  | "friends"
  | "record"
  | "decorate"
  | "settings"
  | "sound"
  | "soundOff"
  | "ambient"
  | "ambientOff"
  | "quest"
  | "collapse"
  | "study"
  | "dressup";

/** 填了路径的图标会渲染为图片；留空则使用下面的 CSS 占位 */
export const HOME_ICON_ASSETS: Partial<Record<HomeIconName, string>> = {
  daily: "/ui/home/daily.webp",
  projects: "/ui/home/projects.webp",
  moments: "/ui/home/moments.webp",
  collection: "/ui/home/collection.webp",
  friends: "/ui/home/friends.webp",
  record: "/ui/home/record.webp",
  decorate: "/ui/home/decorate.webp",
  settings: "/ui/home/settings.svg",
  sound: "/ui/home/sound.svg",
  soundOff: "/ui/home/sound.svg",
  ambient: "/ui/home/sound.svg",
  ambientOff: "/ui/home/sound.svg",
};

interface Placeholder {
  /** 占位用的单字 */
  glyph: string;
  /** 色相（0-360），用于生成占位色块 */
  hue: number;
}

const PLACEHOLDERS: Record<HomeIconName, Placeholder> = {
  profile: { glyph: "我", hue: 18 },
  daily: { glyph: "委", hue: 105 },
  projects: { glyph: "图", hue: 200 },
  moments: { glyph: "瞬", hue: 345 },
  collection: { glyph: "藏", hue: 42 },
  friends: { glyph: "友", hue: 265 },
  record: { glyph: "记", hue: 14 },
  decorate: { glyph: "布", hue: 160 },
  settings: { glyph: "设", hue: 30 },
  sound: { glyph: "音", hue: 140 },
  soundOff: { glyph: "静", hue: 20 },
  ambient: { glyph: "林", hue: 135 },
  ambientOff: { glyph: "寂", hue: 25 },
  quest: { glyph: "令", hue: 95 },
  collapse: { glyph: "收", hue: 30 },
  study: { glyph: "学", hue: 210 },
  dressup: { glyph: "装", hue: 320 },
};

interface HomeIconProps {
  name: HomeIconName;
  /** 显示边长（px） */
  size?: number;
  className?: string;
}

export function HomeIcon({ name, size = 30, className }: HomeIconProps) {
  const src = HOME_ICON_ASSETS[name];
  if (src) {
    return (
      <img
        src={src}
        alt=""
        aria-hidden
        draggable={false}
        className={`home-icon-img${className ? ` ${className}` : ""}`}
        style={{ width: size, height: size }}
      />
    );
  }
  const placeholder = PLACEHOLDERS[name];
  return (
    <span
      aria-hidden
      className={`home-icon-ph${className ? ` ${className}` : ""}`}
      style={
        {
          width: size,
          height: size,
          fontSize: Math.round(size * 0.52),
          "--icon-hue": placeholder.hue,
        } as CSSProperties
      }
    >
      {placeholder.glyph}
    </span>
  );
}
