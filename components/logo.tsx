import Link from "next/link";
import { theme } from "@/lib/theme";
import { t } from "@/lib/i18n";

export function Logo() {
  if (theme.logo) {
    return (
      <Link className="brand brand-image" href="/" aria-label={`${theme.siteName} - ${t("início")}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={theme.logo} alt={theme.siteName} width={520} height={483} />
      </Link>
    );
  }
  return (
    <Link className="brand" href="/" aria-label="Bingo Show - início">
      <span className="brand-star">★</span>
      <span className="brand-lines">
        <strong>BINGO</strong>
        <em>SHOW</em>
      </span>
      <span className="brand-star right">★</span>
    </Link>
  );
}
