import { motion, type HTMLMotionProps } from "framer-motion";
import type { ReactNode } from "react";
import { cx } from "../../utils/cx";

type Variant = "primary" | "terracotta" | "ghost" | "soft" | "danger" | "danger-ghost";

interface ButtonProps extends Omit<HTMLMotionProps<"button">, "children"> {
  variant?: Variant;
  size?: "md" | "sm";
  block?: boolean;
  children: ReactNode;
}

/** 统一按钮：点击轻微缩放（Framer Motion），并遵循全局 reducedMotion 配置 */
export function Button({
  variant = "ghost",
  size = "md",
  block = false,
  className,
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <motion.button
      type="button"
      whileTap={disabled ? undefined : { scale: 0.96 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={cx("btn", `btn-${variant}`, size === "sm" && "btn-sm", block && "btn-block", className)}
      disabled={disabled}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
