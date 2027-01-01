"use client";

import { daysBetween, localDay } from "@/components/deadlines/dates";
import { formatClock, remainingAt, useNow, useTimer } from "@/components/timer/TimerProvider";
import { Menu } from "@/components/ui/Menu";
import {
  CalendarIcon,
  ChevronIcon,
  ClockIcon,
  MoonIcon,
  SlidersIcon,
} from "@/components/ui/icons";
import { useTheme } from "@/components/usePrefs";
import { useShell } from "./ShellContext";
import styles from "./Shell.module.css";

/**
 * The foot of the sidebar: the nearest deadline and the days left to it, opening a menu with
 * the deadlines, focus timer, theme and settings. While the timer runs with its window hidden,
 * the time left shows above it.
 */
export function AccountMenu({
  onMenu,
  onNavigate,
}: {
  onMenu: (open: boolean) => void;
  /** Something was opened from the menu, so a floating sidebar can go. */
  onNavigate: () => void;
}) {
  const { deadlines, now, openDeadlines, openSettings } = useShell();
  const [theme, setTheme] = useTheme();
  const { state, settings, open: timerOpen, alert, toggleOpen } = useTimer();
  const tick = useNow(state.status === "running", 1000);
  const clock = settings ? formatClock(remainingAt(state, settings, tick)) : "";

  const today = localDay(now);
  const upcoming = deadlines.filter((d) => d.due >= today);
  const next = upcoming[0];
  const days = next ? daysBetween(today, next.due) : null;
  const left = days === 0 ? "today" : days === 1 ? "1 day" : `${days} days`;

  return (
    <div className={styles.foot}>
      {state.status !== "idle" && !timerOpen && (
        <button
          className={styles.ticking}
          data-alert={alert ? "" : undefined}
          onClick={() => {
            toggleOpen();
            onNavigate();
          }}
          aria-label={`Focus timer, ${clock} left. Show it`}
        >
          <ClockIcon size={15} />
          <span className={styles.itemText}>
            {state.status === "paused" ? "Timer paused" : "Focus timer"}
          </span>
          <span className={styles.clock}>{clock}</span>
        </button>
      )}
      <Menu.Root modal={false} onOpenChange={onMenu}>
        <Menu.Trigger
          className={styles.account}
          aria-label={`${next ? `${next.title}, ${left}. ` : "No deadlines. "}Deadlines, timer, theme and settings`}
        >
          <span className={styles.leaf} data-long={(days ?? 0) > 99 || undefined} aria-hidden>
            <span />
            <span suppressHydrationWarning>{days ?? new Date(now).getDate()}</span>
          </span>
          <span className={styles.accountText}>
            <span className={styles.accountTitle}>{next ? next.title : "No deadlines"}</span>
            {next && <span className={styles.accountDays}>· {left}</span>}
          </span>
          <ChevronIcon size={14} />
        </Menu.Trigger>
        <Menu.Popup side="top" align="center" sideOffset={8} className={styles.accountPopup}>
          <Menu.Item
            icon={<CalendarIcon />}
            value={upcoming.length || undefined}
            onClick={() => {
              onNavigate();
              openDeadlines();
            }}
          >
            Deadlines
          </Menu.Item>
          <Menu.Separator />
          <Menu.Item
            icon={<ClockIcon />}
            value={clock}
            onClick={() => {
              onNavigate();
              toggleOpen();
            }}
          >
            {timerOpen ? "Hide focus timer" : "Focus timer"}
          </Menu.Item>
          <Menu.Item
            icon={<MoonIcon />}
            value={theme === "dark" ? "Dark" : "Light"}
            closeOnClick={false}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            Theme
          </Menu.Item>
          <Menu.Item
            icon={<SlidersIcon />}
            onClick={() => {
              onNavigate();
              openSettings();
            }}
          >
            Settings
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    </div>
  );
}
