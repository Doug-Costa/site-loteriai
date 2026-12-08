
'use client';

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  BadgeCheck,
  ChevronRight,
  Gift,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
  Users,
  WalletCards,
  Zap,
} from 'lucide-react';
import { Header } from './header';
import { AuthModal } from './auth-modal';
import { DrawList } from './draw-list';
import { useApp } from './app-provider';
import { SiteFooter } from './site-footer';
import { telegramLogin } from '@/lib/api';
import { theme, THEME_ID } from '@/lib/theme';
import { LoteriaiHero } from './loteriai-hero';
import { t, tf, money, LOCALE, IS_PYG } from '@/lib/i18n';
import { useHomeData } from '@/lib/use-home-data';
import type { HomeWinner } from '@/lib/home-data';

// Próximos sorteios vêm do backend via cache de 5 min do servidor Next
// (lib/home-data.ts, /api/home).
//
// POZO E GANADORES — AGUARDANDO A ROTA NO BACKEND:
// enquanto GET /bingo/tvapp/home-summary não existir, o pozo e os ganhadores
// usam os valores de exemplo abaixo. Para ativar os dados reais:
//   1) descomente o bloco "home-summary" em lib/home-data.ts;
//   2) em HomePage, troque as linhas "EXEMPLO" pelas comentadas "REAL".
const todayAt = (h: number, m: number) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString(); };
const EXAMPLE_JACKPOT = IS_PYG ? 250000000 : 25000;
const EXAMPLE_WINNERS: HomeWinner[] = IS_PYG ? [
  { id: 'ex1', name: 'María G.', line: '3', prize: 100000000, drawAt: todayAt(15, 42) },
  { id: 'ex2', name: 'José R.', line: '2', prize: 10000000, drawAt: todayAt(13, 18) },
  { id: 'ex3', name: 'Laura M.', line: '1', prize: 2000000, drawAt: todayAt(11, 5) },
] : [
  { id: 'ex1', name: 'Flávia G.', line: '3', prize: 5000, drawAt: todayAt(15, 42) },
  { id: 'ex2', name: 'Carlos A.', line: '2', prize: 2000, drawAt: todayAt(13, 18) },
  { id: 'ex3', name: 'Marcos S.', line: '1', prize: 1000, drawAt: todayAt(11, 5) },
];

