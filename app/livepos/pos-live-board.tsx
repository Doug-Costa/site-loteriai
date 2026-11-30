"use client";

// Tela ao vivo do bilhete POS (/livepos, fase "live"), no layout da arte web da Loteria I:
//   [ pozo + prêmios + data/hora ] [ bolilla sorteada + últimas + 90 números ] [ mis billetes (lista) ]
// No celular empilha: pozo + prêmios (3 lado a lado) → bolilla/90 números → lista de cartelas.

import { memo, useEffect, useState, type ReactNode } from "react";
import { CalendarDays, Clock3, Dices, Radio, Target, Ticket, Volume2, VolumeX } from "lucide-react";
import { t, tf, money, LOCALE } from "@/lib/i18n";
import { rankTopWinners, type CloseWinner } from "@/lib/top-winners";
import "./pos-live-board.css";

type Card = number[][];
type BoardCard = { id: string; numbers: Card };
type Prizes = { line1: number; line2: number; line3: number };

const PRIZE_TITLE = ["", "1ª LINHA", "2 LINHAS", "CARTELA CHEIA"];
const PRIZE_PHRASE = ["", "DA LINHA", "DAS DUAS LINHAS", "DA CARTELA CHEIA"];
const PRIZE_SIZE = [0, 5, 10, 15];
/** Quantas das últimas bolas aparecem em vermelho (as mais antigas ficam em azul). */
const RECENT = 8;

/** Valor no formato da arte: "Gs. 600.000". */
const gs = (value: number) => value > 0 ? money(value).replace(/^₲\s*/, "Gs. ") : "—";

