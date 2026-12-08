"use client";

import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import type { Draw } from "@/lib/types";
import { useNow, useRefillWhenLow } from "@/lib/use-home-data";
import { Countdown } from "./countdown";
import { t, tf, money, LOCALE } from "@/lib/i18n";

const colors = ["purple", "red", "gold"];
// Casas marcadas da cartelinha decorativa (índices 0–14 de uma grade 5×3).
const marks = [[0, 3, 6, 9, 13], [1, 4, 7, 10, 12], [2, 5, 8, 11, 14]];

export function MiniCard({ variant = 0 }: { variant?: number }) {
  const marked = marks[variant % marks.length];
  return (
    <div className={`mini-card ${colors[variant % colors.length]}`} aria-hidden>
      <b>BINGO</b>
      <span>{Array.from({ length: 15 }, (_, i) => <i key={i} className={marked.includes(i) ? "on" : ""} />)}</span>
    </div>
  );
}

/**
 * Próximos sorteios da home. Os dados vêm do cache do servidor (até 5 min);
 * aqui filtramos pelo relógio a cada segundo: quando o horário de um sorteio
 * passa, ele some e o próximo da lista entra no lugar.
 */
export function DrawList({ draws, loading, error, limit = 3, onRefill }: {
  draws: Draw[];
  loading: boolean;
  error: string;
  limit?: number;
  onRefill?: () => void;
}) {
  const now = useNow();
  const upcoming = draws.filter(draw => new Date(draw.scheduledAt).getTime() > now);
  useRefillWhenLow(upcoming.length, limit, !loading, onRefill ?? noop);

  return (
    <section className="panel draws-panel">
      <div className="panel-title"><h2><CalendarDays />{t("Próximos sorteios")}</h2><Link href="/draws">{t("Ver todos")} <ChevronRight /></Link></div>
      <div className="draw-rows">
        {loading && <div className="draw-feedback"><div className="loader" /><span>{t("Buscando sorteios...")}</span></div>}
        {!loading && error && <div className="draw-feedback error-state"><strong>{t("API indisponível")}</strong><span>{error}</span></div>}
        {!loading && !error && !upcoming.length && <div className="draw-feedback"><strong>{t("Nenhum sorteio disponível")}</strong><span>{t("Novas rodadas aparecerão aqui.")}</span></div>}
        {upcoming.slice(0, limit).map((draw, i) => (
          <article className="draw-row" key={draw.id}>
            <MiniCard variant={i} />
            <div className="draw-copy">
              <h3>{draw.room?.name || tf("Sorteio #{id}", { id: draw.id.slice(0, 5) })}</h3>
              <div className="mini-prizes"><span>1ª <b>{money(prize(draw,1))}</b></span><span>2ª <b>{money(prize(draw,2))}</b></span><span>3ª <b>{money(prize(draw,3))}</b></span></div>
              <strong>Total {money(prize(draw,1) + prize(draw,2) + prize(draw,3) + drawJackpot(draw))}</strong>
              {drawJackpot(draw) > 0 && <em>{t("+ Jackpot")} {money(drawJackpot(draw))}</em>}
              <small>{new Date(draw.scheduledAt).toLocaleString(LOCALE, { weekday: "short", hour: "2-digit", minute: "2-digit" })}</small>
            </div>
            <Countdown date={draw.scheduledAt} />
            <Link className="row-action" href={`/draws?select=${draw.id}`} aria-label={t("Ver sorteio")}><ChevronRight /></Link>
          </article>
        ))}
      </div>
    </section>
  );
}

function noop() {}
function safeNumber(value: unknown) { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; }
function prize(draw: Draw, line: 1|2|3) {
  const source = draw as Draw & Record<string, unknown>;
  return safeNumber(source[`prizeLine${line}`] ?? source[`prize${line}`] ?? source[`value_prize${line}`]);
}
function drawJackpot(draw: Draw) {
  const source = draw as Draw & Record<string, unknown>;
  const jackpot = source.jackpot as { currentAmount?: unknown; baseAmount?: unknown } | undefined;
  return safeNumber(source.jackpotAmount ?? source.value_jackpot ?? jackpot?.currentAmount ?? jackpot?.baseAmount);
}
