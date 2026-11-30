// Locução do sorteio no navegador (mesmas vozes da TV, em public/audio/<idioma>/).
//
// - Uma fala por vez, numa fila única: a voz do prêmio entra depois da bola que fechou a linha.
// - Bola "mais recente vence": se chegarem várias de uma vez, só a última é falada.
// - Navegadores só liberam áudio depois de um toque do usuário: chame `unlockVoice()`
//   dentro do clique que liga o som.

import { theme } from "./theme";

const DIR = theme.language === "es" ? "es" : "pt-br";
const MAX_SOUND_MS = 6000; // proteção caso 'ended' nunca dispare

type Clip = { kind: "ball" | "prize"; src: string };

let queue: Clip[] = [];
let playing = false;
let unlocking = false;
let player: HTMLAudioElement | null = null;
let finishCurrent: (() => void) | null = null;

function getPlayer() {
  return (player ??= new Audio());
}

function playNext() {
  if (playing || unlocking) return;
  const clip = queue.shift();
  if (!clip) return;
  playing = true;
  const audio = getPlayer();
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(guard);
    audio.removeEventListener("ended", finish);
    audio.removeEventListener("error", finish);
    finishCurrent = null;
    playing = false;
    playNext();
  };
  const guard = setTimeout(finish, MAX_SOUND_MS);
  finishCurrent = finish;
  audio.addEventListener("ended", finish);
  audio.addEventListener("error", finish);
  audio.src = clip.src;
  audio.play().catch(finish);
}

function enqueue(clip: Clip) {
  if (clip.kind === "ball") queue = queue.filter(item => item.kind !== "ball");
  queue.push(clip);
  playNext();
}

/** Libera o áudio no navegador (precisa rodar dentro de um toque/clique). */
export function unlockVoice() {
  const audio = getPlayer();
  unlocking = true;
  audio.muted = true;
  audio.src = `/audio/${DIR}/1.mp3`;
  const done = () => {
    audio.pause();
    audio.currentTime = 0;
    audio.muted = false;
    unlocking = false;
    playNext();
  };
  audio.play().then(done, done);
}

export function speakBall(number: number) {
  if (number >= 1 && number <= 90) enqueue({ kind: "ball", src: `/audio/${DIR}/${number}.mp3` });
}

export function speakPrize(line: number) {
  const file = line === 3 ? "win_bingo.mp3" : line === 2 ? "win_line2.mp3" : line === 1 ? "win_line1.mp3" : "";
  if (file) enqueue({ kind: "prize", src: `/audio/${DIR}/${file}` });
}

export function stopVoice() {
  queue = [];
  player?.pause();
  finishCurrent?.();
}
