import { Card } from "../../components/Card.tsx";

export function VeintiunoGuideCard() {
  return (
    <Card variant="subtle">
      <h3 className="card-title">Cómo se juega</h3>
      <ul className="veintiuno-rules">
        <li>
          Empiezas con una carta oculta y una visible. Todos piden a la vez:
          «Otra» o «Me planto».
        </li>
        <li>Si pasas de 21, solo tú lo sabes: plántate y disimula.</li>
        <li>
          Con 12 a 20 visibles, la mesa vota si te pasaste. Con 11 o menos no se
          vota, y con 21 o más ya te pasaste (0 puntos).
        </li>
      </ul>
      <h3 className="card-title">Puntos</h3>
      <dl className="veintiuno-points">
        <dt>Total 21 / 20 / 19</dt>
        <dd>20 / 15 / 10</dd>
        <dt>17 o 18 / 16 o menos</dt>
        <dd>5 / 0</dd>
        <dt>No te pasaste y la mesa creyó que sí</dt>
        <dd>+5 extra</dd>
        <dt>Te pasaste y no te pillaron</dt>
        <dd>10</dd>
        <dt>Te pasaste y te pillaron</dt>
        <dd>−5</dd>
        <dt>Cada voto acertado</dt>
        <dd>+2</dd>
      </dl>
    </Card>
  );
}
