import { theme } from "@/lib/theme";
import { t } from "@/lib/i18n";

export function SiteFooter() {
  if (theme.id === "loteriai") {
    return <footer id="contato">{theme.logo ? <img className="footer-logo-img" src="/assets/loteriai/logo-horizontal.webp" alt={theme.siteName} /> : <strong className="footer-logo">LOTERIA <em>I</em></strong>}<p>{t("Jogue com responsabilidade. Proibido para menores de 18 anos.")}</p><small>© 2026 {theme.siteName}. {t("Todos os direitos reservados.")}</small></footer>;
  }
  return <footer id="contato"><strong className="footer-logo">BINGO <em>SHOW</em></strong><p>Jogue com responsabilidade. Proibido para menores de 18 anos.</p><small>© 2026 Bingo Show. Todos os direitos reservados.</small></footer>;
}
