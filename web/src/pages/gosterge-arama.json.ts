import type { APIRoute } from "astro";
import { emsal, seriler, TEMA } from "../lib/veri";

export const GET: APIRoute = () => {
  const liste = seriler().map((s) => ({
    id: s.id, ad: s.baslik, tema: TEMA[s.tema] ?? s.tema, kurum: s.kaynak.kurum, siklik: s.siklik,
    arama: [s.kaynak_kod, s.kaynak_adi].filter(Boolean).join(" "),
    gezgin: s.izin.indirme, emsal: s.izin.api && !!emsal(s.id),
  }));
  return Response.json(liste);
};
