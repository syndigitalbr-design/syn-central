import { describe, expect, it, vi } from "vitest";
import { criarEvolution, IntegracaoIndisponivel, webhookNoMotor } from "./evolution";

const resposta = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });

type Fetch = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;

function evo(fetchFalso: Fetch, extra: { webhookUrl?: string } = {}) {
  return criarEvolution({
    url: "https://evo.teste/",
    apiKey: "chave-secreta",
    fetch: fetchFalso as typeof fetch,
    timeoutMs: 50,
    ...extra,
  });
}

describe("Evolution", () => {
  it("status open → conectado, close → desconectado, connecting → conectando", async () => {
    for (const [state, esperado] of [
      ["open", "conectado"],
      ["close", "desconectado"],
      ["connecting", "conectando"],
    ]) {
      const f = vi.fn<Fetch>(async () => resposta(200, { instance: { instanceName: "x", state } }));
      expect(await evo(f).status("syn-a")).toBe(esperado);
    }
  });

  it("instância que não existe → inexistente", async () => {
    const f = vi.fn<Fetch>(async () => resposta(404, { status: 404, error: "Not Found" }));
    expect(await evo(f).status("syn-a")).toBe("inexistente");
  });

  it("envia a chave no cabeçalho apikey e monta a URL sem barra dupla", async () => {
    const f = vi.fn<Fetch>(async () => resposta(200, { instance: { state: "open" } }));
    await evo(f).status("syn-a b");
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://evo.teste/instance/connectionState/syn-a%20b");
    expect(new Headers(init?.headers).get("apikey")).toBe("chave-secreta");
  });

  it("demora demais → IntegracaoIndisponivel", async () => {
    const lento: Fetch = (_u, init) =>
      new Promise((_, rejeitar) =>
        init?.signal?.addEventListener("abort", () => rejeitar(init.signal!.reason)),
      );
    await expect(evo(lento).status("syn-a")).rejects.toBeInstanceOf(IntegracaoIndisponivel);
  });

  it("fora do ar (erro de rede ou 5xx) → IntegracaoIndisponivel sem vazar a chave", async () => {
    const caiu = vi.fn<Fetch>(async () => {
      throw new TypeError("fetch failed");
    });
    const e = await evo(caiu).status("syn-a").catch((x: Error) => x);
    expect(e).toBeInstanceOf(IntegracaoIndisponivel);
    expect(String((e as Error).message)).not.toContain("chave-secreta");
    const erro500 = vi.fn<Fetch>(async () => resposta(502, {}));
    await expect(evo(erro500).status("syn-a")).rejects.toBeInstanceOf(IntegracaoIndisponivel);
  });

  it("qrCode devolve a imagem; se já conectado devolve null", async () => {
    const f = vi.fn<Fetch>(async () => resposta(200, { base64: "data:image/png;base64,AAA", code: "x" }));
    expect(await evo(f).qrCode("syn-a")).toEqual({ base64: "data:image/png;base64,AAA", codigo: null });
    const g = vi.fn<Fetch>(async () => resposta(200, { instance: { state: "open" } }));
    expect(await evo(g).qrCode("syn-a")).toBeNull();
  });

  it("criarInstancia ignora grupos e configura o webhook quando informado", async () => {
    const f = vi.fn<Fetch>(async () => resposta(201, { instance: {} }));
    await evo(f, { webhookUrl: "https://webhook.teste/wa" }).criarInstancia("syn-a");
    const corpo = JSON.parse(String(f.mock.calls[0][1]?.body));
    expect(corpo).toMatchObject({
      instanceName: "syn-a",
      integration: "WHATSAPP-BAILEYS",
      qrcode: true,
      groupsIgnore: true,
      webhook: { url: "https://webhook.teste/wa", events: ["MESSAGES_UPSERT", "CONNECTION_UPDATE"] },
    });
  });
});

