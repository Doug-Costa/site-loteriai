"use client";

import { CalendarDays, Radio, Wifi, WifiOff, X, Ticket, Volume2, VolumeX } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { InnerShell } from "@/components/inner-shell";
import { useApp } from "@/components/app-provider";
import { api, checkDrawTicket, CheckDrawTicketResponse } from "@/lib/api";
import { t, tf, money, LOCALE } from "@/lib/i18n";
import { playWinnerMusic, speakBall, speakPrize, stopVoice, unlockVoice } from "@/lib/bingo-voice";
import { PosLiveBoard } from "./pos-live-board";
import type { CloseWinner } from "@/lib/top-winners";

const SOUND_PREF_KEY = "bingo_pos_sound";

type Card = number[][];
type ActiveCard = { id: string; ticketId: string; numbers: Card };
type Winner = { ticketId?: string; playerName?: string; name?: string; share?: number; prize?: number; prizeAmount?: number; value?: number; line?: number; jackpotShare?: number };
type WinnerNotice = { title: string; subtitle: string; winners: Winner[]; amount?: number; jackpotAmount?: number; jackpot?: boolean; split?: boolean; mine?: boolean };
type DrawSummary = { winners: Winner[]; nextDraws?: unknown[]; jackpotAmount?: number; jackpotWinners?: Winner[] };
type Prizes = { line1: number; line2: number; line3: number };
type PendingWinnerGroup = { timer: ReturnType<typeof setTimeout>; line: number; winners: Winner[]; lineValue: number; jackpotAmount: number };

const demoBalls = [12,16,19,23,29,37,42,64,73,65,66,84,61,68,74,90,33];
const demoCards: Card[] = [[[3,17,34,49,61],[8,21,0,53,70],[11,26,38,57,74]],[[2,18,33,47,65],[7,22,0,54,73],[12,29,39,58,77]]];

// Só no modo demo: ?cartelas=N gera N cartelas de teste (1–30) para conferir o layout.
function makeDemoTopWinners(): CloseWinner[] {
  const names = ["María G.", "Carlos B.", "Ana R.", "Luis F.", "Rosa M.", "Pedro A.", "Sofía V.", "Jorge L."];
  return names.map((playerName, k) => ({
    ticketId: `demo-${String(1040 + k * 37).padStart(6, "0")}`,
    playerName,
    fullTicket: makeDemoCards(k + 3)[k + 2]
  }));
}
function makeDemoCards(count: number): Card[] {
  if (!count) return demoCards;
  return Array.from({ length: count }, (_, k) => [[1 + k, 17 + k, 34 + (k % 6), 49 + (k % 9), 61 + k % 10], [8 + k % 9, 21 + k % 8, 0, 53 + k % 6, 70 + k % 8], [11 + k % 6, 26 + k % 7, 38 + (k % 3), 57 + k % 3, 79 + k % 11]]);
}

