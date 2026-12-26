import {
  BookHeart,
  CheckSquare,
  Gem,
  Home,
  Map as MapIcon,
  Settings,
  UserRound,
  Users,
} from "lucide-react";
import { NavLink } from "react-router-dom";

const NAV_ITEMS = [
  { to: "/", label: "房间", icon: Home, end: true },
  { to: "/daily", label: "日常", icon: CheckSquare, end: false },
  { to: "/projects", label: "项目", icon: MapIcon, end: false },
  { to: "/moments", label: "瞬间", icon: BookHeart, end: false },
  { to: "/collection", label: "收藏", icon: Gem, end: false },
  { to: "/friends", label: "好友", icon: Users, end: false },
  { to: "/profile", label: "档案", icon: UserRound, end: false },
  { to: "/settings", label: "设置", icon: Settings, end: false },
];

/** 主导航：横屏为左侧竖排导航栏，竖屏自动变为底部标签栏（由 CSS 控制） */
export function Navigation() {
  return (
    <nav className="app-nav" aria-label="主导航">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
          aria-label={label}
        >
          <Icon size={21} strokeWidth={2} aria-hidden />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
