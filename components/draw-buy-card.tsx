"use client";

// Card de compra de um sorteio: usado na página /draws e no modal
// "Comprá sin salir del en vivo" da tela ao vivo, para as duas ficarem iguais.

import { ChevronRight, Ticket } from "lucide-react";
import type { Draw } from "@/lib/types";
import { Countdown } from "./countdown";
import { MiniCard } from "./draw-list";
import { t, money, LOCALE } from "@/lib/i18n";

const MAX = 100;

export function DrawBuyCard({ draw, index, quantity, onQuantity, busy, onBuy, buyLabel = t("Comprar tickets") }: {
  draw: Draw;
  index: number;
  quantity: number;
  onQuantity: (value: number) => void;
  busy: boolean;
  onBuy: () => void;
  buyLabel?: string;
}) {
  const at = new Date(draw.scheduledAt);
  const price = Number(draw.ticketPrice || 0);
  const jackpot = drawJackpot(draw);
  const set = (value: number) => onQuantity(Math.min(MAX, Math.max(1, value || 1)));
  return (
    <article className="draw-card panel">
      <MiniCard variant={index} />
      <span className="live-tag">{t("Inscrições abertas")}</span>
      <h2 className="draw-when">
        {at.toLocaleDateString(LOCALE, { dateStyle: "long" })}
        <span>{t("às")} <b>{at.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" })}</b></span>
      </h2>
      <div className="draw-prize-list">
        <span><small>{t("1º prêmio")}</small><b>{money(drawPrize(draw, 1))}</b></span>
        <span><small>{t("2º prêmio")}</small><b>{money(drawPrize(draw, 2))}</b></span>
        <span><small>{t("3º prêmio")}</small><b>{money(drawPrize(draw, 3))}</b></span>
      </div>
      <div className="prize">
        <small>{t("Total de prêmios")}</small>
        <strong>{money(drawPrize(draw, 1) + drawPrize(draw, 2) + drawPrize(draw, 3) + jackpot)}</strong>
        {jackpot > 0 && <em>{t("Jackpot:")} {money(jackpot)}</em>}
      </div>
      <Countdown date={draw.scheduledAt} compact />
      <div className="quantity-picker">
        <span>{t("Quantidade de tickets")}</span>
        <div className="quick-quantities">
          {[5, 10, 20, 30, 50].map(value => (
            <button className={quantity === value ? "active" : ""} type="button" onClick={() => set(value)} key={value}>{value}</button>
          ))}
        </div>
        <div>
          <button type="button" onClick={() => set(quantity - 1)} aria-label={t("Diminuir quantidade")}>−</button>
          <input type="number" inputMode="numeric" min="1" max={MAX} value={quantity} onChange={e => set(Number(e.target.value))} aria-label={t("Quantidade de tickets")} />
          <button type="button" onClick={() => set(quantity + 1)} aria-label={t("Aumentar quantidade")}>+</button>
        </div>
      </div>
      <div className="purchase-total"><span>{quantity} × {money(price)}</span><strong>Total: {money(quantity * price)}</strong></div>
      <button className="btn btn-gold wide" onClick={onBuy} disabled={busy}>
        <Ticket />{busy ? t("Comprando...") : buyLabel}<ChevronRight />
      </button>
    </article>
  );
}

function safeNumber(value: unknown) { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; }
export function drawPrize(draw: Draw, line: 1 | 2 | 3) {
  const source = draw as Draw & Record<string, unknown>;
  return safeNumber(source[`prizeLine${line}`] ?? source[`prize${line}`] ?? source[`value_prize${line}`]);
}
export function drawJackpot(draw: Draw) {
  const source = draw as Draw & Record<string, unknown>;
  const jackpot = source.jackpot as { currentAmount?: unknown; baseAmount?: unknown } | undefined;
  return safeNumber(source.jackpotAmount ?? source.value_jackpot ?? jackpot?.currentAmount ?? jackpot?.baseAmount);
}
