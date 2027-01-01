"use client";

import { Button as BaseButton } from "@base-ui/react/button";
import styles from "./Button.module.css";

export interface ButtonLook {
  /** solid (black), accent (blue), outline, ghost (no box until hovered) or danger (red). */
  variant?: "solid" | "accent" | "outline" | "ghost" | "danger";
  /** sm for dialogs and rows, md for page headers. */
  size?: "sm" | "md";
  /** A square button holding just an icon; give it an aria-label. */
  icon?: boolean;
}

/** The button look as a class name, for links and Base UI triggers that should match. */
export function buttonClass(
  { variant = "outline", size = "md", icon = false }: ButtonLook = {},
  extra?: string,
): string {
  return [styles.button, styles[variant], styles[size], icon && styles.icon, extra]
    .filter(Boolean)
    .join(" ");
}

type Props = Omit<BaseButton.Props, "className"> & ButtonLook & { className?: string };

/** The app's button, on Base UI's. */
export function Button({ variant, size, icon, className, ...props }: Props) {
  return <BaseButton className={buttonClass({ variant, size, icon }, className)} {...props} />;
}