describe("perfil do WhatsApp conectado", () => {
  it("lê o formato novo (lista plana)", async () => {
    const f = vi.fn<Fetch>(async () =>
      resposta(200, [{ name: "syn-a", ownerJid: "5511999990000@s.whatsapp.net", profileName: "Clínica A", profilePicUrl: "https://pps.whatsapp.net/a.jpg" }]),
    );
    expect(await evo(f).perfil("syn-a")).toEqual({ nome: "Clínica A", numero: "5511999990000", fotoUrl: "https://pps.whatsapp.net/a.jpg" });
  });

  it("lê o formato antigo e, sem foto na lista, pergunta pelo número", async () => {
    const f = vi.fn<Fetch>(async (url) =>
      String(url).includes("fetchProfilePictureUrl")
        ? resposta(200, { wuid: "x", profilePictureUrl: "https://pps.whatsapp.net/b.jpg" })
        : resposta(200, [{ instance: { instanceName: "syn-b", owner: "5511888880000@s.whatsapp.net", profileName: "B", profilePictureUrl: null } }]),
    );
    expect(await evo(f).perfil("syn-b")).toMatchObject({ numero: "5511888880000", fotoUrl: "https://pps.whatsapp.net/b.jpg" });
  });

  it("sem foto nenhuma devolve fotoUrl null; instância inexistente devolve null", async () => {
    const semFoto = vi.fn<Fetch>(async (url) =>
      String(url).includes("fetchProfilePictureUrl") ? resposta(200, { profilePictureUrl: null }) : resposta(200, [{ name: "syn-c", ownerJid: "551177@s.whatsapp.net" }]),
    );
    expect((await evo(semFoto).perfil("syn-c"))?.fotoUrl).toBeNull();
    const vazio = vi.fn<Fetch>(async () => resposta(200, []));
    expect(await evo(vazio).perfil("syn-x")).toBeNull();
  });
});

describe("Evolution: montagem (fase 2)", () => {
  it("criar devolve a chave própria da instância (hash texto ou objeto)", async () => {
    expect(await evo(vi.fn<Fetch>(async () => resposta(201, { hash: "abc" }))).criarInstancia("syn-a")).toBe("abc");
    expect(await evo(vi.fn<Fetch>(async () => resposta(201, { hash: { apikey: "xyz" } }))).criarInstancia("syn-a")).toBe("xyz");
    expect(await evo(vi.fn<Fetch>(async () => resposta(201, {}))).criarInstancia("syn-a")).toBeNull();
  });

  it("webhook vai embrulhado em { webhook } só com MESSAGES_UPSERT", async () => {
    const f = vi.fn<Fetch>(async () => resposta(201, {}));
    await evo(f).definirWebhook("syn-a", "https://motor");
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://evo.teste/webhook/set/syn-a");
    expect(JSON.parse(String(init?.body))).toEqual({
      webhook: { enabled: true, url: "https://motor", byEvents: false, base64: false, events: ["MESSAGES_UPSERT"] },
    });
  });

  it("confere se o webhook já aponta para o motor", async () => {
    const f = vi.fn<Fetch>(async () => resposta(200, { enabled: true, url: "https://motor", events: ["MESSAGES_UPSERT"] }));
    const w = await evo(f).webhook("syn-a");
    expect(webhookNoMotor(w, "https://motor")).toBe(true);
    expect(webhookNoMotor(w, "https://outro")).toBe(false);
    expect(webhookNoMotor(null, "https://motor")).toBe(false);
  });

  it("apagar instância que não existe → false (conta como feito)", async () => {
    expect(await evo(vi.fn<Fetch>(async () => resposta(404, {}))).apagar("syn-a")).toBe(false);
    expect(await evo(vi.fn<Fetch>(async () => resposta(200, {}))).apagar("syn-a")).toBe(true);
  });
});

describe("Evolution: logout que não esconde erro (23/11)", () => {
  it("devolve o status e o motivo da Evolution", async () => {
    const ok = vi.fn<Fetch>(async () => resposta(200, { status: "SUCCESS", error: false, response: { message: "Instance logged out" } }));
    expect(await evo(ok).logout("syn-a")).toEqual({ ok: true, status: 200, motivo: "Instance logged out" });
    const caiu = vi.fn<Fetch>(async () => resposta(400, { status: 400, error: "Bad Request", response: { message: ["The \"syn-a\" instance is not connected"] } }));
    expect(await evo(caiu).logout("syn-a")).toEqual({ ok: false, status: 400, motivo: 'The "syn-a" instance is not connected' });
  });
});

