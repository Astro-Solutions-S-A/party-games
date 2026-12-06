import { useState } from "react";
import type { ImpostorPrivateState } from "../../net/types.ts";

interface ImpostorRoleCardProps {
  privateState: ImpostorPrivateState | null;
  defaultHidden?: boolean;
}

export function ImpostorRoleCard({
  privateState,
  defaultHidden = false,
}: ImpostorRoleCardProps) {
  const [hidden, setHidden] = useState(defaultHidden);

  if (!privateState || privateState.role === null) {
    return (
      <section className="card card-subtle">
        <div className="card-header">
          <span className="section-eyebrow">Tu rol</span>
          <span className="badge badge-muted">Espectador</span>
        </div>
        <p className="muted-text">
          Estás observando esta ronda. Podrás jugar en la siguiente.
        </p>
      </section>
    );
  }

  const isImpostor = privateState.role === "impostor";

  return (
    <section
      className={`card role-card ${
        hidden
          ? "role-card-hidden"
          : isImpostor
            ? "role-card-impostor"
            : "role-card-crew"
      }`}
      aria-label="Tu rol secreto"
    >
      <div className="card-header">
        <span className="section-eyebrow">Tu rol secreto</span>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => setHidden((prev) => !prev)}
        >
          {hidden ? "Mostrar" : "Ocultar"}
        </button>
      </div>

      {hidden ? (
        <div className="role-hidden-box">
          <p className="muted-text">
            Rol oculto para evitar miradas indiscretas. Toca{" "}
            <strong>Mostrar</strong> cuando nadie mire tu pantalla.
          </p>
        </div>
      ) : isImpostor ? (
        <div className="stack-xs">
          <div className="role-headline role-headline-impostor">
            Eres el IMPOSTOR
          </div>
          <p className="role-desc">
            No conoces el secreto. Escucha atentamente las pistas de los demás,
            disimula y trata de pasar desapercibido.
          </p>
        </div>
      ) : (
        <div className="stack-xs">
          <div className="role-headline role-headline-crew">Eres INOCENTE</div>
          <div className="secret-box">
            <span className="secret-label">El secreto es</span>
            <strong className="secret-value">{privateState.secret ?? "—"}</strong>
          </div>
          <p className="role-desc">
            Da pistas relacionadas sin decir el secreto de forma demasiado obvia.
          </p>
        </div>
      )}
    </section>
  );
}
