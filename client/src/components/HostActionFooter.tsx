import type { ReactNode } from "react";
import { Card } from "./Card.tsx";

interface HostActionFooterProps {
  isHost: boolean;
  waitingText: string;
  children: ReactNode;
}

export function HostActionFooter({
  isHost,
  waitingText,
  children,
}: HostActionFooterProps) {
  return (
    <section className="action-footer">
      {isHost ? (
        <div className="stack-sm">{children}</div>
      ) : (
        <Card variant="subtle" className="text-center">
          <p className="muted-text">{waitingText}</p>
        </Card>
      )}
    </section>
  );
}