export function PosLiveBoard({ current, balls, ballSet, cardBalls, cards, prizes, jackpot, topWinners, myTicketId, wonLines, ticketLabel, drawAt, soundOn, onToggleSound }: {
  current: number;
  balls: number[];
  ballSet: Set<number>;
  cardBalls: Set<number>;
  cards: BoardCard[];
  prizes: Prizes;
  jackpot: number;
  topWinners: CloseWinner[];
  myTicketId: string;
  wonLines: number[];
  ticketLabel: string;
  drawAt?: string;
  soundOn: boolean;
  onToggleSound: () => void;
}) {
  const lastBalls = balls.slice(-5).reverse();
  const recent = new Set(balls.slice(-RECENT));
  const tone = (n: number) => n === current ? "current" : recent.has(n) ? "red" : "blue";
  const nextLine = [1, 2, 3].find(line => !wonLines.includes(line)) ?? 0;
  const prizeValues = [0, prizes.line1, prizes.line2, prizes.line3];

  const rows = cards
    .map((card, index) => ({ card, index, missing: nextLine ? missingFor(card.numbers, cardBalls, nextLine) : 0 }))
    .sort((a, b) => a.missing - b.missing || a.index - b.index);
  const missing = rows.length && nextLine ? rows[0].missing : null;

  let alert = t("BOA SORTE!");
  if (missing !== null && cardBalls.size > 0) {
    const prize = t(PRIZE_PHRASE[nextLine]);
    alert = missing === 0 ? t("VOCÊ COMPLETOU! AGUARDE A CONFIRMAÇÃO")
      : missing === 1 ? tf("FALTA 1 NÚMERO {prize}!", { prize })
      : tf("FALTAM {n} NÚMEROS {prize}!", { n: missing, prize });
  }

  const [open, setOpen] = useState<string | null>(null);
  const ranked = rankTopWinners(topWinners, ballSet, nextLine || 3).slice(0, 8);
  const lastKey = lastBalls.join("-");

  return (
    <section className="lp-board">
      {/* ── Prêmios ──────────────────────────────────────── */}
      <aside className="lp-prizes">
        <div className="lp-pozo">
          <Laurel className="lp-laurel-l" />
          <h3>{t("POZO ACUMULADO")}</h3>
          <b className="lp-money">{gs(jackpot)}</b>
          <Laurel className="lp-laurel-r" />
        </div>
        <div className="lp-prize-list">
          {[1, 2, 3].map(line => (
            <div key={line} className={`lp-prize${wonLines.includes(line) ? " won" : ""}${line === nextLine ? " next" : ""}`}>
              <h4>{t(PRIZE_TITLE[line])}</h4>
              <b className="lp-money">{gs(prizeValues[line])}</b>
            </div>
          ))}
        </div>
        <DrawMeta drawAt={drawAt} />
      </aside>

      {/* ── Setor 1: bolilla sorteada ─────────────────────── */}
      <section className="lp-sector lp-draw">
        <span className="lp-live"><Radio />{t("AO VIVO")}</span>
        <button className={`lp-sound ${soundOn ? "on" : ""}`} onClick={onToggleSound} aria-label={soundOn ? t("Desativar som") : t("Ativar som")} title={soundOn ? t("Desativar som") : t("Ativar som")}>
          {soundOn ? <Volume2 /> : <VolumeX />}
        </button>
        <h2 className="lp-title"><Sprig /><span>{t("BOLA SORTEADA")}</span><Sprig flip /></h2>
        <div className="lp-stage">
          <i className="lp-rays" aria-hidden />
          <Laurel className="lp-laurel-l" />
          <div className="lp-mega" key={`ball-${current}`}><span>{current || "—"}</span></div>
          <Laurel className="lp-laurel-r" />
        </div>
        <h3 className="lp-subtitle"><span>{t("ÚLTIMAS BOLAS")}</span></h3>
        <div className="lp-last" key={lastKey}>
          {lastBalls.length
            ? lastBalls.map((number, index) => <b className={`lp-ball ${index % 2 ? "blue" : "red"}`} style={{ ["--i" as string]: index }} key={`${number}-${index}`}>{number}</b>)
            : <b className="lp-ball empty">—</b>}
        </div>
        <img className="lp-deco lp-deco-globe" src="/assets/loteriai/globo-sorteio.webp" alt="" aria-hidden />
        <img className="lp-deco lp-deco-flower" src="/assets/loteriai/lapacho.webp" alt="" aria-hidden />
      </section>

      {/* ── Setor 2: as 90 bolas ──────────────────────────── */}
      <section className="lp-sector lp-history">
        <SectorTitle icon="/assets/loteriai/trevo.webp" title={t("NÚMEROS SORTEADOS")} extra={<><b>{balls.length}</b>/90</>} />
        <div className="lp-grid90">
          {Array.from({ length: 90 }, (_, index) => index + 1).map(number => (
            <span className={ballSet.has(number) ? tone(number) : ""} key={number}>{number}</span>
          ))}
        </div>
        <div className="lp-progress" aria-hidden><i style={{ width: `${balls.length / 90 * 100}%` }} /></div>
      </section>

      {/* ── Setor 3: top winners ──────────────────────────── */}
      <section className="lp-sector lp-top">
        <SectorTitle icon="/assets/loteriai/trofeu.webp" title={t("TOP GANHADORES")} extra={nextLine ? t(PRIZE_TITLE[nextLine]) : undefined} />
        {ranked.length ? (
          <ol className="lp-top-list">
            {ranked.map(({ item, key, left, missing: winnerMissing }, rank) => {
              const mine = Boolean(myTicketId) && String(item.ticketId || "") === myTicketId;
              const total = PRIZE_SIZE[nextLine] || 15;
              const filled = Math.round(Math.max(0, total - left) / total * 5);
              return (
                <li key={key} className={`lp-top-row${rank < 3 ? ` medal-${rank + 1}` : ""}${left <= 1 ? " hot" : ""}${mine ? " mine" : ""}`} style={{ ["--i" as string]: rank }}>
                  <span className="lp-rank">{rank + 1}</span>
                  <span className="lp-top-who">
                    <b>{item.playerName || t("Jogador")}{mine && <em> · {t("VOCÊ")}</em>}</b>
                    <small>{t("CUPOM")} {String(item.ticketId || "").slice(-6) || "—"}</small>
                  </span>
                  {winnerMissing.length && winnerMissing.length <= 5
                    ? <span className="lp-top-missing">{winnerMissing.map(number => <i key={number}>{String(number).padStart(2, "0")}</i>)}</span>
                    : <span className="lp-missing"><b>{left}</b><span className="lp-boxes">{[0, 1, 2, 3, 4].map(i => <i key={i} className={i < filled ? "on" : ""} />)}</span></span>}
                </li>
              );
            })}
          </ol>
        ) : <p className="lp-top-empty"><img src="/assets/loteriai/trofeu.webp" alt="" />{t("Aguardando jogadores próximos de ganhar...")}</p>}
      </section>
      {/* ── Setor 4: meus cartões ─────────────────────────── */}
      <section className="lp-sector lp-tickets">
        <SectorTitle icon="/assets/loteriai/pote-premio.webp" title={t("MEUS BILHETES")} extra={tf("{n} ATIVOS", { n: cards.length })} />
        <div className="lp-table">
          <div className="lp-thead"><span><Ticket />{t("CUPOM")}</span><span><Dices />{t("NÚMEROS")}</span><span>{t("FALTAM")}</span></div>
          <div className="lp-thead lp-thead-2" aria-hidden><span><Ticket />{t("CUPOM")}</span><span><Dices />{t("NÚMEROS")}</span><span>{t("FALTAM")}</span></div>
          {rows.map(({ card, index, missing: rowMissing }) => (
            <TicketRow
              key={card.id}
              card={card.numbers}
              index={index}
              coupon={couponFor(ticketLabel, index)}
              balls={cardBalls}
              tone={tone}
              missing={rowMissing}
              total={PRIZE_SIZE[nextLine] || 15}
              open={open === card.id}
              onToggle={() => setOpen(value => value === card.id ? null : card.id)}
            />
          ))}
        </div>
        {cards.length > 0 && <div className={`lp-alert${missing !== null && missing <= 1 ? " hot" : ""}`}><Target /><b>{alert}</b></div>}
      </section>

    </section>
  );
}