export function HomePage() {
  const { user, openAuth, setUser } = useApp();
  const searchParams = useSearchParams();
  const home = useHomeData();
  const jackpot = money(EXAMPLE_JACKPOT); // EXEMPLO
  const winners = EXAMPLE_WINNERS; // EXEMPLO
  // const jackpot = home.data?.jackpot ? money(home.data.jackpot) : home.loading ? '…' : '—'; // REAL
  // const winners = (home.data?.winners ?? []).slice(0, 3); // REAL

  // Efeito para login automático via Telegram ou Seamless
  useEffect(() => {
    const telegramId = searchParams.get('telegramId');
    const affiliate = searchParams.get('affiliate');

    // Salva código de afiliado, se presente
    if (affiliate) {
      localStorage.setItem('bingo_affiliate_id', affiliate);
    }

    // Se já estiver logado (token no localStorage) ou já tem usuário, não faz nada
    if (user || localStorage.getItem('bingo_token')) {
      return;
    }

    // Login via token direto de parceiro (Seamless) não é tratado aqui: ele
    // só funciona em /live?token=..., que abre sem menu (ver app-provider.tsx
    // e lib/api-seanless.ts). Um token de parceiro colado na home não deve
    // dar acesso ao site completo.
    const performLogin = async () => {
      if (!telegramId) return;
      try {
        const authData = await telegramLogin(telegramId);
        setUser(authData);
        // Remove o parâmetro da URL para não ficar exposto
        const url = new URL(window.location.href);
        url.searchParams.delete('telegramId');
        window.history.replaceState({}, '', url.toString());
      } catch (error) {
        console.error('Falha no login automático:', error);
        // Se falhar, não redireciona, apenas mostra erro (opcional)
      }
    };

    performLogin();
  }, [searchParams, user, setUser]);

  // Função "Comprar"
  const buy = () => (user ? location.assign('/draws') : openAuth('register'));

  return (
    <>
      <div className="ambient">
        <i />
        <i />
        <i />
      </div>
      <main className="site-shell">
        <Header />
        <section className="hero-grid">
          {THEME_ID === 'loteriai' ? <LoteriaiHero onBuy={buy} jackpot={jackpot} /> : (
            <article className="hero">
              <div className="hero-content">
                <p className="eyebrow">
                  <Sparkles /> {t('TODO DIA É DIA DE SORTE')}
                </p>
                <h1>
                  {t('A sua sorte')}<br />
                  <em>{t('pode mudar')}</em>
                  <br />
                  <span>{t('hoje!')}</span>
                </h1>
                <p>
                  {t('Diversão que')} <b>{t('premia de verdade.')}</b>
                </p>
                <button className="btn btn-gold hero-button" onClick={buy}>
                  <Ticket />
                  {t('Comprar tickets')} <ChevronRight />
                </button>
              </div>
              <div className="float-ball ball blue b1">11</div>
              <div className="float-ball ball red b2">30</div>
              <div className="float-ball ball purple b3">90</div>
              <div className="hero-dots">
                <i />
                <i className="active" />
                <i />
              </div>
            </article>
          )}
          <DrawList draws={home.data?.draws ?? []} loading={home.loading} error={home.error} onRefill={home.reload} />
        </section>

        <section className="benefit-grid">
          <article className="benefit jackpot">
            <Trophy />
            <div>
              <small>{t('Jackpot acumulado')}</small>
              <strong>{jackpot}</strong>
            </div>
          </article>
          <article className="benefit">
            <ShieldCheck />
            <div>
              <strong>{t('100% seguro')}</strong>
              <small>{t('Seus dados sempre protegidos')}</small>
            </div>
          </article>
          <article className="benefit">
            <Zap />
            <div>
              <strong>{t('Pagamentos rápidos')}</strong>
              <small>{t('Prêmios pagos via PIX')}</small>
            </div>
          </article>
          <article className="benefit">
            <Gift />
            <div>
              <strong>{t('Super promoções')}</strong>
              <small>{t('Mais chances de ganhar')}</small>
            </div>
          </article>
        </section>

        <section className="lower-grid">
          <article className="panel winners">
            <div className="panel-title">
              <h2>
                <Trophy />
                {t('Últimos ganhadores')}
              </h2>
              <button>{t('Ver todos')}</button>
            </div>
            {winners.map((winner, i) => (
              <div className="winner-row" key={winner.id}>
                <span className={`avatar av${i + 1}`}>{winner.name.charAt(0)}</span>
                <strong>{winner.name}</strong>
                <span>{prizeName(winner)}</span>
                <b>{money(winner.prize)}</b>
                <small>{whenLabel(winner.drawAt)}</small>
              </div>
            ))}
            {!home.loading && !winners.length && (
              <div className="winner-row winner-empty"><span>{t('Os ganhadores dos próximos sorteios aparecerão aqui.')}</span></div>
            )}
            <div className="crowd">
              <div>
                <Users />
                <b>+10.000</b>
                <small>{t('jogadores online')}</small>
              </div>
              <div>
                <BadgeCheck />
                <b>{t('Sorteios')}</b>
                <small>{t('todos os dias')}</small>
              </div>
              <div>
                <WalletCards />
                <b>{t('Prêmios')}</b>
                <small>{t('milionários')}</small>
              </div>
            </div>
          </article>
          <article className="buy-card">
            <div>
              <p className="eyebrow">{t('SUA CHANCE COMEÇA AQUI')}</p>
              <h2>
                {t('Compre seus')}
                <br />
                {t('tickets')}
              </h2>
              <p>
                {t('Escolha seus números')}
                <br />
                {t('e boa sorte!')}
              </p>
              <button className="btn btn-gold" onClick={buy}>
                <Ticket />
                {t('Comprar agora')}
              </button>
            </div>
            <div className="ticket-stack">
              <i />
              <i />
              <i />
            </div>
          </article>
          <article className="promo-card" id="promocoes">
            {theme.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="promo-logo" src={theme.logo} alt={theme.siteName} />
            ) : (
              <>
                <span>♛</span>
                <h2>
                  BINGO
                  <br />
                  <em>SHOW</em>
                </h2>
              </>
            )}
            <p>
              {t('Muito mais que um jogo,')}
              <br />
              <b>{t('uma experiência!')}</b>
            </p>
            <Link className="neon-button" href="/draws">
              {t('Jogue agora!')}
            </Link>
          </article>
        </section>
        <SiteFooter />
      </main>
      <AuthModal />
    </>
  );
}

