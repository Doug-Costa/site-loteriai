// Dados da home (próximos sorteios, pozo acumulado e ganhadores recentes).
//
// O servidor Next busca GET /bingo/tvapp/home-summary no backend no máximo a
// cada 5 min (HOME_REVALIDATE) e guarda no cache dele; os jogadores que abrem
// a home leem esse cache via /api/home, sem bater no backend.
// O cache pode ter até ~5 min, então quem mostra os sorteios precisa filtrar
// pelo relógio (ver useHomeData/upcoming): sorteio cujo horário passou some e
// o próximo da lista entra no lugar. Por isso guardamos até 10 sorteios.

import type { Draw } from "./types";

export const HOME_REVALIDATE = 300;

export type HomeWinner = { id: string; name: string; line: string; prize: number; drawAt: string; room?: string };
export type HomeData = { updatedAt: string; jackpot: number | null; draws: Draw[]; winners: HomeWinner[] };

export async function loadHomeData(): Promise<HomeData> {
  const base = process.env.NEXT_PUBLIC_API_URL;
  const roomId = process.env.NEXT_PUBLIC_ROOM_ID || "room-001";
  if (!base) throw new Error("NEXT_PUBLIC_API_URL não configurada.");

  // ── home-summary: DESCOMENTAR quando o backend tiver GET /bingo/tvapp/home-summary
  // const response = await fetch(`${base}/bingo/tvapp/home-summary?roomId=${encodeURIComponent(roomId)}`, {
  //   next: { revalidate: HOME_REVALIDATE, tags: ["home-summary"] },
  // });
  // if (response.ok) {
  //   const data = await response.json();
  //   return {
  //     updatedAt: String(data.updatedAt ?? new Date().toISOString()),
  //     jackpot: Number(data.jackpot) > 0 ? Number(data.jackpot) : null,
  //     draws: Array.isArray(data.draws) ? data.draws : [],
  //     winners: Array.isArray(data.winners) ? data.winners : [],
  //   };
  // }

  // Sem /home-summary: só os próximos sorteios (pozo e ganhadores ficam com
  // os exemplos de components/home-page.tsx).
  const fallback = await fetch(`${base}/bingo/tvapp/next-draws`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId }),
    next: { revalidate: HOME_REVALIDATE, tags: ["home-summary"] },
  });
  if (!fallback.ok) throw new Error("upstream");
  const draws = await fallback.json();
  return { updatedAt: new Date().toISOString(), jackpot: null, draws: Array.isArray(draws) ? draws : [], winners: [] };
}
