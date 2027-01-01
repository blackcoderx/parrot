"use client";

import { Menu as BaseMenu } from "@base-ui/react/menu";
import styles from "./Menu.module.css";

/** The app's menu, on Base UI's: `Menu.Root` and `Menu.Trigger` come straight from it. */

/** The floating list: wraps Base UI's portal, positioner and popup. */
function Popup({
  side = "bottom",
  align = "end",
  sideOffset = 4,
  className,
  children,
}: {
  side?: "top" | "bottom";
  align?: "start" | "end" | "center";
  sideOffset?: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <BaseMenu.Portal>
      <BaseMenu.Positioner
        className={styles.positioner}
        side={side}
        align={align}
        sideOffset={sideOffset}
      >
        <BaseMenu.Popup className={`${styles.popup} ${className ?? ""}`}>{children}</BaseMenu.Popup>
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  );
}

type ItemProps = Omit<BaseMenu.Item.Props, "className"> & {
  icon?: React.ReactNode;
  /** A quiet value at the right edge, e.g. a count. */
  value?: React.ReactNode;
  danger?: boolean;
};

function Item({ icon, value, danger, children, ...props }: ItemProps) {
  return (
    <BaseMenu.Item className={styles.item} data-danger={danger || undefined} {...props}>
      {icon}
      <span className={styles.text}>{children}</span>
      {value !== undefined && <span className={styles.value}>{value}</span>}
    </BaseMenu.Item>
  );
}

function RadioItem({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <BaseMenu.RadioItem value={value} className={styles.item} closeOnClick>
      <span className={styles.text}>{children}</span>
      <BaseMenu.RadioItemIndicator>✓</BaseMenu.RadioItemIndicator>
    </BaseMenu.RadioItem>
  );
}

function Separator() {
  return <BaseMenu.Separator className={styles.separator} />;
}

export const Menu = {
  Root: BaseMenu.Root,
  Trigger: BaseMenu.Trigger,
  RadioGroup: BaseMenu.RadioGroup,
  Popup,
  Item,
  RadioItem,
  Separator,
};