function prizeName(winner: HomeWinner) {
  const line = String(winner.line).toLowerCase();
  if (line === '3' || line.includes('bingo') || line.includes('cheia')) return t('Bingo');
  const n = line.match(/[12]/)?.[0];
  return n ? tf('{n}ª Linha', { n }) : winner.line;
}

function whenLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  const day = (d: Date) => d.toDateString();
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (day(date) === day(today)) return tf('Hoje, {time}', { time });
  if (day(date) === day(yesterday)) return tf('Ontem, {time}', { time });
  return date.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit' }) + ', ' + time;
}

/*

"use client";

import Link from "next/link";
import { BadgeCheck, ChevronRight, Gift, ShieldCheck, Sparkles, Ticket, Trophy, Users, WalletCards, Zap } from "lucide-react";
import { Header } from "./header";
import { AuthModal } from "./auth-modal";
import { DrawList } from "./draw-list";
import { useApp } from "./app-provider";
import { SiteFooter } from "./site-footer";

const winners = [
  ["Flávia G.", "Bingo Especial", "R$ 5.000,00", "Hoje às 15:42"],
  ["Carlos A.", "Bingo da Tarde", "R$ 2.000,00", "Hoje às 13:18"],
  ["Marcos S.", "Bingo da Manhã", "R$ 1.000,00", "Hoje às 11:05"]
];

export function HomePage() {
  const { user, openAuth } = useApp();
  const buy = () => user ? location.assign("/draws") : openAuth("register");
  return <>
    <div className="ambient"><i /><i /><i /></div>
    <main className="site-shell">
      <Header />
      <section className="hero-grid">
        <article className="hero">
          <div className="hero-content">
            <p className="eyebrow"><Sparkles /> TODO DIA É DIA DE SORTE</p>
            <h1>A sua sorte<br /><em>pode mudar</em><br /><span>hoje!</span></h1>
            <p>Diversão que <b>premia de verdade.</b></p>
            <button className="btn btn-gold hero-button" onClick={buy}><Ticket />Comprar tickets <ChevronRight /></button>
          </div>
          <div className="float-ball ball blue b1">11</div><div className="float-ball ball red b2">30</div><div className="float-ball ball purple b3">90</div>
          <div className="hero-dots"><i /><i className="active" /><i /></div>
        </article>
        <DrawList />
      </section>

      <section className="benefit-grid">
        <article className="benefit jackpot"><Trophy /><div><small>Jackpot acumulado</small><strong>R$ 25.000,00</strong></div></article>
        <article className="benefit"><ShieldCheck /><div><strong>100% seguro</strong><small>Seus dados sempre protegidos</small></div></article>
        <article className="benefit"><Zap /><div><strong>Pagamentos rápidos</strong><small>Prêmios pagos via PIX</small></div></article>
        <article className="benefit"><Gift /><div><strong>Super promoções</strong><small>Mais chances de ganhar</small></div></article>
      </section>

      <section className="lower-grid">
        <article className="panel winners">
          <div className="panel-title"><h2><Trophy />Últimos ganhadores</h2><button>Ver todos</button></div>
          {winners.map((winner, i) => <div className="winner-row" key={winner[0]}>
            <span className={`avatar av${i + 1}`}>{winner[0][0]}</span><strong>{winner[0]}</strong><span>{winner[1]}</span><b>{winner[2]}</b><small>{winner[3]}</small>
          </div>)}
          <div className="crowd"><div><Users /><b>+10.000</b><small>jogadores online</small></div><div><BadgeCheck /><b>Sorteios</b><small>todos os dias</small></div><div><WalletCards /><b>Prêmios</b><small>milionários</small></div></div>
        </article>
        <article className="buy-card"><div><p className="eyebrow">SUA CHANCE COMEÇA AQUI</p><h2>Compre seus<br />tickets</h2><p>Escolha seus números<br />e boa sorte!</p><button className="btn btn-gold" onClick={buy}><Ticket />Comprar agora</button></div><div className="ticket-stack"><i /><i /><i /></div></article>
        <article className="promo-card" id="promocoes"><span>♛</span><h2>BINGO<br /><em>SHOW</em></h2><p>Muito mais que um jogo,<br /><b>uma experiência!</b></p><Link className="neon-button" href="/draws">Jogue agora!</Link></article>
      </section>
      <SiteFooter />
    </main>
    <AuthModal />
  </>;
}
*/