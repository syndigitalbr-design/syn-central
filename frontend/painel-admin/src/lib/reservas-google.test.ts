import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { criarDbTeste } from "@/db/teste";
import type { Db } from "@/db";
import { clinicaIa, eventos, reservas } from "@/db/schema";
import { criarClinica } from "./clinicas";
import { RESERVAS_PADRAO, alterarReserva, cancelarReserva, criarReserva, salvarConfigReservas, type ConfigReservas } from "./reservas";
import { lerLinhas, importarReservas } from "./reservas-importar";

// o Google de mentira: guarda o que pediram
const google = vi.hoisted(() => ({ criados: [] as { titulo: string; inicio: Date; fim: Date; descricao: string }[], movidos: [] as string[], apagados: [] as string[], falhar: false }));
vi.mock("./integracoes/google", async (original) => ({
  ...(await original<typeof import("./integracoes/google")>()),
  criarEventoNaAgenda: vi.fn(async (_db: unknown, _c: unknown, e: (typeof google.criados)[number]) => {
    if (google.falhar) throw new Error("Google fora do ar");
    google.criados.push(e);
    return `ev${google.criados.length}`;
  }),
  moverEventoNaAgenda: vi.fn(async (_db: unknown, _c: unknown, id: string) => void google.movidos.push(id)),
  apagarEventoNaAgenda: vi.fn(async (_db: unknown, _c: unknown, id: string) => void google.apagados.push(id)),
}));

// segunda, 21/12/2026, 12:00 em Brasília
const AGORA = new Date("2026-12-21T15:00:00Z");
const bra = (dia: string, hora: string) => new Date(`${dia}T${hora}:00-03:00`);
const CFG: ConfigReservas = { ...RESERVAS_PADRAO, ligado: true, lugares: 70, maxPorReserva: 15, dias: RESERVAS_PADRAO.dias.map((d, i) => (i === 1 ? null : { abre: "19:00", fecha: "22:30" })) };

let db: Db;
let rocks: string;
const o = { agora: AGORA };

beforeEach(async () => {
  google.criados.length = google.movidos.length = google.apagados.length = 0;
  google.falhar = false;
  db = await criarDbTeste();
  rocks = await criarClinica(db, null, { nome: "Rocks Pizzaria", nicho: "odontologia" });
  await salvarConfigReservas(db, null, rocks, CFG);
});
const ligarGoogle = () => db.update(clinicaIa).set({ agendaCalendario: "rocks@agenda" }).where(eq(clinicaIa.clinicaId, rocks));

describe("reservas no Google Agenda do cliente", () => {
  it("sem Google conectado: a reserva vale e nada vai para o Google", async () => {
    const r = await criarReserva(db, rocks, { inicio: bra("2026-12-22", "20:00"), pessoas: 4, nome: "Thaís", origem: "painel" }, o);
    expect(r.status).toBe("confirmada");
    expect(google.criados).toHaveLength(0);
  });

  it("nova cria o evento (2 horas), alterada move, cancelada apaga", async () => {
    await ligarGoogle();
    const r = await criarReserva(db, rocks, { inicio: bra("2026-12-22", "20:00"), pessoas: 4, nome: "Thaís", telefone: "15991121304", obs: "bistrô", origem: "ia" }, o);
    expect(google.criados).toHaveLength(1);
    const e = google.criados[0];
    expect(e.titulo).toBe("🍽️ Thaís · 4 pessoas");
    expect(e.fim.getTime() - e.inicio.getTime()).toBe(2 * 3600_000);
    expect(e.descricao).toMatch(/bistrô/);
    expect(e.descricao).toMatch(/IA da SYN/);
    const [salva] = await db.select().from(reservas).where(eq(reservas.id, r.id));
    expect(salva.googleEventoId).toBe("ev1");

    await alterarReserva(db, rocks, r.id, { pessoas: 6 }, o);
    expect(google.movidos).toEqual(["ev1"]);

    await cancelarReserva(db, rocks, r.id, "desistiu", o);
    expect(google.apagados).toEqual(["ev1"]);
    const [depois] = await db.select().from(reservas).where(eq(reservas.id, r.id));
    expect(depois.googleEventoId).toBeNull();
  });

  it("reserva de teste não vai para o Google; Google fora do ar não impede a reserva", async () => {
    await ligarGoogle();
    await criarReserva(db, rocks, { inicio: bra("2026-12-22", "20:00"), pessoas: 2, nome: "Teste", origem: "ia", teste: true }, o);
    expect(google.criados).toHaveLength(0);
    google.falhar = true;
    const r = await criarReserva(db, rocks, { inicio: bra("2026-12-22", "21:00"), pessoas: 2, nome: "Bia", origem: "painel" }, o);
    expect(r.status).toBe("confirmada");
  });
});

describe("colar várias reservas", () => {
  it("lê o dia (sem ano = a próxima vez), a hora, pessoas, telefone, nome e observação em qualquer ordem", () => {
    const l = lerLinhas(
      ["23/12 20:30 | 20 lugares | Amanda Oliveira | +55 15 99791-0244", "22/12 | Aline | 4 pessoas | bistrô", "10/01 | Rhayane | 20", "29/11 | Monique | 10", "Sem dia | 2 | X", "24/12 | 3 pessoas"].join("\n"),
      AGORA,
      CFG,
    );
    expect(l[0]).toMatchObject({ pessoas: 20, nome: "Amanda Oliveira", telefone: "+55 15 99791-0244", obs: "" });
    expect(l[0].inicio).toEqual(bra("2026-12-23", "20:30"));
    expect(l[1]).toMatchObject({ pessoas: 4, nome: "Aline", obs: "horário a confirmar · bistrô" });
    expect(l[1].inicio).toEqual(bra("2026-12-22", "19:00")); // sem hora: o primeiro horário do dia
    expect(l[2].inicio).toEqual(bra("2027-01-10", "19:00")); // janeiro já é 2027
    expect(l[3].inicio).toEqual(bra("2027-11-29", "19:00")); // 29/11 já passou: vira o ano que vem
    expect(l[4].erro).toMatch(/dia/);
    expect(l[5].erro).toMatch(/nome/);
  });

  it("grava acima do máximo e da lotação, sem aviso no grupo, vai para o Google e não duplica ao colar de novo", async () => {
    await ligarGoogle();
    const lista = "29/12 | Denilson (loja Magazine) | 30 pessoas\n23/12 | Larissa Caproni | 18 lugares | +55 15 99845-0932\n24/12 | sem pessoas";
    const r = await importarReservas(db, rocks, lista, { adminId: null, agora: AGORA, origem: "painel" });
    expect(r).toMatchObject({ criadas: 2, repetidas: 0 });
    expect(r.erros).toHaveLength(1);
    expect(google.criados.map((e) => e.titulo)).toEqual(["🍽️ Denilson (loja Magazine) · 30 pessoas", "🍽️ Larissa Caproni · 18 pessoas"]);
    expect(await db.select().from(eventos).where(eq(eventos.tipo, "reserva"))).toHaveLength(0);
    const de_novo = await importarReservas(db, rocks, lista, { adminId: null, agora: AGORA, origem: "painel" });
    expect(de_novo).toMatchObject({ criadas: 0, repetidas: 2 });
    expect(await db.select().from(reservas)).toHaveLength(2);
  });
});
