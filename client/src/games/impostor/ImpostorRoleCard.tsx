import { useState } from "react";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import type { ImpostorPrivateState } from "../../net/types.ts";

interface ImpostorRoleCardProps {
  privateState: ImpostorPrivateState | null;
  defaultHidden?: boolean;
}

function RoleCardBody({
  hidden,
  isImpostor,
  secret,
}: {
  hidden: boolean;
  isImpostor: boolean;
  secret?: string;
}) {
  if (hidden) {
    return (
      <div className="role-hidden-box">
        <p className="muted-text">
          Rol oculto para evitar miradas indiscretas. Toca{" "}
          <strong>Mostrar</strong> cuando nadie mire tu pantalla.
        </p>
      </div>
    );
  }

  if (isImpostor) {
    return (
      <div className="stack-xs">
        <div className="role-headline role-headline-impostor">
          Eres el IMPOSTOR
        </div>
        <p className="role-desc">
          No conoces el secreto. Escucha atentamente las pistas de los demás,
          disimula y trata de pasar desapercibido.
        </p>
      </div>
    );
  }

  return (
    <div className="stack-xs">
      <div className="role-headline role-headline-crew">Eres INOCENTE</div>
      <div className="secret-box">
        <span className="secret-label">El secreto es</span>
        <strong className="secret-value">{secret ?? "—"}</strong>
      </div>
      <p className="role-desc">
        Da pistas relacionadas sin decir el secreto de forma demasiado obvia.
      </p>
    </div>
  );
}

export function ImpostorRoleCard({
  privateState,
  defaultHidden = false,
}: ImpostorRoleCardProps) {
  const [hidden, setHidden] = useState(defaultHidden);

  if (!privateState || privateState.role === null) {
    return (
      <Card variant="subtle">
        <div className="card-header">
          <span className="section-eyebrow">Tu rol</span>
          <span className="badge badge-muted">Espectador</span>
        </div>
        <p className="muted-text">
          Estás observando esta ronda. Podrás jugar en la siguiente.
        </p>
      </Card>
    );
  }

  const isImpostor = privateState.role === "impostor";
  const cardModifier = hidden
    ? "role-card-hidden"
    : isImpostor
      ? "role-card-impostor"
      : "role-card-crew";

  return (
    <Card className={`role-card ${cardModifier}`} aria-label="Tu rol secreto">
      <div className="card-header">
        <span className="section-eyebrow">Tu rol secreto</span>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setHidden((prev) => !prev)}
        >
          {hidden ? "Mostrar" : "Ocultar"}
        </Button>
      </div>
      <RoleCardBody
        hidden={hidden}
        isImpostor={isImpostor}
        secret={privateState.secret}
      />
    </Card>
  );
}
