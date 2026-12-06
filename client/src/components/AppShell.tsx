import type { ReactNode } from "react";

interface AppShellProps {
  header?: ReactNode;
  topSlot?: ReactNode;
  centered?: boolean;
  screenKey?: string;
  children: ReactNode;
}

export function AppShell({
  header,
  topSlot,
  centered = false,
  screenKey,
  children,
}: AppShellProps) {
  return (
    <div className="app-shell">
      {header && (
        <header className="app-shell-header">
          <div className="app-shell-header-inner">{header}</div>
        </header>
      )}

      <main className={`app-shell-main${centered ? " is-centered" : ""}`}>
        {topSlot}
        <div
          key={screenKey}
          className={`app-shell-content${screenKey ? " screen-transition" : ""}`}
          data-app-shell-content=""
        >
          {children}
        </div>
      </main>
    </div>
  );
}
