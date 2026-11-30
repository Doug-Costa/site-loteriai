// "Top winners": jogadores mais perto de ganhar o próximo prêmio (evento SSE `top_winners` / snapshot.topWinners).
// Mesma regra usada em /live, isolada aqui para o /livepos.

export type Card = number[][];
export type CloseWinner = {
  ticketId?: string; playerName?: string; targetPrize?: string; minNumbersLeft?: number;
  missing?: number[]; missingNumbers?: number[]; linesCompleted?: number; fullTicket?: Card;
};
export type RankedWinner = { item: CloseWinner; key: string; left: number; missing: number[] };

/** Ordena do mais perto de ganhar para o mais longe; `stage` = prêmio em disputa (1, 2 ou 3). */
export function rankTopWinners(items: CloseWinner[], balls: Set<number>, stage: number): RankedWinner[] {
  const seen = new Map<string, number>();
  return (Array.isArray(items) ? items : []).map((item, index) => {
    const ticketId = String(item.ticketId || "").trim();
    const cardKey = item.fullTicket?.flat().join("-") || `${item.playerName || "jogador"}-${index}`;
    const baseKey = `${ticketId || item.playerName || "jogador"}-${cardKey}`;
    const occurrence = seen.get(baseKey) || 0;
    seen.set(baseKey, occurrence + 1);
    const sourceMissing = toBalls(item.missingNumbers || item.missing);
    const missing = sourceMissing.filter(number => !balls.has(number));
    const left = item.fullTicket?.length ? leftOnCard(item.fullTicket, balls, stage) : sourceMissing.length ? missing.length : closeLeft(item);
    const completed = !item.fullTicket?.length && sourceMissing.length > 0 && missing.length === 0;
    return { item, index, left, missing, completed, key: `${baseKey}-${occurrence}` };
  })
    .filter(candidate => !candidate.completed)
    .sort((a, b) => a.left - b.left || a.index - b.index)
    .map(({ item, key, left, missing }) => ({ item, key, left, missing }));
}

function leftOnCard(card: Card, balls: Set<number>, stage: number) {
  const rows = card.map(row => row.filter(number => number > 0 && !balls.has(number)).length).sort((a, b) => a - b);
  if (stage === 1) return rows[0] ?? 0;
  if (stage === 2) return (rows[0] ?? 0) + (rows[1] ?? 0);
  return rows.reduce((total, value) => total + value, 0);
}
function closeLeft(item: CloseWinner) {
  const value = Number(item.minNumbersLeft);
  return Number.isFinite(value) ? value : (item.missingNumbers || item.missing || []).length;
}
function toBalls(value: unknown) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(Number).filter(number => Number.isInteger(number) && number >= 1 && number <= 90))];
}
