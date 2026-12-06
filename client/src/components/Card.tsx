import type { HTMLAttributes, ReactNode } from "react";

export type CardVariant =
  | "default"
  | "subtle"
  | "warning"
  | "info"
  | "success"
  | "impostor";

interface CardProps extends HTMLAttributes<HTMLElement> {
  variant?: CardVariant;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default: "",
  subtle: "card-subtle",
  warning: "card-alert-warning",
  info: "card-alert-info",
  success: "card-alert-success",
  impostor: "card-alert-impostor",
};

export function Card({
  variant = "default",
  className,
  children,
  ...rest
}: CardProps) {
  const classes = ["card", VARIANT_CLASSES[variant], className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <section className={classes} {...rest}>
      {children}
    </section>
  );
}
