import { NextResponse } from "next/server";
import { loadHomeData } from "@/lib/home-data";
import { t } from "@/lib/i18n";

// Cache do servidor: a resposta é regenerada no máximo a cada 5 min.
// (Precisa ser um literal; o mesmo valor está em HOME_REVALIDATE.)
export const revalidate = 300;

export async function GET() {
  try {
    const data = await loadHomeData();
    const now = Date.now();
    return NextResponse.json({
      ...data,
      draws: data.draws.filter(draw => new Date(draw.scheduledAt).getTime() > now),
    });
  } catch {
    return NextResponse.json({ message: t("Não foi possível consultar os próximos sorteios.") }, { status: 502 });
  }
}
