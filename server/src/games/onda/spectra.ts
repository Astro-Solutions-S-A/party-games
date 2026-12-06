export interface OndaSpectrum {
  readonly id: string;
  readonly leftLabel: string;
  readonly rightLabel: string;
}

/**
 * Built-in deck of 50 varied Spanish opposite-pair spectra on a 0-100 scale (ADR-014).
 */
export const ONDA_SPECTRA: readonly OndaSpectrum[] = [
  { id: "frio-caliente", leftLabel: "Frío", rightLabel: "Caliente" },
  { id: "malo-bueno", leftLabel: "Malo", rightLabel: "Bueno" },
  { id: "lento-rapido", leftLabel: "Lento", rightLabel: "Rápido" },
  { id: "barato-caro", leftLabel: "Barato", rightLabel: "Caro" },
  { id: "aburrido-divertido", leftLabel: "Aburrido", rightLabel: "Divertido" },
  { id: "triste-feliz", leftLabel: "Triste", rightLabel: "Feliz" },
  { id: "silencioso-ruidoso", leftLabel: "Silencioso", rightLabel: "Ruidoso" },
  { id: "pequeno-grande", leftLabel: "Pequeño", rightLabel: "Grande" },
  { id: "ligero-pesado", leftLabel: "Ligero", rightLabel: "Pesado" },
  { id: "facil-dificil", leftLabel: "Fácil", rightLabel: "Difícil" },
  { id: "comun-raro", leftLabel: "Común", rightLabel: "Raro" },
  { id: "antiguo-moderno", leftLabel: "Antiguo", rightLabel: "Moderno" },
  { id: "seguro-peligroso", leftLabel: "Seguro", rightLabel: "Peligroso" },
  { id: "saludable-danino", leftLabel: "Saludable", rightLabel: "Dañino" },
  { id: "dulce-salado", leftLabel: "Dulce", rightLabel: "Salado" },
  { id: "suave-aspero", leftLabel: "Suave", rightLabel: "Áspero" },
  { id: "feo-bonito", leftLabel: "Feo", rightLabel: "Bonito" },
  { id: "villano-heroe", leftLabel: "Villano", rightLabel: "Héroe" },
  { id: "sobrevalorado-infravalorado", leftLabel: "Sobrevalorado", rightLabel: "Infravalorado" },
  { id: "inutil-util", leftLabel: "Inútil", rightLabel: "Útil" },
  { id: "fragil-resistente", leftLabel: "Frágil", rightLabel: "Resistente" },
  { id: "oscuro-luminoso", leftLabel: "Oscuro", rightLabel: "Luminoso" },
  { id: "seco-humedo", leftLabel: "Seco", rightLabel: "Húmedo" },
  { id: "desordenado-ordenado", leftLabel: "Desordenado", rightLabel: "Ordenado" },
  { id: "cobarde-valiente", leftLabel: "Cobarde", rightLabel: "Valiente" },
  { id: "egoista-generoso", leftLabel: "Egoísta", rightLabel: "Generoso" },
  { id: "serio-gracioso", leftLabel: "Serio", rightLabel: "Gracioso" },
  { id: "temporal-eterno", leftLabel: "Temporal", rightLabel: "Eterno" },
  { id: "invisible-llamativo", leftLabel: "Invisible", rightLabel: "Llamativo" },
  { id: "artificial-natural", leftLabel: "Artificial", rightLabel: "Natural" },
  { id: "amargo-sabroso", leftLabel: "Amargo", rightLabel: "Sabroso" },
  { id: "olvidable-iconico", leftLabel: "Olvidable", rightLabel: "Icónico" },
  { id: "obligacion-placer", leftLabel: "Obligación", rightLabel: "Placer" },
  { id: "infantil-adulto", leftLabel: "Infantil", rightLabel: "Adulto" },
  { id: "secreto-publico", leftLabel: "Secreto", rightLabel: "Público" },
  { id: "simple-complejo", leftLabel: "Simple", rightLabel: "Complejo" },
  { id: "calma-caos", leftLabel: "Calma", rightLabel: "Caos" },
  { id: "humilde-lujoso", leftLabel: "Humilde", rightLabel: "Lujoso" },
  { id: "mal-olor-buen-olor", leftLabel: "Mal olor", rightLabel: "Buen olor" },
  { id: "mal-regalo-gran-regalo", leftLabel: "Mal regalo", rightLabel: "Gran regalo" },
  { id: "culpable-inocente", leftLabel: "Culpable", rightLabel: "Inocente" },
  { id: "mal-habito-buen-habito", leftLabel: "Mal hábito", rightLabel: "Buen hábito" },
  { id: "incomodo-comodo", leftLabel: "Incómodo", rightLabel: "Cómodo" },
  { id: "poco-etico-muy-etico", leftLabel: "Poco ético", rightLabel: "Muy ético" },
  { id: "mala-cita-gran-cita", leftLabel: "Mala primera cita", rightLabel: "Gran primera cita" },
  { id: "ficcion-realidad", leftLabel: "Ficción", rightLabel: "Realidad" },
  { id: "peor-superpoder-mejor-superpoder", leftLabel: "Peor superpoder", rightLabel: "Mejor superpoder" },
  { id: "dificil-explicar-facil-explicar", leftLabel: "Difícil de explicar", rightLabel: "Fácil de explicar" },
  { id: "local-mundial", leftLabel: "Local", rightLabel: "Mundial" },
  { id: "comida-hospital-alta-cocina", leftLabel: "Comida de hospital", rightLabel: "Alta cocina" },
] as const;

/**
 * Draws a spectrum that has not been used yet in the current match and records its id.
 * If the entire deck is somehow exhausted (very large matches), resets the used set as fallback.
 */
export function drawSpectrum(
  usedIds: Set<string>,
  random: () => number = Math.random,
): OndaSpectrum {
  let available = ONDA_SPECTRA.filter((s) => !usedIds.has(s.id));
  if (available.length === 0) {
    usedIds.clear();
    available = [...ONDA_SPECTRA];
  }
  const index = Math.min(available.length - 1, Math.floor(random() * available.length));
  const picked = available[index];
  usedIds.add(picked.id);
  return picked;
}
