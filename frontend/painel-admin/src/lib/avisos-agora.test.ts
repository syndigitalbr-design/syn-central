import { afterEach, describe, expect, it, vi } from "vitest";
import { criarDbTeste } from "@/db/teste";
import { ligarAvisosAgora, pedirAvisosAgora, umaPorVez } from "./avisos-agora";
import { criarClinica } from "./clinicas";
import { cancelarReserva, criarReserva } from "./reservas";

afterEach(() => ligarAvisosAgora(undefined));

describe("aviso na hora (23/12/2026)", () => {
  it("uma conferência por vez; pedidos no meio viram UMA a mais, e um erro não trava as próximas", async () => {
    let soltar = () => {};
    const rodar = vi.fn(() => new Promise<void>((r) => (soltar = r)));
    const conferir = umaPorVez(rodar);
    const fim = conferir();
    void conferir();
    void conferir();
    expect(rodar).toHaveBeenCalledTimes(1);
    soltar();
    await vi.waitFor(() => expect(rodar).toHaveBeenCalledTimes(2));
    soltar();
    await fim;
    expect(rodar).toHaveBeenCalledTimes(2);
    const falha = vi.fn(async () => Promise.reject(new Error("WhatsApp fora")));
    const c2 = umaPorVez(falha);
    await c2();
    await c2();
    expect(falha).toHaveBeenCalledTimes(2);
  });

  it("reserva nova e cancelada pedem o aviso na hora, já gravadas; importada sem aviso não pede", async () => {
    const db = await criarDbTeste();
    const id = await criarClinica(db, null, { nome: "Rock's", nicho: "estetica" });
    const pediu = vi.fn(async () => {});
    ligarAvisosAgora(pediu);
    const agora = new Date("2026-12-18T15:00:00Z");
    const nova = { inicio: new Date("2026-12-19T23:00:00Z"), pessoas: 4, nome: "Carla", origem: "grupo" as const, forcar: true };
    const r = await criarReserva(db, id, nova, { agora });
    expect(pediu).toHaveBeenCalledTimes(1);
    await cancelarReserva(db, id, r.id, "teste", { agora });
    expect(pediu).toHaveBeenCalledTimes(2);
    await criarReserva(db, id, { ...nova, nome: "Bia", semAviso: true }, { agora });
    expect(pediu).toHaveBeenCalledTimes(2);
    ligarAvisosAgora(undefined);
    expect(() => pedirAvisosAgora()).not.toThrow();
  });
});