const TicketRow = memo(function TicketRow({ card, index, coupon, balls, tone, missing, total, open, onToggle }: {
  card: Card; index: number; coupon: string; balls: Set<number>; tone: (n: number) => string;
  missing: number; total: number; open: boolean; onToggle: () => void;
}) {
  const best = bestRow(card, balls);
  const filled = Math.round(Math.max(0, total - missing) / total * 5);
  return (
    <div className={`lp-row${open ? " open" : ""}`}>
      <button className="lp-row-main" onClick={onToggle} aria-expanded={open}>
        <span className="lp-coupon">{coupon}</span>
        <span className="lp-row-name">{t("CARTELA")} {String(index + 1).padStart(2, "0")}</span>
        <span className="lp-chips">
          {best.map(number => <i key={number} className={balls.has(number) ? tone(number) : ""}>{String(number).padStart(2, "0")}</i>)}
        </span>
        <span className="lp-missing" title={tf("FALTAM {n}", { n: missing })}>
          <b>{missing}</b>
          <span className="lp-boxes">{[0, 1, 2, 3, 4].map(i => <i key={i} className={i < filled ? "on" : ""} />)}</span>
        </span>
      </button>
      {open && (
        <div className="lp-card-grid">
          {card.flat().map((number, i) => (
            <span key={i} className={number === 0 ? "free" : balls.has(number) ? tone(number) : ""}>{number || "★"}</span>
          ))}
        </div>
      )}
    </div>
  );
});

function SectorTitle({ icon, title, extra }: { icon: string; title: string; extra?: ReactNode }) {
  return (
    <h2 className="lp-sector-title">
      <img src={icon} alt="" aria-hidden />
      <span>{title}</span>
      {extra !== undefined && <em>{extra}</em>}
    </h2>
  );
}

function DrawMeta({ drawAt }: { drawAt?: string }) {
  const [clock, setClock] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setClock(new Date());
    update();
    const timer = window.setInterval(update, 30000);
    return () => window.clearInterval(timer);
  }, []);
  const scheduled = drawAt && Number.isFinite(Date.parse(drawAt)) ? new Date(drawAt) : null;
  const date = scheduled || clock;
  const day = date ? date.toLocaleDateString(LOCALE, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "—";
  const hour = date ? `${date.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" })} h` : "--:--";
  return (
    <div className="lp-meta">
      <div className="lp-meta-date"><CalendarDays /><p><small>{t("DATA")}</small><b>{day.charAt(0).toUpperCase() + day.slice(1)}</b></p></div>
      <div className="lp-meta-row">
        <div><Clock3 /><p><small>{t("HORA")}</small><b>{hour}</b></p></div>
        <div><Dices /><p><small>{t("JOGO")}</small><b>Bingo 1–90</b></p></div>
      </div>
    </div>
  );
}