function LivePosContent() {
  const { user, openAuth } = useApp();
  const searchParams = useSearchParams();

  // Parametros recebidos via QR Code POS
  const drawIdParam = searchParams.get("drawId") || searchParams.get("drawid") || "";
  const ticketIdParam = searchParams.get("ticketId") || searchParams.get("ticketid") || "";
  const roomIdParam = searchParams.get("roomId") || searchParams.get("roomid") || process.env.NEXT_PUBLIC_ROOM_ID || "";
  const pinParam = searchParams.get("pin") || "";
  const affiliateParam = searchParams.get("afiliadoid") || searchParams.get("affiliateId") || searchParams.get("affiliate") || searchParams.get("afiliado") || "";

  // Salva o afiliado no localStorage para vinculação automática no cadastro
  useEffect(() => {
    if (affiliateParam && typeof window !== "undefined") {
      localStorage.setItem("bingo_affiliate_id", affiliateParam.trim());
    }
  }, [affiliateParam]);

  // Estado do bilhete POS (lobby de espera → ao vivo → resultado)
  const [checkLoading, setCheckLoading] = useState(true);
  const [checkResult, setCheckResult] = useState<CheckDrawTicketResponse | null>(null);
  const [liveDrawId, setLiveDrawId] = useState("");
  const [liveStatus, setLiveStatus] = useState("");
  const [ticketBalls, setTicketBalls] = useState<number[]>([]);
  const [ticketFinished, setTicketFinished] = useState(false);
  const [resultReady, setResultReady] = useState(false);
  const ticketDrawIdRef = useRef(drawIdParam);
  const posCardsLoadedRef = useRef(false);
  const ticketSummaryShownRef = useRef(false);

  // Som (locução das bolas e dos prêmios). O navegador só libera áudio após um toque,
  // então começa desligado; se o cliente já tinha ligado antes, religa no 1º toque na tela.
  const [soundOn, setSoundOn] = useState(false);
  const soundOnRef = useRef(false);
  const phaseRef = useRef("");
  const announcedPrizesRef = useRef(new Set<string>());
  useEffect(() => { soundOnRef.current = soundOn; if (!soundOn) stopVoice(); }, [soundOn]);
  useEffect(() => () => stopVoice(), []);
  useEffect(() => {
    let wanted = false;
    try { wanted = localStorage.getItem(SOUND_PREF_KEY) === "on"; } catch {}
    if (!wanted) return;
    const resume = () => { unlockVoice(); setSoundOn(true); };
    window.addEventListener("pointerdown", resume, { once: true });
    return () => window.removeEventListener("pointerdown", resume);
  }, []);
  function toggleSound() {
    const next = !soundOn;
    if (next) unlockVoice();
    setSoundOn(next);
    try { localStorage.setItem(SOUND_PREF_KEY, next ? "on" : "off"); } catch {}
  }

  const demoMode = process.env.NEXT_PUBLIC_SSE_DEMO_MODE === "true";
  const [current, setCurrent] = useState(demoMode ? 33 : 0);
  const [balls, setBalls] = useState<number[]>(demoMode ? demoBalls : []);
  const demoCount = Math.min(30, Math.max(0, Number(searchParams.get("cartelas")) || 0));
  const [cards, setCards] = useState<ActiveCard[]>(demoMode ? makeDemoCards(demoCount).map((numbers,index)=>({id:`demo-${index}`,ticketId:`demo-${index}`,numbers})) : []);
  const [connected, setConnected] = useState(false);
  const [jackpot, setJackpot] = useState(demoMode ? 600000 : 0);
  const [prizes, setPrizes] = useState<Prizes>(demoMode ? { line1: 50000, line2: 100000, line3: 150000 } : { line1: 0, line2: 0, line3: 0 });
  const [drawActive, setDrawActive] = useState(false);
  const [wonLines, setWonLines] = useState<number[]>([]);
  const [topWinners, setTopWinners] = useState<CloseWinner[]>(demoMode ? makeDemoTopWinners() : []);
  const [winnerNotice, setWinnerNotice] = useState<WinnerNotice | null>(null);
  const [summary, setSummary] = useState<DrawSummary | null>(null);
  const [connectionError, setConnectionError] = useState("");

  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const summaryDelayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeVisibleUntilRef = useRef(0);
  const cardsRef = useRef<ActiveCard[]>([]);
  const prizesRef = useRef<Prizes>({ line1: 0, line2: 0, line3: 0 });
  const currentDrawIdRef = useRef("");
  const currentBallRef = useRef(0);
  const finishedDrawIdsRef = useRef(new Set<string>());
  const pendingWinnerGroupsRef = useRef(new Map<string, PendingWinnerGroup>());
  const jackpotResultRef = useRef<{ amount: number; winners: Winner[] }>({ amount: 0, winners: [] });

  useEffect(() => { cardsRef.current = cards; }, [cards]);
  useEffect(() => { prizesRef.current = prizes; }, [prizes]);
  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    if (finishTimer.current) clearTimeout(finishTimer.current);
    if (summaryDelayTimer.current) clearTimeout(summaryDelayTimer.current);
    pendingWinnerGroupsRef.current.forEach(group => clearTimeout(group.timer));
    pendingWinnerGroupsRef.current.clear();
  }, []);

  // 1. Executa a conferencia do bilhete via POS endpoint check-draw-ticket.
  //    `silent` = reconsulta em segundo plano (lobby/resultado) sem trocar a tela por "carregando".
  async function runCheck(silent = false, isMounted: () => boolean = () => true) {
    if (!drawIdParam && !ticketIdParam) {
      setCheckLoading(false);
      return;
    }
    if (!silent) setCheckLoading(true);
    try {
      const res = await checkDrawTicket(drawIdParam, ticketIdParam);
      if (!isMounted()) return;
      setCheckResult(res);
      ticketDrawIdRef.current = String(res.draw?.id || res.ticket?.drawId || drawIdParam);
      // Se o ticket possui cartelas, insere nas cartelas ativas para conferência automática em tempo real
      if (res.ticket?.numbers?.length) {
        const ticketCards: ActiveCard[] = res.ticket.numbers
          .map((item, cardIdx) => item.numbers?.length ? {
            id: `pos-${res.ticket?.id || ticketIdParam}-${cardIdx}`,
            // UUID do bilhete: é o que vem em line_winner/draw_finish, usado para detectar "VOCÊ GANHOU!"
            ticketId: String(res.ticket?.id || ticketIdParam),
            numbers: item.numbers as Card
          } : null)
          .filter((c): c is ActiveCard => c !== null);
        if (ticketCards.length) {
          posCardsLoadedRef.current = true;
          setCards(ticketCards);
        }
      }
    } catch (err: any) {
      if (!isMounted() || silent) return;
      setCheckResult({
        exists: false,
        drawExists: false,
        ticketExists: false,
        statusMessage: err?.message || t("Não foi possível verificar os dados do bilhete.")
      });
    } finally {
      if (isMounted() && !silent) setCheckLoading(false);
    }
  }

  useEffect(() => {
    let mounted = true;
    runCheck(false, () => mounted);
    return () => { mounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawIdParam, ticketIdParam]);

  function showWinner(notice: WinnerNotice, duration = 9000) {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setWinnerNotice(notice);
    noticeVisibleUntilRef.current = Date.now() + duration;
    noticeTimer.current = setTimeout(() => setWinnerNotice(null), duration);
  }

  function flushWinnerGroup(key: string) {
    const group = pendingWinnerGroupsRef.current.get(key);
    if (!group) return;
    pendingWinnerGroupsRef.current.delete(key);
    const winners = uniqueWinners(group.winners);
    const split = winners.length > 1;
    const ownIds = new Set(cardsRef.current.map(card => card.ticketId));
    const mine = winners.some(winner => ownIds.has(String(winner.ticketId || "").split("_")[0]));
    const names = group.line === 3 ? t("BINGO!") : tf("{n}ª LINHA!", { n: group.line });
    const prizeKey = `${key.split(":")[0]}:${group.line}`;
    if (soundOnRef.current && phaseRef.current === "live" && !announcedPrizesRef.current.has(prizeKey)) {
      announcedPrizesRef.current.add(prizeKey);
      speakPrize(group.line);
    }
    showWinner({
      title: mine ? t("VOCÊ GANHOU!") : names,
      subtitle: split ? t("PRÊMIO DIVIDIDO!") : mine ? tf("PARABÉNS! {names}", { names }) : t("TEMOS UM GANHADOR"),
      winners,
      amount: group.lineValue,
      jackpotAmount: group.jackpotAmount,
      jackpot: group.jackpotAmount > 0,
      split,
      mine
    }, group.jackpotAmount > 0 ? 12000 : 9000);
  }

  function queueLineWinner(data: any, line: number, lineValue: number) {
    const normalized = normalizeWinners(extractWinnerItems(data), { ...data, fallbackPrize: lineValue });
    const hasJackpot = Boolean(data.hasJackpot || data.jackpotWon);
    const eventJackpot = hasJackpot ? safeNumber(data.jackpotAmount) : 0;
    const winners = normalized.map(winner => ({
      ...winner,
      jackpotShare: hasJackpot ? safeNumber((winner as any).jackpotAmount) || eventJackpot / Math.max(1, normalized.length) : 0
    }));
    if (hasJackpot) recordJackpot(winners, eventJackpot);
    const key = `${currentDrawIdRef.current}:${currentBallRef.current}:${line}`;
    const previous = pendingWinnerGroupsRef.current.get(key);
    if (previous) clearTimeout(previous.timer);
    const group = {
      line,
      lineValue,
      winners: [...(previous?.winners || []), ...winners],
      jackpotAmount: safeNumber(previous?.jackpotAmount) + eventJackpot,
      timer: setTimeout(() => flushWinnerGroup(key), 450)
    };
    pendingWinnerGroupsRef.current.set(key, group);
  }

  function recordJackpot(winners: Winner[], amount: number, replace = false) {
    jackpotResultRef.current = {
      amount: replace ? amount : jackpotResultRef.current.amount + amount,
      winners: uniqueWinners([...(replace ? [] : jackpotResultRef.current.winners), ...winners])
    };
  }

  async function loadDrawValues(drawId?: string) {
    if (!drawId) return;
    try {
      const draw = await api<Record<string,any>>(`/bingo/draws/${drawId}`);
      if (currentDrawIdRef.current !== drawId) return;
      setPrizes(normalizePrizes(draw));
      const amount = safeNumber(draw.jackpotAmount??draw.value_jackpot??draw.jackpot?.currentAmount??draw.jackpot?.baseAmount);
      if(amount>0) setJackpot(amount);
    } catch {}
  }

  // 2. Conexão SSE em tempo real (utiliza PIN e RoomID da URL se fornecidos, sem necessidade de registro)
  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_SSE_URL || process.env.NEXT_PUBLIC_API_URL;
    if (!base) { setConnectionError(t("Endereço SSE não configurado.")); return; }

    const pin = pinParam || (user?.pinbingo !== null && user?.pinbingo !== undefined ? String(user.pinbingo).trim().padStart(6, "0") : "");
    const storedToken = typeof window !== 'undefined' ? localStorage.getItem("bingo_token") || user?.access_token : "";
    const token = storedToken ? storedToken.trim().replace(/^Bearer\s+/i, "").replace(/^["']|["']$/g, "") : "";
    const roomId = roomIdParam || String(process.env.NEXT_PUBLIC_ROOM_ID || "");

    if (!pin && !token) {
      // Caso nao haja pin nem token, mantem escutando o backend caso o endpoint seja aberto
    }

    const url = new URL("/bingo/realtime-sse/stream", base);
    if (pin) url.searchParams.set("pin", pin);
    else if (token) url.searchParams.set("token", token);
    if (roomId) url.searchParams.set("roomId", roomId);

    const stream = new EventSource(url.toString());
    stream.onopen = () => { setConnected(true); setConnectionError(""); };
    stream.onerror = () => { setConnected(false); setConnectionError(value => value || t("Conexão rejeitada ou interrompida.")); };

    const handle = (event: MessageEvent) => {
      try {
        const payload = JSON.parse(event.data);
        const type = payload.type || event.type;
        const data = unwrapData(payload);
        // auth_error = PIN/token recusado pelo backend: mostra o motivo e para de reconectar em loop
        if (type === "error" || type === "auth_error") { setConnected(false); setConnectionError(data.message || data.error || String(data)); stream.close(); return; }
        if (type === "snapshot") {
          const state = payload.state || data.state || {};
          const drawId = String(state.drawId || state.thisDraw?.id || "");
          currentDrawIdRef.current = drawId;
          if (!drawId) { setBalls([]); setCurrent(0); }
          const status = String(state.status || state.thisDraw?.status || "").toUpperCase();
          setLiveDrawId(drawId); setLiveStatus(status);
          setDrawActive(Boolean(drawId && ["STARTED","IN_PROGRESS"].includes(status)));
          const received = normalizeBalls(state.balls);
          currentBallRef.current = received.at(-1) || 0;
          setBalls(received); setCurrent(currentBallRef.current);
          setJackpot(normalizeJackpot(state));
          setPrizes(normalizePrizes(state));
          setTopWinners(Array.isArray(state.topWinners) ? state.topWinners : []);
          setWonLines([...new Set<number>((state.lineWinners || []).map((item: any) => detectLine(item)).filter((line: number) => line >= 1 && line <= 3))]);
          const snapshotJackpotWinners = (state.lineWinners || []).filter((item: any) => item.hasJackpot);
          jackpotResultRef.current = {
            amount: snapshotJackpotWinners.reduce((sum: number, item: any) => sum + safeNumber(item.jackpotAmount), 0),
            winners: normalizeWinners(snapshotJackpotWinners, {})
          };
          if (!state.thisDraw) loadDrawValues(drawId);
        }
        // No POS as cartelas vêm do QR Code; o PIN é do terminal, então my_tickets
        // poderia trazer bilhetes de outros clientes — ignorado quando já temos o bilhete.
        if (type === "my_tickets" && !posCardsLoadedRef.current) {
          const tickets = payload.tickets || data.tickets || [];
          const activeDrawId = currentDrawIdRef.current;
          const activeTickets = tickets.filter((ticket: { drawId?: string; status?: string }) => {
            const sameDraw = !activeDrawId || String(ticket.drawId || "") === activeDrawId;
            const status = String(ticket.status || "").toUpperCase();
            return sameDraw && !["COMPLETED","CANCELLED","CANCELED","REFUNDED"].includes(status);
          });
          const sseCards = activeTickets.flatMap((ticket: { id?: string; ticketId?: string; numbers?: { numbers: Card }[] },ticketIndex: number) =>
            (ticket.numbers || []).map((item,cardIndex) => ({
              id: `${ticket.id || ticket.ticketId || ticketIndex}-${cardIndex}`,
              ticketId: String(ticket.id || ticket.ticketId || ""),
              numbers: item.numbers
            }))
          );
          if (sseCards.length) {
            setCards(sseCards);
          }
        }
        if (type === "top_winners") setTopWinners(data.items || data.topWinners || []);
        if (type === "draw_start") {
          setTopWinners([]);
          const drawId = String(data.drawId ?? data.id ?? "");
          currentDrawIdRef.current = drawId;
          currentBallRef.current = 0;
          jackpotResultRef.current = { amount: 0, winners: [] };
          if (drawId) finishedDrawIdsRef.current.delete(drawId);
          setLiveDrawId(drawId); setLiveStatus("STARTED");
          setBalls([]); setCurrent(0); setSummary(null); setDrawActive(true); setWonLines([]);
          setPrizes(normalizePrizes(data));
          setJackpot(safeNumber(data.jackpotAmount ?? data.value_jackpot ?? data.jackpot?.currentAmount));
          loadDrawValues(drawId);
        }
        if (type === "new_ball") {
          const number = normalizeBall(data.number ?? data.ball ?? data.ballNumber);
          if (number) {
            if (number !== currentBallRef.current && soundOnRef.current && phaseRef.current === "live") speakBall(number);
            currentBallRef.current = number;
            setCurrent(number);
            setBalls(previous => previous.includes(number) ? previous : [...previous, number]);
          }
        }
        if (type === "line_winner") {
          const line = detectLine(data);
          const lineValue = line === 1 ? prizesRef.current.line1 : line === 2 ? prizesRef.current.line2 : line === 3 ? prizesRef.current.line3 : 0;
          if (line >= 1 && line <= 3) setWonLines(previous => previous.includes(line) ? previous : [...previous, line]);
          queueLineWinner(data, line, lineValue);
        }
        if (type === "jackpot_paid") {
          const winners = normalizeWinners(data.winners || [], data);
          const paidAmount = safeNumber(data.jackpotAmount ?? data.amount);
          recordJackpot(winners, paidAmount, true);
          const ownIds = new Set(cardsRef.current.map(card => card.ticketId));
          const mine = winners.some(winner => ownIds.has(String(winner.ticketId || "").split("_")[0]));
          if (soundOnRef.current) playWinnerMusic();
          showWinner({ title: mine ? t("VOCÊ GANHOU O JACKPOT!") : t("JACKPOT!"), subtitle: winners.length > 1 ? t("JACKPOT DIVIDIDO!") : mine ? t("PARABÉNS, O ACUMULADO É SEU!") : t("O ACUMULADO SAIU!"), winners, jackpotAmount: paidAmount, jackpot: true, split: winners.length > 1, mine }, 12000);
        }
        if (type === "jackpot_info") setJackpot(Number(data.currentAmount || 0) + Number(data.baseAmount || 0));
        if (type === "jackpot_trigger_update" || type === "jackpot_delayed") setJackpot(previous => safeNumber(data.jackpotAmount) || previous);
        if (type === "draw_finish" || type === "draw_end") {
          const drawId = String(data.drawId || currentDrawIdRef.current);
          if (drawId && finishedDrawIdsRef.current.has(drawId)) return;
          if (drawId) finishedDrawIdsRef.current.add(drawId);
          const isTicketDraw = Boolean(drawId && drawId === ticketDrawIdRef.current);
          if (isTicketDraw) setTicketFinished(true);
          pendingWinnerGroupsRef.current.forEach((group, key) => { clearTimeout(group.timer); flushWinnerGroup(key); });
          setDrawActive(false); setLiveStatus("FINISHED");
          const finalSummary = { winners: normalizeDrawWinners(data.winners || [], data), nextDraws: data.nextDraws || [], jackpotAmount: jackpotResultRef.current.amount, jackpotWinners: jackpotResultRef.current.winners };
          const showSummary = () => {
            if (isTicketDraw) ticketSummaryShownRef.current = true;
            setSummary(finalSummary);
            if (finishTimer.current) clearTimeout(finishTimer.current);
            finishTimer.current = setTimeout(() => setSummary(null), 15000);
          };
          const delay = Math.max(0, noticeVisibleUntilRef.current - Date.now() + 250);
          if (summaryDelayTimer.current) clearTimeout(summaryDelayTimer.current);
          if (delay) summaryDelayTimer.current = setTimeout(showSummary, delay); else showSummary();
        }
        if (type === "draw_cancel") { if (currentDrawIdRef.current && currentDrawIdRef.current === ticketDrawIdRef.current) runCheck(true); setLiveStatus("CANCELLED"); currentDrawIdRef.current = ""; currentBallRef.current = 0; jackpotResultRef.current = { amount: 0, winners: [] }; setDrawActive(false); setBalls([]); setCurrent(0); setTopWinners([]); }
      } catch { if (event.type === "error" && event.data) setConnectionError(String(event.data)); }
    };

    ["message","error","auth_error","snapshot","my_tickets","new_ball","jackpot_info","jackpot_trigger_update","jackpot_delayed","jackpot_paid","draw_start","draw_finish","draw_end","draw_cancel","next_draws","top_winners","line_winner"].forEach(name => stream.addEventListener(name, handle));
    return () => stream.close();
  }, [user, pinParam, roomIdParam]);

  const ballSet = useMemo(() => new Set(balls), [balls]);

  // ── Fase da tela POS ────────────────────────────────────────────────
  // lobby    → sorteio do bilhete ainda não começou: cartelas + contagem regressiva
  // live     → sorteio do bilhete em andamento: transmissão + conferência automática
  // finished → sorteio do bilhete encerrado: cartelas conferidas + resultado
  const ticketDrawId = String(checkResult?.draw?.id || checkResult?.ticket?.drawId || drawIdParam);
  const ticketValid = Boolean(checkResult?.exists && checkResult?.drawExists && checkResult?.ticketExists);
  const checkStatus = String(checkResult?.draw?.status || "").toUpperCase();
  const liveIsTicket = Boolean(ticketDrawId && liveDrawId === ticketDrawId);
  const otherDrawRunning = drawActive && !liveIsTicket;

  let phase: "loading" | "invalid" | "lobby" | "live" | "finished";
  if (demoMode) phase = "live";
  else if (checkLoading) phase = "loading";
  else if (!ticketValid) phase = "invalid";
  else if (ticketFinished) phase = resultReady ? "finished" : "live";
  else if (liveIsTicket && drawActive) phase = "live";
  else if (liveIsTicket && liveStatus === "FINISHED") phase = "finished";
  else if (checkResult?.isFinished || checkStatus === "FINISHED") phase = "finished";
  else if (["STARTED", "IN_PROGRESS"].includes(checkStatus)) phase = "live";
  else phase = "lobby";
  phaseRef.current = phase;
  useEffect(() => { if (phase !== "live") stopVoice({ keepMusic: true }); }, [phase]);

  // As cartelas só são conferidas com as bolas do sorteio do PRÓPRIO bilhete
  // (a sala pode estar transmitindo outro sorteio antes) e ficam congeladas no final.
  useEffect(() => { if (liveIsTicket) setTicketBalls(balls); }, [liveIsTicket, balls]);
  const ticketBallSet = useMemo(() => new Set(demoMode ? balls : ticketBalls), [demoMode, balls, ticketBalls]);

  // Resumo do sorteio do bilhete fechou → mostra a tela de resultado
  useEffect(() => {
    if (ticketFinished && !summary && ticketSummaryShownRef.current) setResultReady(true);
  }, [ticketFinished, summary]);

  // Ao chegar no resultado, reconsulta o bilhete para trazer o status de prêmio atualizado
  useEffect(() => { if (resultReady) runCheck(true); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [resultReady]);

  // No lobby, reconsulta o bilhete periodicamente (rede de segurança caso o SSE perca o draw_start)
  const scheduledAt = checkResult?.draw?.scheduledAt;
  useEffect(() => {
    if (phase !== "lobby") return;
    // A cada 15s depois do horário marcado; antes disso, a cada 60s.
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks++;
      const due = !scheduledAt || Date.parse(scheduledAt) - Date.now() <= 0;
      if (due || ticks % 4 === 0) runCheck(true);
    }, 15000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, scheduledAt]);

  // Troca de fase volta ao topo (ex.: lobby → transmissão)
  useEffect(() => { if (phase !== "loading") window.scrollTo({ top: 0, behavior: "smooth" }); }, [phase]);

  const ticketLabel = String(checkResult?.ticket?.incrementalId || ticketIdParam || checkResult?.ticket?.id || "");
  const openRegister = () => openAuth("register");

  return (
    <InnerShell live>
      {phase !== "live" && <section className="live-title">
        <div><Radio /><h1>{t("Bingo")} <em>{t("ao vivo")}</em></h1></div>
        <div className="live-tools">
          <LiveClock />
          <button onClick={toggleSound} aria-label={soundOn ? t("Desativar som") : t("Ativar som")} title={soundOn ? t("Desativar som") : t("Ativar som")}>
            {soundOn ? <Volume2 /> : <VolumeX />}
          </button>
        </div>
      </section>}

      {phase === "loading" && (
        <div className="live-waiting panel"><div className="loader" /><h2>{t("Verificando bilhete...")}</h2><p>{t("Aguarde enquanto consultamos o status do seu bilhete POS.")}</p></div>
      )}

      {phase === "invalid" && (
        <section className="pos-lobby panel">
          <h2 className="pos-modal-title">{t("Bem-vindo! Este sorteio não existe")}</h2>
          {checkResult?.statusMessage && <p className="pos-modal-sub">{checkResult.statusMessage}</p>}
          <PosRegisterText onRegisterClick={openRegister} />
        </section>
      )}

      {phase === "lobby" && (
        <PosLobby
          checkResult={checkResult}
          ticketLabel={ticketLabel}
          cards={cards}
          balls={ticketBallSet}
          otherDrawRunning={otherDrawRunning}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          onRegisterClick={openRegister}
        />
      )}

      {phase === "finished" && (
        <PosResult
          checkResult={checkResult}
          ticketLabel={ticketLabel}
          cards={cards}
          balls={ticketBallSet}
          watched={ticketBalls.length > 0}
          onRegisterClick={openRegister}
        />
      )}

      {phase === "live" && <>
      {connectionError && <div className="live-login sse-error"><WifiOff /><p><b>{t("Falha na conexão:")}</b> {connectionError}</p></div>}
      {!connected && !demoMode && !connectionError && (
        <div className="live-waiting panel"><div className="loader" /><h2>{t("Conectando ao sorteio ao vivo...")}</h2></div>
      )}

      {/* Modo player POS (individual): só a sala e as cartelas do bilhete — sem top winners nem prêmios */}
      {(connected || demoMode) && (
        <PosLiveBoard
          current={current}
          balls={balls}
          ballSet={ballSet}
          cardBalls={ticketBallSet}
          cards={cards}
          prizes={prizes}
          jackpot={jackpot}
          topWinners={topWinners}
          myTicketId={String(checkResult?.ticket?.id || ticketIdParam || "")}
          wonLines={wonLines}
          ticketLabel={ticketLabel}
          drawAt={scheduledAt}
          soundOn={soundOn}
          onToggleSound={toggleSound}
        />
      )}
      </>}

      <div className={connected ? "connection on" : "connection"}>
        {connected ? <Wifi /> : <WifiOff />}{connected ? t("Conectado ao vivo (POS)") : t("Aguardando transmissão...")}
      </div>

      {winnerNotice && phase === "live" && <WinnerOverlay notice={winnerNotice} onClose={() => setWinnerNotice(null)} />}
      {summary && phase === "live" && <SummaryOverlay summary={summary} onClose={() => setSummary(null)} />}
    </InnerShell>
  );
}

