import type { ReactNode } from "react";

interface PanelCardProps {
  title?: string;
  icon?: ReactNode;
  headerRight?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

export function PanelCard({
  title,
  icon,
  headerRight,
  className = "",
  bodyClassName = "",
  children,
}: PanelCardProps) {
  return (
    <section
      className={`bg-m3-surface-container border border-m3-outline-variant/60 rounded-[24px] flex flex-col min-h-0 min-w-0 transition-colors ${className}`}
    >
      {(title || headerRight) && (
        <header className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {icon && <span className="text-raven-accent shrink-0">{icon}</span>}
            {title && (
              <h2 className="text-[13px] font-semibold text-raven-text tracking-tight truncate">
                {title}
              </h2>
            )}
          </div>
          {headerRight && <div className="shrink-0 flex items-center gap-2">{headerRight}</div>}
        </header>
      )}
      <div className={`flex-1 min-h-0 min-w-0 px-4 pb-3.5 ${title || headerRight ? "" : "pt-3.5"} ${bodyClassName}`}>
        {children}
      </div>
    </section>
  );
}
