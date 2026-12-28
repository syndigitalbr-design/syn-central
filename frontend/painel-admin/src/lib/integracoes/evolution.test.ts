import { afterEach, describe, expect, it, vi } from "vitest";
import { anotarLid } from "../whatsapp/lid";
import { criarEvolution, diagnosticoDigitando, IntegracaoIndisponivel, OFFLINE_DEPOIS_MS, webhookNoMotor } from "./evolution";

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

describe("ouvirGrupos (22/12/2026)", () => {
  it("liga só os grupos e mantém as outras opções como estavam", async () => {
    const f = vi.fn<Fetch>(async (url) =>
      String(url).includes("/settings/find/") ? resposta(200, { rejectCall: true, msgCall: "", groupsIgnore: true, alwaysOnline: false, readMessages: true, readStatus: false, syncFullHistory: false, wavoipToken: "" }) : resposta(201, {}),
    );
    expect(await evo(f).ouvirGrupos("syn-a")).toBe(true);
    expect(String(f.mock.calls[1][0])).toBe("https://evo.teste/settings/set/syn-a");
    expect(JSON.parse(String(f.mock.calls[1][1]?.body))).toEqual({ rejectCall: true, groupsIgnore: false, alwaysOnline: false, readMessages: true, readStatus: false, syncFullHistory: false });
  });
  it("já ligado: não mexe; erro na leitura: não grava nada por cima", async () => {
    const ok = vi.fn<Fetch>(async () => resposta(200, { groupsIgnore: false }));
    expect(await evo(ok).ouvirGrupos("syn-a")).toBe(false);
    expect(ok).toHaveBeenCalledTimes(1);
    const ruim = vi.fn<Fetch>(async () => resposta(404, {}));
    await expect(evo(ruim).ouvirGrupos("syn-a")).rejects.toThrow(/não mostrou as opções/);
    expect(ruim).toHaveBeenCalledTimes(1);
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

describe("digitando… refeito (14/12/2026): online antes, offline 30 s depois, e também no @lid", () => {
  const passos = (f: ReturnType<typeof vi.fn<Fetch>>) =>
    f.mock.calls.map(([url, init]) => {
      const c = JSON.parse(String(init?.body ?? "{}"));
      return [new URL(String(url)).pathname, c.presence, c.number].filter(Boolean).join(" ");
    });
  const ok = () => vi.fn<Fetch>(async () => resposta(201, { key: { id: "WA-1", remoteJid: "5511999990000@s.whatsapp.net" } }));
  afterEach(() => vi.useRealTimers());

  it("fica online ANTES, manda o texto com o tempo de digitando e só volta a offline 30 s depois", async () => {
    vi.useFakeTimers();
    const f = ok();
    expect(await evo(f).enviarTexto("syn-r1", "5511999990000", "Oi!", 4000)).toBe("WA-1");
    expect(passos(f)).toEqual(["/instance/setPresence/syn-r1 available", "/message/sendText/syn-r1 5511999990000"]);
    expect(JSON.parse(String(f.mock.calls[1][1]?.body))).toMatchObject({ text: "Oi!", delay: 4000 });
    await vi.advanceTimersByTimeAsync(OFFLINE_DEPOIS_MS - 1000);
    expect(passos(f)).toHaveLength(2); // ainda online
    await vi.advanceTimersByTimeAsync(2000);
    expect(passos(f).at(-1)).toBe("/instance/setPresence/syn-r1 unavailable");
  });

  it("mensagens seguidas: não fica offline no meio (sem corrida) e só sai 30 s depois da última", async () => {
    vi.useFakeTimers();
    const f = ok();
    const e = evo(f);
    await e.enviarTexto("syn-r2", "5511999990000", "parte 1", 2000);
    await vi.advanceTimersByTimeAsync(1500);
    await e.enviarTexto("syn-r2", "5511999990000", "parte 2", 2000);
    expect(passos(f).filter((x) => x.includes("available"))).toHaveLength(1);
    expect(passos(f).some((x) => x.includes("unavailable"))).toBe(false);
    await vi.advanceTimersByTimeAsync(OFFLINE_DEPOIS_MS + 100);
    expect(passos(f).filter((x) => x.includes("unavailable"))).toHaveLength(1);
  });

  it("contato no endereço novo (@lid): o digitando vai também para o @lid, junto com o texto", async () => {
    anotarLid("syn-r3", "5511988887777", "123456789012345@lid");
    const f = ok();
    await evo(f).enviarTexto("syn-r3", "5511988887777", "Oi!", 3000);
    expect(passos(f)).toEqual(
      expect.arrayContaining(["/message/sendText/syn-r3 5511988887777", "/chat/sendPresence/syn-r3 composing 123456789012345@lid"]),
    );
    expect(diagnosticoDigitando()[0]).toMatchObject({ online: "ficou online", lid: "ok" });
  });

  it("sem digitando (atraso 0, ex.: avisos em grupo): só manda, sem online/offline", async () => {
    const f = ok();
    await evo(f).enviarTexto("syn-r4", "5511999990000", "aviso", 0);
    expect(passos(f)).toEqual(["/message/sendText/syn-r4 5511999990000"]);
  });

  it("se ficar online falhar, a mensagem sai mesmo assim (e o diagnóstico conta)", async () => {
    const f = vi.fn<Fetch>(async (url) => (String(url).includes("setPresence") ? resposta(400, { response: { message: ["x"] } }) : resposta(201, { key: { id: "WA-3" } })));
    expect(await evo(f).enviarTexto("syn-r5", "5511999990000", "Oi!", 1500)).toBe("WA-3");
    expect(diagnosticoDigitando()[0].online).toMatch(/não ficou online/);
  });
});

describe("digitando… sem mandar mensagem (enquanto a IA pensa, 11/12/2026)", () => {
  it("fica online e manda composing para o número com o tempo pedido", async () => {
    const f = vi.fn<Fetch>(async () => resposta(201, { presence: "composing" }));
    await evo(f).digitando("syn-p", "5511999990000", 4000);
    const corpos = f.mock.calls.map(([url, init]) => [new URL(String(url)).pathname, JSON.parse(String(init?.body ?? "{}"))]);
    expect(corpos).toEqual([
      ["/instance/setPresence/syn-p", { presence: "available" }],
      ["/chat/sendPresence/syn-p", { number: "5511999990000", presence: "composing", delay: 4000 }],
    ]);
  });

  it("erro da Evolution vira erro (quem chama para de tentar)", async () => {
    const f = vi.fn<Fetch>(async () => resposta(400, { error: "x" }));
    await expect(evo(f).digitando("syn-q", "5511999990000", 4000)).rejects.toThrow(/digitando/);
  });
});

describe("diagnóstico do digitando (/api/saude)", () => {
  it("anota tempo pedido, status e o formato do endereço, sem número nem texto", async () => {
    const f = vi.fn<Fetch>(async () => resposta(201, { key: { id: "WA-9", remoteJid: "123456789@lid" } }));
    await evo(f).enviarTexto("syn-x", "5511999990000", "texto secreto", 3000);
    const [r] = diagnosticoDigitando();
    expect(r).toMatchObject({ tipo: "texto", pediuMs: 3000, status: 201, erro: null, enviadoPara: "número", evolutionMandouPara: "@lid" });
    expect(JSON.stringify(r)).not.toContain("5511999990000");
    expect(JSON.stringify(r)).not.toContain("secreto");
  });

  it("anota o erro do digitando separado", async () => {
    const f = vi.fn<Fetch>(async () => resposta(400, { response: { message: ["sem whatsapp"] } }));
    await expect(evo(f).digitando("syn-x", "5511999990000", 4000)).rejects.toThrow();
    expect(diagnosticoDigitando()[0]).toMatchObject({ tipo: "so-digitando", status: 400, erro: "sem whatsapp" });
  });
});

describe("criar grupo por etapas (18/12/2026)", () => {
  type Pedido = { rota: string; corpo: { participants?: string[]; numbers?: string[]; description?: string } };
  function servidor(o: { semWhats?: string[]; recusa?: (p: string[]) => boolean; status?: number; nasceMesmoAssim?: boolean; descricaoFalha?: boolean; listaFalha?: "erro" | "caiu"; estado?: string }) {
    const pedidos: Pedido[] = [];
    const f = vi.fn<Fetch>(async (url, init) => {
      const rota = new URL(String(url)).pathname.replace("/syn-a", "");
      const corpo = init?.body ? JSON.parse(String(init.body)) : {};
      pedidos.push({ rota, corpo });
      if (rota === "/chat/whatsappNumbers") return resposta(200, [{ exists: !o.semWhats?.includes(corpo.numbers[0]) }]);
      if (rota === "/group/create") return o.recusa?.(corpo.participants) ? resposta(o.status ?? 400, { response: { message: ["Error creating group", "bad-request"] } }) : resposta(201, { id: "1203@g.us" });
      if (rota === "/group/fetchAllGroups" && o.listaFalha === "caiu") throw new Error("fetch failed");
      if (rota === "/group/fetchAllGroups" && o.listaFalha) return resposta(400, { response: { message: ["rate-overlimit"] } });
      if (rota === "/instance/connectionState") return o.estado === "sumiu" ? resposta(404, {}) : resposta(200, { instance: { state: o.estado ?? "open" } });
      if (rota === "/group/fetchAllGroups") return resposta(200, o.nasceMesmoAssim ? [{ id: "1777@g.us", subject: "Reservas", creation: Math.floor(Date.now() / 1000) }] : [{ id: "1@g.us", subject: "Reservas", creation: 1_600_000_000 }]);
      if (rota === "/group/updateGroupDescription" && o.descricaoFalha) return resposta(500, {});
      return resposta(200, {});
    });
    return { f, pedidos, criados: () => pedidos.filter((p) => p.rota === "/group/create").map((p) => p.corpo.participants) };
  }
  const A = "5511911111111";
  const B = "5511922222222";

  it("tira quem não tem WhatsApp, e a descrição que falha não derruba o grupo", async () => {
    const s = servidor({ semWhats: [B], descricaoFalha: true });
    expect(await evo(s.f).criarGrupo("syn-a", "Reservas", [A, B], "texto")).toBe("1203@g.us");
    expect(s.criados()).toEqual([[A]]);
  });

  it("recusou com todos: cria com uma pessoa e põe a outra depois", async () => {
    const s = servidor({ recusa: (p) => p.includes(A) });
    expect(await evo(s.f).criarGrupo("syn-a", "Reservas", [A, B])).toBe("1203@g.us");
    expect(s.criados()).toEqual([[A, B], [A], [B]]);
    expect(s.pedidos.at(-1)).toEqual({ rota: "/group/updateParticipant", corpo: { action: "add", participants: [A] } });
  });

  it("deu erro mas o grupo nasceu: usa ele e não cria outro", async () => {
    const s = servidor({ recusa: () => true, nasceMesmoAssim: true, status: 500 });
    expect(await evo(s.f).criarGrupo("syn-a", "Reservas", [A, B])).toBe("1777@g.us");
    expect(s.criados()).toHaveLength(1);
  });

  it("a Evolution caiu no meio: não insiste (podia criar dois)", async () => {
    const s = servidor({ recusa: () => true, status: 500 });
    await expect(evo(s.f).criarGrupo("syn-a", "Reservas", [A, B])).rejects.toThrow(/não criou o grupo/);
    expect(s.criados()).toHaveLength(1);
  });

  it("não criou mesmo: mostra o motivo de verdade e o outro caminho; número sem WhatsApp é dito na tela", async () => {
    await expect(evo(servidor({ recusa: () => true }).f).criarGrupo("syn-a", "Reservas", [A])).rejects.toThrow(/bad-request.*Ligar um grupo que já existe/);
    await expect(evo(servidor({ semWhats: [A] }).f).criarGrupo("syn-a", "Reservas", [A])).rejects.toThrow(/não reconhece este número: 5511911111111/);
  });

  // 28/12/2026: criar e listar falhavam juntos e a tela escondia o motivo
  it("criar e listar falharam: mostra os dois motivos e não tenta de novo", async () => {
    const s = servidor({ recusa: () => true, listaFalha: "erro" });
    await expect(evo(s.f).criarGrupo("syn-a", "Reservas", [A, B])).rejects.toThrow(/bad-request.*rate-overlimit.*Veja no celular/);
    expect(s.criados()).toHaveLength(1);
    await expect(evo(servidor({ recusa: () => true, listaFalha: "caiu" }).f).criarGrupo("syn-a", "Reservas", [A])).rejects.toThrow(/bad-request.*Veja no celular/);
  });

  it("criar e listar falharam com o número fora do ar: diz para reconectar", async () => {
    for (const estado of ["close", "connecting", "sumiu"])
      await expect(evo(servidor({ recusa: () => true, listaFalha: "erro", estado }).f).criarGrupo("syn-a", "Reservas", [A])).rejects.toThrow(/não está conectado.*bad-request/);
  });
});
