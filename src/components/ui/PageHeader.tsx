import { ThemeToggle } from "./Shell";
import { UserChip } from "./UserChip";
import { NotificationBell } from "./NotificationBell";
import { SearchButton } from "./CommandPalette";

export function PageHeader({ eyebrow, title, sub, actions, crumb }: {
  eyebrow?: string; title?: React.ReactNode; sub?: string; actions?: React.ReactNode; crumb?: React.ReactNode;
}) {
  return (
    <div className="head">
      <div style={{ minWidth: 0 }}>
        {crumb}
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        {title && <h1>{title}</h1>}
        {sub && <div className="sub">{sub}</div>}
      </div>
      <div className="head-r">{actions}<SearchButton /><NotificationBell /><ThemeToggle /><UserChip /></div>
    </div>
  );
}