/** Ramo de louro dourado (lado esquerdo; o direito é espelhado via CSS). */
function Laurel({ className }: { className: string }) {
  // folhas em pares ao longo de um caule curvo; a de fora aponta para cima/esquerda, a de dentro para cima/direita
  const leaves = Array.from({ length: 8 }, (_, i) => {
    const k = i / 7;
    const y = 118 - k * 106;
    const x = 40 - Math.sin(k * Math.PI * .8) * 16 + k * 6;
    return { x, y, s: 1 - k * .35 };
  });
  return (
    <svg className={`lp-laurel ${className}`} viewBox="0 0 70 130" aria-hidden>
      <defs>
        <linearGradient id="lp-gold-leaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3bf" /><stop offset=".45" stopColor="#f0c24a" /><stop offset="1" stopColor="#a86f12" />
        </linearGradient>
      </defs>
      <path d={`M${leaves[0].x} 128 ${leaves.map(l => `L${l.x.toFixed(1)} ${l.y.toFixed(1)}`).join(" ")}`} fill="none" stroke="#a8730f" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      {leaves.map(({ x, y, s }, i) => (
        <g key={i} fill="url(#lp-gold-leaf)" stroke="#8f600c" strokeWidth=".7">
          <ellipse cx={x - 9 * s} cy={y - 4 * s} rx={10 * s} ry={4.2 * s} transform={`rotate(35 ${x - 9 * s} ${y - 4 * s})`} />
          {i < 7 && <ellipse cx={x + 8 * s} cy={y - 6 * s} rx={9.5 * s} ry={4 * s} transform={`rotate(-55 ${x + 8 * s} ${y - 6 * s})`} />}
        </g>
      ))}
      <ellipse cx={leaves[7].x + 2} cy={leaves[7].y - 8} rx="4" ry="9" fill="url(#lp-gold-leaf)" stroke="#8f600c" strokeWidth=".7" transform={`rotate(15 ${leaves[7].x + 2} ${leaves[7].y - 8})`} />
    </svg>
  );
}

function Sprig({ flip }: { flip?: boolean }) {
  return (
    <svg className={`lp-sprig${flip ? " flip" : ""}`} viewBox="0 0 40 20" aria-hidden>
      <path d="M2 10 H36" stroke="#b07a18" strokeWidth="2" strokeLinecap="round" />
      {[10, 20, 30].map(x => <g key={x} fill="#e0a92e"><ellipse cx={x} cy="5" rx="5" ry="2.4" transform={`rotate(-30 ${x} 5)`} /><ellipse cx={x} cy="15" rx="5" ry="2.4" transform={`rotate(30 ${x} 15)`} /></g>)}
    </svg>
  );
}

function couponFor(ticketLabel: string, index: number) {
  const base = /^\d+$/.test(ticketLabel) ? ticketLabel.padStart(6, "0") : ticketLabel;
  return base || String(index + 1).padStart(6, "0");
}

/** Linha da cartela mais perto de completar (sem a estrela). */
function bestRow(card: Card, balls: Set<number>) {
  let best: number[] = [];
  let bestMissing = Infinity;
  for (const row of card) {
    const numbers = row.filter(number => number > 0);
    const rowMissing = numbers.filter(number => !balls.has(number)).length;
    if (rowMissing < bestMissing) { best = numbers; bestMissing = rowMissing; }
  }
  return best;
}

/** Quantos números faltam nesta cartela para o prêmio `line` (1 = uma linha, 2 = duas linhas, 3 = cartela cheia). */
function missingFor(card: Card, balls: Set<number>, line: number) {
  const perRow = card.map(row => row.filter(number => number > 0 && !balls.has(number)).length).sort((a, b) => a - b);
  if (line === 1) return perRow[0] ?? 0;
  if (line === 2) return (perRow[0] ?? 0) + (perRow[1] ?? 0);
  return perRow.reduce((sum, value) => sum + value, 0);
}