describe("digitando… no WhatsApp de verdade (11/12/2026)", () => {
  const caminhos = (f: ReturnType<typeof vi.fn<Fetch>>) =>
    f.mock.calls.map(([url, init]) => `${new URL(String(url)).pathname} ${JSON.parse(String(init?.body ?? "{}")).presence ?? ""}`.trim());

  it("com digitando: fica online, digita e manda, e volta a offline no fim", async () => {
    const f = vi.fn<Fetch>(async () => resposta(201, { key: { id: "WA-1" } }));
    expect(await evo(f).enviarTexto("syn-a", "5511999990000", "Oi!", 1500)).toBe("WA-1");
    await new Promise((r) => setTimeout(r, 0));
    expect(caminhos(f)).toEqual(["/instance/setPresence/syn-a available", "/message/sendText/syn-a", "/instance/setPresence/syn-a unavailable"]);
    expect(JSON.parse(String(f.mock.calls[1][1]?.body)).delay).toBe(1500);
  });

  it("sem digitando (atraso 0): só manda, não mexe no online", async () => {
    const f = vi.fn<Fetch>(async () => resposta(201, { key: { id: "WA-2" } }));
    await evo(f).enviarTexto("syn-b", "5511999990000", "Oi!", 0);
    await new Promise((r) => setTimeout(r, 0));
    expect(caminhos(f)).toEqual(["/message/sendText/syn-b"]);
  });

  it("se ficar online falhar, a mensagem sai mesmo assim", async () => {
    const f = vi.fn<Fetch>(async (url) => (String(url).includes("setPresence") ? resposta(500, { erro: "x" }) : resposta(201, { key: { id: "WA-3" } })));
    expect(await evo(f).enviarTexto("syn-c", "5511999990000", "Oi!", 1500)).toBe("WA-3");
  });

  it("duas conversas do mesmo número digitando: só volta a offline quando as duas terminam", async () => {
    let soltar!: () => void;
    const segura = new Promise<void>((r) => (soltar = r));
    const f = vi.fn<Fetch>(async (url, init) => {
      if (String(url).includes("sendText") && String(init?.body).includes("primeira")) await segura;
      return resposta(201, { key: { id: "WA" } });
    });
    const e = evo(f);
    const primeira = e.enviarTexto("syn-d", "5511999990001", "primeira", 1500);
    await new Promise((r) => setTimeout(r, 0));
    await e.enviarTexto("syn-d", "5511999990002", "segunda", 1500);
    await new Promise((r) => setTimeout(r, 0));
    expect(caminhos(f).filter((c) => c.endsWith("unavailable"))).toHaveLength(0);
    soltar();
    await primeira;
    await new Promise((r) => setTimeout(r, 0));
    expect(caminhos(f).filter((c) => c.endsWith("unavailable"))).toHaveLength(1);
  });
});

describe("digitando… sem mandar mensagem (enquanto a IA pensa, 11/12/2026)", () => {
  it("fica online, manda composing para o número com o tempo pedido e volta a offline", async () => {
    const f = vi.fn<Fetch>(async () => resposta(201, { presence: "composing" }));
    await evo(f).digitando("syn-p", "5511999990000", 4000);
    await new Promise((r) => setTimeout(r, 0));
    const corpos = f.mock.calls.map(([url, init]) => [new URL(String(url)).pathname, JSON.parse(String(init?.body ?? "{}"))]);
    expect(corpos).toEqual([
      ["/instance/setPresence/syn-p", { presence: "available" }],
      ["/chat/sendPresence/syn-p", { number: "5511999990000", presence: "composing", delay: 4000 }],
      ["/instance/setPresence/syn-p", { presence: "unavailable" }],
    ]);
  });

  it("erro da Evolution vira erro (quem chama para de tentar) e mesmo assim volta a offline", async () => {
    const f = vi.fn<Fetch>(async (url) => (String(url).includes("sendPresence") ? resposta(400, { error: "x" }) : resposta(201, {})));
    await expect(evo(f).digitando("syn-q", "5511999990000", 4000)).rejects.toThrow(/digitando/);
    await new Promise((r) => setTimeout(r, 0));
    expect(String(f.mock.calls.at(-1)?.[1]?.body)).toContain("unavailable");
  });
});
