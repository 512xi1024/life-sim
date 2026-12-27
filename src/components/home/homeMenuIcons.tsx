/**
 * 首页左侧木牌菜单的手绘风小图标（内联 SVG，暖棕描边 + 低饱和点色）。
 * 仅装饰用途，全部 aria-hidden；尺寸由 CSS `.hh-menu-icon` 控制。
 */
import type { ReactNode } from "react";

const ICONS: Record<string, ReactNode> = {
  daily: (
    <>
      <ellipse cx="16" cy="27" rx="8" ry="2.4" fill="#d8b78a" stroke="none" />
      <path d="M16 26V14" fill="none" />
      <path d="M16 18.5C10.5 18.5 7 15.6 6.2 10.4c5.2-.6 9 2.4 9.8 8.1Z" fill="#a9c27a" />
      <path d="M16 15.5c4.6 0 7.8-2.5 8.6-7.2-4.6-.5-7.9 2.2-8.6 7.2Z" fill="#c3d692" />
      <circle cx="16" cy="14" r="1.6" fill="#f2c46b" />
    </>
  ),
  study: (
    <>
      <path
        d="M16 9.6C12.7 7 8.8 6.4 4.6 7.6v14.2c4.2-1.2 8.1-.6 11.4 2 3.3-2.6 7.2-3.2 11.4-2V7.6C23.2 6.4 19.3 7 16 9.6Z"
        fill="#cfe1c4"
      />
      <path d="M16 9.6v14.2" fill="none" />
      <path d="M7.6 11.5c1.8 0 3.3.3 4.7 1M7.6 14.6c1.8 0 3.3.3 4.7 1M20.4 11.5c1.8 0 3.3.3 4.7 1M20.4 14.6c1.8 0 3.3.3 4.7 1" fill="none" strokeWidth="1.4" opacity="0.55" />
    </>
  ),
  notebook: (
    <>
      <path d="M11.5 12.4h9l1 4h-11Z" fill="#e7cfae" />
      <path d="M9.4 16.4h13.2v7.4a3 3 0 0 1-3 3h-7.2a3 3 0 0 1-3-3Z" fill="#f6ead3" />
      <path d="M13.2 18.2v6.4M18.8 18.2v6.4" fill="none" strokeWidth="1.4" opacity="0.4" />
      <path d="M16 12.4c0-4.2 2.4-6.6 6-6.6 0 3.8-2.3 6.6-6 6.6Z" fill="#a9c27a" />
      <path d="M16 12.4c-.6-2.8-2.3-4.3-5-5" fill="none" strokeWidth="1.4" />
    </>
  ),
  journal: (
    <>
      <rect x="7" y="5" width="18" height="22" rx="2.8" fill="#dbaa74" />
      <path d="M11 5v22" fill="none" />
      <rect x="14.5" y="8.5" width="7" height="8.5" rx="1.4" fill="#fbf1dc" strokeWidth="1.4" />
      <path d="M18 10.4l.9 1.8 2 .3-1.4 1.4.3 2-1.8-1-1.8 1 .3-2-1.4-1.4 2-.3Z" fill="#c95b3c" stroke="none" />
      <path d="M13.5 21.5h8" fill="none" strokeWidth="1.6" />
    </>
  ),
  projects: (
    <>
      <rect x="5" y="6.6" width="22" height="20.4" rx="3" fill="#fbf3df" />
      <path d="M5 12.4h22" fill="none" />
      <path d="M8 6.6h16a3 3 0 0 1 3 3v2.8H5V9.6a3 3 0 0 1 3-3Z" fill="#d98a5f" />
      <path d="M10.6 4.6v4M21.4 4.6v4" fill="none" />
      <g fill="#c9a878" stroke="none">
        <circle cx="11" cy="17.6" r="1.45" />
        <circle cx="16" cy="17.6" r="1.45" />
        <circle cx="21" cy="17.6" r="1.45" />
        <circle cx="11" cy="22.2" r="1.45" />
        <circle cx="16" cy="22.2" r="1.45" />
      </g>
    </>
  ),
  moments: (
    <>
      <path d="M8 14v10.8A1.8 1.8 0 0 0 9.8 26.6h12.4a1.8 1.8 0 0 0 1.8-1.8V14Z" fill="#f6ead3" />
      <path d="M5.4 15.6 16 5.6l10.6 10Z" fill="#d98a5f" />
      <rect x="13.6" y="18.4" width="4.8" height="8.2" rx="1" fill="#c98f5e" strokeWidth="1.4" />
      <circle cx="16" cy="13.2" r="1.7" fill="#fff7e6" stroke="none" />
    </>
  ),
  collection: (
    <>
      <rect x="5" y="6.5" width="22" height="19" rx="2.8" fill="#f9efdb" />
      <rect x="8.6" y="10" width="14.8" height="12" rx="1.2" fill="#cfe1ee" strokeWidth="1.4" />
      <path d="M9.8 20.2 14 14.6l3 3.2 2.2-2.4 3.8 4.8Z" fill="#a9c27a" strokeWidth="1.3" />
      <circle cx="19.6" cy="13.2" r="1.5" fill="#f2c46b" stroke="none" />
    </>
  ),
  photowall: (
    <>
      <g transform="rotate(-6 16 16)">
        <rect x="7" y="6.4" width="18" height="20.6" rx="1.8" fill="#fffaf0" />
        <rect x="9.6" y="9.4" width="12.8" height="10.2" fill="#cfe0ec" strokeWidth="1.3" />
        <path d="M10 19l3.4-4 2.6 2.6 2-1.8 2.6 3.2Z" fill="#a9c27a" strokeWidth="1.2" />
        <path d="M10 23h12" fill="none" strokeWidth="1.6" />
      </g>
      <circle cx="15.4" cy="6" r="2.1" fill="#d95f4a" />
    </>
  ),
  dressup: (
    <>
      <rect x="6" y="14" width="20" height="12.4" rx="2.2" fill="#f0c98f" />
      <rect x="4" y="10.4" width="24" height="5.8" rx="2" fill="#e0ad6d" />
      <path d="M16 10.4v16" fill="none" />
      <path d="M16 10.4c-2.6-5.2-8.2-4.6-7.4-1 .5 2.4 4.4 2.4 7.4 1Z" fill="#e7a1a1" />
      <path d="M16 10.4c2.6-5.2 8.2-4.6 7.4-1-.5 2.4-4.4 2.4-7.4 1Z" fill="#e7a1a1" />
    </>
  ),
  friends: (
    <>
      <path
        d="M16 25.8c-6.5-4.6-9.6-7.8-9.6-11.6 0-3.2 2.2-5.4 5.1-5.4 1.8 0 3.3.9 4.5 2.4 1.2-1.5 2.7-2.4 4.5-2.4 2.9 0 5.1 2.2 5.1 5.4 0 3.8-3.1 7-9.6 11.6Z"
        fill="#e9a2a4"
      />
      <path d="M25 7.4l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z" fill="#f2c46b" stroke="none" />
    </>
  ),
};

export function HomeMenuIcon({ name }: { name: string }) {
  const icon = ICONS[name] ?? ICONS.daily;
  return (
    <svg
      className="hh-menu-icon-svg"
      viewBox="0 0 32 32"
      fill="none"
      stroke="#6b4a2b"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {icon}
    </svg>
  );
}