function PosRegisterText({ onRegisterClick }: { onRegisterClick: () => void }) {
  return (
    <p className="pos-modal-sub pos-register">
      {t("Você pode também se registrar no site para jogar online!")}{" "}
      <button onClick={onRegisterClick}>{t("Cadastre-se aqui")}</button>
    </p>
  );
}

function PosCardsGrid({ cards, balls, ticketLabel }: { cards: ActiveCard[]; balls: Set<number>; ticketLabel: string }) {
  if (!cards.length) return null;
  return (
    <>
      <div className="pos-modal-cards-title">
        <Ticket style={{ width: 20 }} /> {t("Cartelas do Bilhete")}{ticketLabel ? ` (#${ticketLabel})` : ""}
      </div>
      <div className="pos-cards">
        {cards.map((card, idx) => (
          <BingoCard key={card.id} card={card.numbers} index={idx} balls={balls} urgent={balls.size > 0 && remaining(card.numbers, balls) <= 2} />
        ))}
      </div>
    </>
  );
}

// Lobby de espera: abre direto pelo QR Code, mostra as cartelas e quanto falta para o sorteio.
// Quando o sorteio do bilhete começa (draw_start via SSE) a página troca sozinha para a transmissão.
function PosLobby({ checkResult, ticketLabel, cards, balls, otherDrawRunning, soundOn, onToggleSound, onRegisterClick }: {
  checkResult: CheckDrawTicketResponse | null; ticketLabel: string; cards: ActiveCard[]; balls: Set<number>; otherDrawRunning: boolean; soundOn: boolean; onToggleSound: () => void; onRegisterClick: () => void;
}) {
  const scheduledAt = checkResult?.draw?.scheduledAt;
  const left = useCountdown(scheduledAt);
  const scheduledDate = scheduledAt && Number.isFinite(Date.parse(scheduledAt)) ? new Date(scheduledAt) : null;
  const parts = left !== null ? splitDuration(left) : null;

  return (
    <section className="pos-lobby panel">
      <p className="pos-lobby-kicker">{t("Sala de espera")}</p>
      <h2 className="pos-modal-title">{t("Bem-vindo! Seu sorteio começa em")}</h2>

      {parts === null ? (
        <div className="pos-modal-timer">{checkResult?.timeRemainingFormatted || checkResult?.statusMessage || t("breve")}</div>
      ) : left! > 0 ? (
        <div className="pos-countdown" role="timer" aria-live="off">
          {parts.days > 0 && <span><b>{parts.days}</b><small>{t("dias")}</small></span>}
          <span><b>{pad2(parts.hours)}</b><small>{t("horas")}</small></span>
          <span><b>{pad2(parts.minutes)}</b><small>{t("min")}</small></span>
          <span><b>{pad2(parts.seconds)}</b><small>{t("seg")}</small></span>
        </div>
      ) : (
        <div className="pos-lobby-starting"><div className="loader" /><b>{t("O sorteio vai começar em instantes...")}</b></div>
      )}

      {scheduledDate && (
        <p className="pos-modal-sub">
          <CalendarDays style={{ width: 15, verticalAlign: "-3px" }} /> {scheduledDate.toLocaleDateString(LOCALE)} · {scheduledDate.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" })}
        </p>
      )}

      <p className="pos-lobby-hint">
        {otherDrawRunning
          ? t("Há um sorteio anterior em andamento na sala. Assim que o seu começar, a transmissão abre automaticamente.")
          : t("Mantenha esta página aberta: quando o sorteio começar, a transmissão abre sozinha e suas cartelas são conferidas automaticamente.")}
      </p>

      <button className={`pos-sound-cta ${soundOn ? "on" : ""}`} onClick={onToggleSound}>
        {soundOn ? <Volume2 /> : <VolumeX />}
        {soundOn ? t("Som ligado: você vai ouvir as bolas e os prêmios") : t("Ativar som do sorteio")}
      </button>

      <PosCardsGrid cards={cards} balls={balls} ticketLabel={ticketLabel} />
      <PosRegisterText onRegisterClick={onRegisterClick} />
    </section>
  );
}

// Resultado: sorteio do bilhete encerrado, cartelas conferidas com as bolas que saíram.
function PosResult({ checkResult, ticketLabel, cards, balls, watched, onRegisterClick }: {
  checkResult: CheckDrawTicketResponse | null; ticketLabel: string; cards: ActiveCard[]; balls: Set<number>; watched: boolean; onRegisterClick: () => void;
}) {
  const won = Boolean(checkResult?.ticket?.statuswin);
  return (
    <section className={`pos-lobby panel ${won ? "pos-lobby-won" : ""}`}>
      <p className="pos-lobby-kicker">{t("SORTEIO ENCERRADO")}</p>
      <h2 className="pos-modal-title">{won ? t("🏆 Seu bilhete foi premiado!") : t("Bem-vindo! O sorteio já foi realizado")}</h2>
      <p className="pos-modal-sub">
        {won
          ? t("Procure o ponto de venda onde comprou o bilhete para receber o seu prêmio.")
          : watched ? t("Confira abaixo como ficaram as suas cartelas.") : t("Confira abaixo as cartelas do seu bilhete.")}
      </p>
      <PosCardsGrid cards={cards} balls={balls} ticketLabel={ticketLabel} />
      <PosRegisterText onRegisterClick={onRegisterClick} />
    </section>
  );
}

function useCountdown(target?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const ts = target ? Date.parse(target) : NaN;
  return Number.isFinite(ts) ? Math.max(0, ts - now) : null;
}
function splitDuration(ms: number) {
  const total = Math.floor(ms / 1000);
  return { days: Math.floor(total / 86400), hours: Math.floor((total % 86400) / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 };
}
function pad2(value: number) { return String(value).padStart(2, "0"); }

export default function LivePosPage() {
  return (
    <Suspense fallback={
      <InnerShell live>
        <div className="live-waiting panel"><div className="loader" /><h2>{t("Carregando página POS...")}</h2></div>
      </InnerShell>
    }>
      <LivePosContent />
    </Suspense>
  );
}

function LiveClock() {
  const [clock, setClock] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setClock(new Date());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <span className="live-date"><CalendarDays /><i><b>{clock ? clock.toLocaleDateString(LOCALE) : "—"}</b><small>{clock ? clock.toLocaleTimeString(LOCALE) : "--:--:--"}</small></i></span>;
}

const BingoCard = memo(function BingoCard({ card, index, balls, urgent }: { card: Card; index: number; balls: Set<number>; urgent?: boolean }) {
  return <article className={`bingo-card ${urgent ? "urgent-card" : ""}`}><strong>{t("CARTELA")} {String(index + 1).padStart(2,"0")}</strong>{card.flat().map((number,i) => <span className={number && balls.has(number) ? "marked" : ""} key={i}>{number || "★"}</span>)}</article>;
});

function WinnerOverlay({ notice, onClose }: { notice: WinnerNotice; onClose: () => void }) {
  return <div className={`winner-overlay ${notice.jackpot ? "jackpot-win" : ""} ${notice.mine ? "my-win" : ""}`}><div className="coin-rain">{Array.from({length:24},(_,i)=><i style={{"--i":i} as React.CSSProperties} key={i}>●</i>)}</div><i className="winner-side-light left"/><i className="winner-side-light right"/><section><button onClick={onClose}><X /></button>{notice.split && <b className="split-badge">{t("DIVIDIDO!")}</b>}<p>{notice.subtitle}</p><h2>{notice.title}</h2>{notice.amount ? <strong className="won-amount">{money(notice.amount)}</strong> : null}{notice.jackpotAmount ? <strong className="won-jackpot">{t("+ JACKPOT")} {money(notice.jackpotAmount)}</strong> : null}<div>{notice.winners.map((winner,index) => <article key={`${winner.ticketId}-${index}`}><span>🏆</span><b>{winner.playerName || winner.name || tf("Ganhador {n}", { n: index + 1 })}</b><strong>{money(winnerAmount(winner, notice.amount))}</strong>{winner.jackpotShare ? <small>{t("+ Jackpot")} {money(winner.jackpotShare)}</small> : null}</article>)}</div><small>{t("Este aviso fechará automaticamente.")}</small></section></div>;
}

function SummaryOverlay({ summary, onClose }: { summary: DrawSummary; onClose: () => void }) {
  return <div className="winner-overlay summary-overlay"><i className="winner-side-light left"/><i className="winner-side-light right"/><section><button onClick={onClose}><X /></button><p>{t("SORTEIO ENCERRADO")}</p><h2>{t("Resumo de ganhadores")}</h2><div className="summary-winners">{[1,2,3].map(line => { const winners = summary.winners.filter(w => Number(w.line) === line); const split = winners.length > 1; return <article key={line}><span>{line === 3 ? t("BINGO") : tf("{n}ª LINHA", { n: line })}</span><b>{winners.length ? winners.map(w => w.playerName || t("Jogador")).join(", ") : t("Sem ganhador informado")}{split && <small className="summary-split">{t("DIVIDIDO")}</small>}</b><strong>{money(winners.reduce((sum,w)=>sum+Number(w.share ?? w.prize ?? 0),0))}</strong></article>; })}{safeNumber(summary.jackpotAmount) > 0 && <article className="summary-jackpot"><span>{t("JACKPOT")}</span><b>{summary.jackpotWinners?.map(winner => winner.playerName || winner.name || t("Jogador")).join(", ") || t("Jackpot pago")}</b><strong>{money(summary.jackpotAmount || 0)}</strong></article>}</div><small>{t("Este resumo fechará em 15 segundos. Você continuará na transmissão.")}</small></section></div>;
}

function safeNumber(value: unknown) { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; }
function normalizePrizes(source: Record<string, any>): Prizes {
  const nested = source.thisDraw || source.draw || source.prizes || source;
  return {
    line1: safeNumber(nested.prizeLine1 ?? nested.prize1 ?? nested.value_prize1),
    line2: safeNumber(nested.prizeLine2 ?? nested.prize2 ?? nested.value_prize2),
    line3: safeNumber(nested.prizeLine3 ?? nested.prize3 ?? nested.value_prize3),
  };
}
function normalizeBall(value: unknown) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 90 ? number : 0;
}
function normalizeBalls(value: unknown) {
  if (!Array.isArray(value)) return [];
  const unique = new Set<number>();
  value.forEach(item => {
    const number = normalizeBall(item);
    if (number) unique.add(number);
  });
  return [...unique];
}
function normalizeJackpot(source: Record<string, any>) {
  const info = source.jackpotInfo || source.jackpot || {};
  return safeNumber(source.jackpotAmount ?? info.totalAmount ?? (safeNumber(info.baseAmount) + safeNumber(info.currentAmount)));
}
function normalizeWinners(items: any[], parent: Record<string,any>): Winner[] {
  return items.map(item => ({
    ...item,
    ticketId: item.ticketId ?? item.ticket?.id,
    playerName: item.playerName ?? item.playername ?? item.winnerName ?? item.displayName ?? item.name ?? item.player?.name,
    line: safeNumber(item.line ?? parent.line ?? parent.lineNumber),
    share: safeNumber(item.share ?? item.prize ?? item.prizeAmount ?? item.prizeValue ?? item.value ?? item.amount ?? item.totalPrize ?? parent.share ?? parent.prizeAmount ?? parent.prizeValue ?? parent.prize ?? parent.value ?? parent.amount ?? parent.fallbackPrize)
  }));
}
function normalizeDrawWinners(items: any[], parent: Record<string,any>): Winner[] {
  return items.flatMap(group => {
    if (Array.isArray(group?.winners)) return normalizeWinners(group.winners, { ...parent, ...group });
    return normalizeWinners([group], parent);
  });
}
function winnerAmount(winner: Winner, fallback?: number) { return safeNumber(winner.share ?? winner.prize ?? winner.prizeAmount ?? winner.value ?? fallback); }
function uniqueWinners(winners: Winner[]) {
  const unique = new Map<string, Winner>();
  winners.forEach((winner, index) => unique.set(String(winner.ticketId || `${winner.playerName || winner.name}-${index}`), winner));
  return [...unique.values()];
}
function remaining(card: Card, balls: Set<number>) { return card.flat().filter(number => number > 0 && !balls.has(number)).length; }
function normalizeLine(value: unknown) {
  const text = String(value ?? "").toLowerCase();
  if (text === "bingo" || text === "line3" || text === "linha3") return 3;
  if (text === "line2" || text === "linha2") return 2;
  if (text === "line1" || text === "linha1") return 1;
  if(text.includes("primeir"))return 1;
  if(text.includes("segund"))return 2;
  if(text.includes("terceir"))return 3;
  const digit = text.match(/[123]/)?.[0];
  return digit ? Number(digit) : safeNumber(value);
}
function detectLine(data:any){
  const direct=data.line??data.lineNumber??data.prizeLine??data.stage??data.lineIndex??data.winningLine??data.prizeNumber??data.type;
  const normalized=normalizeLine(direct);
  if(normalized)return normalized;
  for(const [key,value] of Object.entries(data||{})){
    if(/line|linha|prize|premio/i.test(key)){const found=normalizeLine(value);if(found)return found}
  }
  return 0;
}
function unwrapData(payload:any){let value=payload;for(let i=0;i<4&&value?.data&&typeof value.data==="object";i++)value=value.data;return value}

function extractWinnerItems(data:any):any[]{
  const candidate=data.winners??data.lineWinners??data.players??data.items??data.winner;
  if(Array.isArray(candidate)&&candidate.length)return candidate;
  if(candidate&&typeof candidate==="object")return [candidate];
  if(data.playerName||data.name||data.ticketId)return [data];
  return [{playerName:t("Ganhador"),share:data.prize??data.prizeAmount??data.value??data.amount}];
}
