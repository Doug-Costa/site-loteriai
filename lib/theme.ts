// Tema visual do site, escolhido em build por NEXT_PUBLIC_THEME.
//
//   NEXT_PUBLIC_THEME=default   -> visual original "Bingo Show" (padrão)
//   NEXT_PUBLIC_THEME=loteriai  -> tema "Loteria I" (marfim/dourado/Paraguai)
//
// O CSS de cada tema fica em app/themes/<id>.css e é todo escopado em
// html[data-theme="<id>"], então importar todos os arquivos é seguro: só o
// tema ativo casa com os seletores. Aqui ficam apenas os dados de marca que
// o CSS não consegue trocar (nome, logo, cor da barra do sistema/PWA).

export type ThemeId = "default" | "loteriai";

export type ThemeConfig = {
  id: ThemeId;
  siteName: string;
  appName: string;
  tagline: string;
  /** Cor da barra de status / título do PWA. */
  themeColor: string;
  /** Fundo do splash nativo do PWA. */
  background: string;
  /** Logo em imagem; null usa o logo em texto original. */
  logo: string | null;
  statusBarStyle: "default" | "black" | "black-translucent";
  /** Fontes extras do Google Fonts carregadas no <head>. */
  fontsHref: string | null;
  /** Idioma dos textos (ver lib/i18n.ts) e atributo lang do <html>. */
  language: "pt" | "es";
  htmlLang: string;
  /** Locale usado para datas/horas (toLocaleString). */
  locale: string;
  /** Moeda exibida: BRL = "R$ 1.234,56" | PYG = "₲ 1.234" (guarani não tem centavos). */
  currency: "BRL" | "PYG";
  description: string;
};

const THEMES: Record<ThemeId, ThemeConfig> = {
  default: {
    id: "default",
    siteName: "Bingo Show",
    appName: "Bingo ao Vivo",
    tagline: "Sua sorte, nosso bingo.",
    themeColor: "#061b54",
    background: "#020716",
    logo: null,
    statusBarStyle: "black-translucent",
    fontsHref: null,
    language: "pt",
    htmlLang: "pt-BR",
    locale: "pt-BR",
    currency: "BRL",
    description: "Bingo online com sorteios ao vivo e prêmios incríveis.",
  },
  loteriai: {
    id: "loteriai",
    siteName: "Loteria I",
    appName: "Loteria I",
    tagline: "¡Bueno, bonito y barato!",
    themeColor: "#0b2a6b",
    background: "#f8ecc8",
    logo: "/assets/loteriai/logo-loteriai-md.webp",
    statusBarStyle: "black",
    fontsHref: "https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Nunito:wght@500;600;700;800;900&display=swap",
    language: "es",
    htmlLang: "es-PY",
    // -u-hc-h23: relógio 24h ("16:00"), como é usado no Paraguai, em vez de "04:00 p. m.".
    locale: "es-PY-u-hc-h23",
    currency: "PYG",
    description: "Bingo online del Paraguay con sorteos en vivo y grandes premios.",
  },
};

export const THEME_ID: ThemeId = process.env.NEXT_PUBLIC_THEME === "loteriai" ? "loteriai" : "default";
export const theme: ThemeConfig = THEMES[THEME_ID];
