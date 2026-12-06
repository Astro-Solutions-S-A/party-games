import type { ReactNode } from "react";

export type BannerVariant = "info" | "danger" | "warning" | "success";

interface BannerProps {
  variant: BannerVariant;
  role?: "status" | "alert";
  ariaLive?: "polite" | "assertive";
  onClose?: () => void;
  closeLabel?: string;
  children: ReactNode;
}

export function Banner({
  variant,
  role,
  ariaLive,
  onClose,
  closeLabel = "Cerrar",
  children,
}: BannerProps) {
  const resolvedRole = role ?? (variant === "danger" ? "alert" : "status");

  return (
    <div
      className={`banner banner-${variant}`}
      role={resolvedRole}
      aria-live={ariaLive}
    >
      {children}
      {onClose && (
        <button
          type="button"
          className="banner-close"
          onClick={onClose}
          aria-label={closeLabel}
        >
          ×
        </button>
      )}
    </div>
  );
}
