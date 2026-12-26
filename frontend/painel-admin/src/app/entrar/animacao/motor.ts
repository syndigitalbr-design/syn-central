/**
 * MOTOR DA ANIMAÇÃO DO LOGIN (26/12/2026). O campo de senha de verdade continua funcionando; aqui só
 * se desenha por cima dele. A senha nunca é guardada: usa-se a quantidade de letras e, por 200 ms, a
 * letra que acabou de ser digitada. Se algo falhar, `socorro()` mostra o campo normal do navegador.
 * Tempos e intensidades: ajustes.ts. Contas: matematica.ts.
 */
import { AJUSTES } from "./ajustes";
import {
  afundaCom, alturaQueda, caminho, descida, espalhar, freia, intervaloQueda, limitar, linhaDoCampo, mistura, passoMola,
  pontoDoArco, posicaoVoo, redistribuir, suave, trecho, vertices,
  type Campo, type Mola, type Ponto, type Voo,
} from "./matematica";

type TextoBotao = "entrar" | "entrando" | "certo";
type Bolinha = { el: HTMLElement; letra?: HTMLElement; nasceu: number; cai?: number; pousou: boolean };

export type Motor = {
  enviando(): void;
  /** Senha errada. `aviso(false)` abre o espaço da mensagem; `aviso(true)` mostra. */
  errou(aviso: (visivel: boolean) => void): void;
  outroErro(aviso: (visivel: boolean) => void): void;
  /** Senha certa: `navegar` abre o painel por trás da animação. */
  acertou(navegar: () => void): void;
  desligar(): void;
};

const SVG = "http://www.w3.org/2000/svg";
const svg = (tag: string, atributos: Record<string, string> = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  return el;
};
const criar = (classe: string) => {
  const el = document.createElement("i");
  el.className = classe;
  return el;
};
/** Se a tela engasgar, a animação atrasa em vez de pular um pedaço. */
const PASSO_MAX = 50;

export const reduzirMovimento = () => AJUSTES.respeitarReduzirMovimento && matchMedia("(prefers-reduced-motion: reduce)").matches;

function preenchidoPeloNavegador(el: HTMLInputElement): boolean {
  try {
    return el.matches(":autofill");
  } catch {
    return false;
  }
}

/** Troca o texto do botão: o atual sobe e some, o novo entra por baixo. */
function trocarTexto(botao: HTMLElement, novo: TextoBotao, simples: boolean) {
  const ordem: TextoBotao[] = ["entrar", "entrando", "certo"];
  const atual = (botao.dataset.texto as TextoBotao | undefined) ?? "entrar";
  if (atual === novo) return;
  botao.dataset.texto = novo;
  botao.setAttribute("aria-label", novo === "certo" ? "Tudo certo" : novo === "entrando" ? "Entrando" : "Entrar");
  const sobe = ordem.indexOf(novo) > ordem.indexOf(atual) ? 1 : -1;
  const op: KeyframeAnimationOptions = { duration: AJUSTES.botao.troca, easing: "ease-out", fill: "forwards" };
  const longe = (d: number) => (simples ? {} : { transform: `translateY(${d * 90}%)` });
  const perto = simples ? {} : { transform: "translateY(0)" };
  for (const nome of ordem) {
    const el = botao.querySelector<HTMLElement>(`[data-rotulo="${nome}"]`);
    if (!el || (nome !== novo && nome !== atual)) continue;
    el.getAnimations().forEach((a) => a.cancel());
    el.style.opacity = nome === novo ? "1" : "0";
    if (nome === novo) el.animate([{ opacity: 0, ...longe(sobe) }, { opacity: 1, ...perto }], op);
    else el.animate([{ opacity: 1, ...perto }, { opacity: 0, ...longe(-sobe) }], op);
  }
  const giro = botao.querySelector<HTMLElement>(".login-giro");
  giro?.getAnimations().forEach((a) => a.cancel());
  if (novo === "entrando") giro?.animate([{ transform: "rotate(0)" }, { transform: "rotate(360deg)" }], { duration: AJUSTES.botao.giro, iterations: Infinity });
}

/** Abre (ou fecha) o espaço da mensagem e mostra (ou esconde) o texto. */
function animarAviso(espaco: HTMLElement, visivel: boolean, simples: boolean, mudar: () => void) {
  const dentro = espaco.firstElementChild as HTMLElement;
  const antes = espaco.offsetHeight;
  const opacidade = getComputedStyle(dentro).opacity;
  mudar();
  const depois = espaco.scrollHeight;
  espaco.getAnimations().forEach((a) => a.cancel());
  if (!simples && Math.abs(depois - antes) > 1) {
    espaco.animate([{ height: `${antes}px` }, { height: `${depois}px` }], { duration: AJUSTES.erro.afundar * 0.85, easing: "ease-in-out" });
  }
  dentro.style.opacity = visivel ? "1" : "0";
  dentro.getAnimations().forEach((a) => a.cancel());
  dentro.animate([{ opacity: opacidade }, { opacity: visivel ? 1 : 0 }], { duration: AJUSTES.fadeSimples, easing: "ease-out" });
}

export function criarMotor(raiz: HTMLElement): Motor {
  const achar = <T extends HTMLElement>(s: string) => {
    const el = raiz.querySelector<T>(s);
    if (!el) throw new Error(`login: faltou ${s}`);
    return el;
  };
  const form = achar<HTMLFormElement>("form");
  const email = achar<HTMLInputElement>('input[name="email"]');
  const senha = achar<HTMLInputElement>('input[name="senha"]');
  const botao = achar<HTMLButtonElement>('button[type="submit"]');
  const espaco = achar<HTMLElement>("[data-aviso]");
  return reduzirMovimento() ? motorSimples(raiz, email, senha, botao, espaco) : motorCompleto(raiz, form, email, senha, botao, espaco);
}

// ─────────────────────────────── reduzir movimento: só fades ───────────────────────────────

function motorSimples(raiz: HTMLElement, email: HTMLInputElement, senha: HTMLInputElement, botao: HTMLElement, espaco: HTMLElement): Motor {
  const aoPreencher = (e: Event) => {
    if ((e as InputEvent).inputType) return;
    const cor = getComputedStyle(e.currentTarget as Element).color;
    (e.currentTarget as HTMLElement).animate({ webkitTextFillColor: ["transparent", cor] } as PropertyIndexedKeyframes, { duration: AJUSTES.fadeSimples });
  };
  for (const c of [email, senha]) c.addEventListener("input", aoPreencher);
  const erro = (limpar: boolean) => (aviso: (v: boolean) => void) => {
    trocarTexto(botao, "entrar", true);
    senha.readOnly = false;
    if (limpar) {
      senha.value = "";
      senha.focus();
    }
    animarAviso(espaco, true, true, () => aviso(true));
  };
  return {
    enviando() {
      senha.readOnly = true;
      trocarTexto(botao, "entrando", true);
    },
    errou: erro(true),
    outroErro: erro(false),
    acertou(navegar) {
      trocarTexto(botao, "certo", true);
      const p = montarPalco(raiz);
      navegar();
      quandoPainelPronto(p.palco, () => {
        p.palco.animate({ opacity: [1, 0] }, { duration: AJUSTES.fadeSimples, fill: "forwards" }).finished.finally(() => p.palco.remove());
      });
    },
    desligar() {
      for (const c of [email, senha]) c.removeEventListener("input", aoPreencher);
    },
  };
}

// ─────────────────────────────── animação completa ───────────────────────────────

function motorCompleto(raiz: HTMLElement, form: HTMLElement, email: HTMLInputElement, senha: HTMLInputElement, botao: HTMLElement, espaco: HTMLElement): Motor {
  const D = AJUSTES.digitando;
  const P = AJUSTES.preenchimento;
  const E = AJUSTES.erro;

  // camada da senha: linha elástica + bolinhas + cursor
  const camada = document.createElement("span");
  camada.className = "login-camada";
  camada.setAttribute("aria-hidden", "true");
  const desenho = svg("svg");
  const halo = svg("path", { class: "halo" });
  const fundo = svg("path", { class: "fundo" });
  const linha = svg("path", { class: "linha" });
  desenho.append(halo, fundo, linha);
  const cursor = criar("login-cursor");
  const grupo = document.createElement("span");
  camada.append(desenho, grupo, cursor);
  senha.parentElement!.append(camada);
  form.dataset.anim = "on";

  let campo: Campo = { w: 0, h: 0, r: 0, borda: 0 };
  let recuo = { esq: 0, dir: 0 };
  let passoLetra = 8; // distância entre uma bolinha e outra, igual à do navegador
  let raioBola = 2.6;
  let centro = 0; // altura das bolinhas com a linha reta
  let alturaLetra = 20;
  let fonte = "";

  let bolinhas: Bolinha[] = [];
  let nativo = false; // true = o navegador mostra a senha do jeito dele, sem a nossa camada
  const mola: Mola = { pos: 0, vel: 0 };
  let relogio = 0;
  let ultimo = 0;
  let quadro = 0;
  let ligado = true;
  let fase: "digitando" | "esperando" | "erro" = "digitando";
  let fimDaVolta = 0; // depois do arremesso, a mola fica mais solta até aqui
  let erroT0 = 0;
  let erroFeito = { lancou: false, mostrou: false };
  let erroLargada: number[] = [];
  let avisar: ((v: boolean) => void) | null = null;
  let cor: "normal" | "falha" = "normal";
  // mexendo no meio da senha (clicou nela, moveu o cursor ou selecionou): a linha fica reta e firme, e o
  // toque, o cursor e a seleção do navegador caem exatamente em cima das bolinhas
  let editando = false;
  let selecao: { a: number; b: number } | null = null; // antes de cada tecla
  let quedaAte = 0;
  let timers: number[] = [];

  // preenchimento automático
  let pedido: { email: boolean; senha: boolean; colou: boolean } | null = null;
  let letrasEmail: { caixa: HTMLElement; anims: Animation[] } | null = null;
  let pulsar = false;
  let emailSaindo = ""; // e-mail da conta anterior, que some antes de entrar o novo

  function medir() {
    const s = getComputedStyle(senha);
    const caixa = senha.getBoundingClientRect();
    const pai = senha.parentElement!.getBoundingClientRect();
    campo = { w: caixa.width, h: caixa.height, r: parseFloat(s.borderBottomLeftRadius) || 0, borda: parseFloat(s.borderTopWidth) || 1 };
    recuo = { esq: parseFloat(s.paddingLeft) + campo.borda, dir: parseFloat(s.paddingRight) + campo.borda };
    camada.style.transform = `translate(${caixa.left - pai.left}px,${caixa.top - pai.top}px)`;
    fonte = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const lapis = document.createElement("canvas").getContext("2d");
    const tamanho = parseFloat(s.fontSize);
    alturaLetra = tamanho * 1.25;
    centro = campo.h / 2;
    passoLetra = tamanho * 0.5;
    if (lapis) {
      lapis.font = fonte;
      const m = lapis.measureText("•");
      const alto = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      if (m.width > 2) passoLetra = m.width;
      if (alto > 2) {
        raioBola = alto / 2;
        centro = campo.h / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      }
    }
    // a medida que vale é a do próprio navegador (cada um usa uma bolinha diferente)
    const prova = document.createElement("input");
    prova.type = "password";
    prova.autocomplete = "off";
    prova.tabIndex = -1;
    prova.value = "x".repeat(20);
    prova.style.cssText = `position:fixed;left:0;top:0;width:1px;padding:0;border:0;visibility:hidden;font:${fonte}`;
    camada.append(prova);
    const largura = prova.scrollWidth / 20;
    prova.remove();
    if (largura > 3 && largura < tamanho * 1.5) passoLetra = largura;
  }

  const espacoAbaixo = () => {
    const base = senha.getBoundingClientRect().bottom;
    const aviso = espaco.offsetHeight > 0 ? espaco.querySelector("[data-aviso-texto]") : null;
    return (aviso ?? botao).getBoundingClientRect().top - base;
  };
  let abaixo = 16;
  const xDe = (i: number) => recuo.esq + (i + 0.5) * passoLetra - senha.scrollLeft;

  function mostrarNativo(sim: boolean) {
    nativo = sim;
    senha.toggleAttribute("data-oculto", !sim);
    senha.toggleAttribute("data-nativo", sim);
    camada.style.display = sim ? "none" : "";
    if (sim) senha.style.clipPath = "";
  }

  function socorro() {
    ligado = false;
    cancelAnimationFrame(quadro);
    timers.forEach(clearTimeout);
    mostrarNativo(true);
    senha.readOnly = false;
    fimEmail();
    delete form.dataset.anim;
    botao.style.transform = "";
  }
  const seguro = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => {
    try {
      f(...a);
    } catch (e) {
      console.warn("Animação do login desligada:", e);
      socorro();
    }
  };
  const depois = (ms: number, f: () => void) => timers.push(window.setTimeout(seguro(f), ms));

  function acordar() {
    if (quadro || !ligado) return;
    ultimo = performance.now();
    quadro = requestAnimationFrame(desenhar);
  }

  // ── bolinhas ──
  function nova(letra?: string, cai?: number): Bolinha {
    const el = criar("login-bolinha");
    el.style.width = el.style.height = `${raioBola * 2}px`;
    el.style.opacity = "0"; // aparece no próximo quadro, já no lugar
    const b: Bolinha = { el, nasceu: relogio, cai, pousou: cai === undefined };
    grupo.append(el);
    if (letra) {
      b.letra = criar("login-letra");
      b.letra.style.font = fonte;
      b.letra.style.fontStyle = "normal";
      b.letra.style.lineHeight = `${alturaLetra}px`;
      b.letra.textContent = letra;
      grupo.append(b.letra);
    }
    return b;
  }
  function tirar(b: Bolinha) {
    b.el.remove();
    b.letra?.remove();
  }
  function zerar() {
    bolinhas.forEach(tirar);
    bolinhas = [];
    grupo.replaceChildren();
  }
  /** Deixa a quantidade de bolinhas igual ao campo, sem animação de entrada. */
  function acertarQuantidade() {
    const n = senha.value.length;
    while (bolinhas.length > n) tirar(bolinhas.pop()!);
    while (bolinhas.length < n) bolinhas.push(nova());
    for (const b of bolinhas) {
      b.cai = undefined;
      b.pousou = true;
    }
  }

  // ── o desenho de cada quadro ──
  const desenhar = seguro((agora: number) => {
    quadro = 0;
    const dt = Math.min(PASSO_MAX, Math.max(0, agora - ultimo));
    ultimo = agora;
    relogio += dt;

    let bico = 0;
    let apoio = 0; // 0 = na altura do texto, 1 = encostada na linha
    let junta = 0;
    let alvo = afundaCom(bolinhas.filter((b) => b.pousou).length, campo.w, abaixo);
    if (editando) alvo = 0;
    if (fase === "esperando") alvo *= AJUSTES.esperando.tensao;
    let vivo = false;

    if (fase === "erro") {
      vivo = true;
      const t = relogio - erroT0;
      const p = suave(trecho(t, 0, E.afundar));
      if (t < E.afundar + E.pausa) {
        bico = E.bico * p;
        apoio = p;
        junta = suave(trecho(t, E.afundar * 0.15, E.afundar));
        mola.pos = mistura(erroLargada[0] ?? 0, campo.w * E.profundidade, p);
        mola.vel = 0;
      } else if (!erroFeito.lancou) {
        erroFeito.lancou = true;
        lancar();
        fimDaVolta = relogio + 900;
        alvo = 0;
      }
      if (t >= E.mensagem && !erroFeito.mostrou) {
        erroFeito.mostrou = true;
        cor = "normal";
        fase = "digitando";
        const f = avisar;
        if (f) animarAviso(espaco, true, false, () => f(true));
        abaixo = espacoAbaixo();
      }
    }
    if (fase !== "erro" || erroFeito.lancou) {
      passoMola(mola, alvo, relogio < fimDaVolta ? E.molaVolta : editando ? D.molaEditando : D.mola, dt);
      if (Math.abs(mola.pos - alvo) > 0.05 || Math.abs(mola.vel) > 1) vivo = true;
      else {
        mola.pos = alvo;
        mola.vel = 0;
      }
    }

    // bolinhas e letras
    const n = bolinhas.length;
    const ate = campo.w - recuo.dir + 1;
    const juntas = Math.min(raioBola * 1.7, (campo.w * 0.4) / Math.max(1, n));
    bolinhas.forEach((b, i) => {
      let x = xDe(i);
      const visivel = x > recuo.esq - 1 && x < ate;
      if (junta) x = mistura(limitar(x, recuo.esq, ate), campo.w / 2 + (i - (n - 1) / 2) * juntas, junta);
      const cede = descida(campo, x, mola.pos, bico);
      let y = mistura(centro + cede, campo.h - campo.borda - raioBola + cede, apoio);
      let escala = 1;
      let opacidade = visivel ? 1 : 0;
      if (b.letra) {
        const t = relogio - b.nasceu;
        const s = trecho(t, D.letraVisivel, D.letraVisivel + D.letraEncolhe);
        escala = s;
        if (s >= 1 || !visivel) {
          b.letra.remove();
          b.letra = undefined;
          escala = 1;
        } else {
          vivo = true;
          b.letra.style.opacity = String(1 - s * s);
          b.letra.style.transform = `translate(${x}px,${campo.h / 2 + cede}px) translate(-50%,-50%) scale(${1 - 0.75 * s})`;
        }
      }
      if (b.cai !== undefined) {
        const q = trecho(relogio, b.cai, b.cai + P.queda);
        y -= P.altura * alturaQueda(q);
        opacidade *= limitar(q * 4);
        if (q >= 0.62 && !b.pousou) {
          b.pousou = true;
          mola.vel += D.balanco * 0.5;
        }
        if (q >= 1) b.cai = undefined;
        else vivo = true;
      }
      b.el.style.opacity = String(opacidade);
      b.el.style.transform = `translate(${x - raioBola}px,${y - raioBola}px) scale(${escala})`;
    });
    if (quedaAte) {
      vivo = true;
      if (relogio >= quedaAte) {
        quedaAte = 0;
        if (pulsar) pulso();
      }
    }

    // cursor de digitar
    const pos = senha.selectionStart ?? n;
    const comCursor = fase === "digitando" && document.activeElement === senha && pos === senha.selectionEnd && !nativo;
    cursor.style.display = comCursor ? "" : "none";
    if (comCursor) {
      const x = xDe(pos - 0.5);
      cursor.style.height = `${alturaLetra}px`;
      cursor.style.transform = `translate(${x}px,${campo.h / 2 - alturaLetra / 2 + descida(campo, x, mola.pos)}px)`;
    }

    // linha: reta e sem cor de erro = a borda original do campo; senão, o desenho entra no lugar dela
    const reta = Math.abs(mola.pos) < 0.05 && cor === "normal";
    desenho.style.display = reta ? "none" : "";
    senha.style.clipPath = reta ? "" : `inset(-8px -8px ${campo.r}px -8px)`;
    if (!reta) {
      const d = caminho(linhaDoCampo(campo, mola.pos, bico));
      const estilo = getComputedStyle(senha);
      linha.setAttribute("d", d);
      linha.setAttribute("stroke-width", String(campo.borda));
      (linha as SVGElement).style.stroke = cor === "falha" ? "var(--falha)" : estilo.borderTopColor;
      // sobe 1px por dentro para não aparecer a emenda com o campo
      fundo.setAttribute("d", `${d}v-1H${campo.borda / 2}Z`);
      halo.setAttribute("d", d);
      halo.setAttribute("stroke-width", String(campo.borda + 6));
    }

    // encostou no botão: ele desce um pouquinho
    if (fase === "erro") {
      const y = senha.getBoundingClientRect().bottom + mola.pos;
      const topo = espaco.offsetTop + espaco.offsetHeight ? botao.getBoundingClientRect().top : Infinity;
      const empurra = erroFeito.lancou ? 0 : limitar(y - topo + empurrado, 0, E.empurraBotao);
      if (empurra !== empurrado) {
        empurrado = empurra;
        botao.style.transform = empurra ? `translateY(${empurra}px)` : "";
      }
    }
    if (vivo && !quadro) quadro = requestAnimationFrame(desenhar);
  });
  let empurrado = 0;

  const piscar = cursor.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: 1060, iterations: Infinity });

  // ── senha errada: arremesso ──
  function lancar() {
    const caixa = senha.getBoundingClientRect();
    const cartao = (senha.closest(".cartao") ?? form).getBoundingClientRect();
    const naLayer = espalhar(bolinhas, AJUSTES.maxBolinhas).map((b) => b.el.getBoundingClientRect());
    const ceu = document.createElement("div");
    ceu.className = "login-voo";
    ceu.setAttribute("aria-hidden", "true");
    const metade = Math.min(innerWidth / 2 - 14, cartao.width * E.abertura);
    const meio = caixa.left + caixa.width / 2;
    const topo = Math.max(raioBola * 2 + 6, cartao.top - E.acimaDoCartao);
    const voos = naLayer.map((r, i) => {
      const el = criar("login-bolinha");
      el.style.width = el.style.height = `${raioBola * 2}px`;
      ceu.append(el);
      const lado = naLayer.length > 1 ? (i / (naLayer.length - 1)) * 2 - 1 : 0;
      const x0 = r.left + r.width / 2;
      const voo: Voo = { x0, y0: r.top + r.height / 2, lado, topo, chao: innerHeight - raioBola * 1.5, espalha: Math.max(0, metade - Math.abs(x0 - meio)) };
      return { el, voo };
    });
    // a cor sai do estilo de visual do painel: a camada fica dentro dele
    raiz.append(ceu);
    let t = 16; // um quadro na frente, para sair junto com a linha
    let antes = performance.now();
    const voar = (agora: number) => {
      t += Math.min(PASSO_MAX, agora - antes);
      antes = agora;
      let restam = false;
      for (const { el, voo } of voos) {
        const p = posicaoVoo(voo, t);
        el.style.transform = `translate(${p.x - raioBola}px,${p.y - raioBola}px) scale(${p.escala})`;
        el.style.opacity = String(p.opacidade);
        if (!p.fim) restam = true;
      }
      if (restam) requestAnimationFrame(voar);
      else ceu.remove();
    };
    voar(antes);

    zerar();
    // já pode digitar de novo, sem esperar as bolinhas caírem
    senha.value = "";
    senha.readOnly = false;
    senha.focus({ preventScroll: true });
    trocarTexto(botao, "entrar", false);
    empurrado = 0;
    botao.style.transform = "";
  }

  // ── preenchimento automático ──
  function pulso() {
    pulsar = false;
    botao.animate([{ scale: 1 }, { scale: P.pulso }, { scale: 1 }], { duration: 320, easing: "ease-in-out" });
  }
  function fimEmail() {
    letrasEmail?.anims.forEach((a) => a.cancel());
    letrasEmail?.caixa.remove();
    letrasEmail = null;
    email.removeAttribute("data-oculto");
    email.setAttribute("data-nativo", "");
  }
  function animarEmail(atraso: number) {
    fimEmail();
    const s = getComputedStyle(email);
    const lapis = document.createElement("canvas").getContext("2d");
    const texto = [...email.value];
    if (!lapis || !texto.length) return;
    email.removeAttribute("data-nativo");
    email.setAttribute("data-oculto", "");
    lapis.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const caixa = document.createElement("span");
    caixa.className = "login-camada";
    caixa.setAttribute("aria-hidden", "true");
    const esq = parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth);
    const dir = parseFloat(s.paddingRight) + parseFloat(s.borderRightWidth);
    Object.assign(caixa.style, {
      left: `${email.offsetLeft + esq}px`,
      top: `${email.offsetTop}px`,
      width: `${email.offsetWidth - esq - dir}px`,
      height: `${email.offsetHeight}px`,
      lineHeight: `${email.offsetHeight}px`,
      overflow: "hidden",
    });
    if (emailSaindo) {
      const velho = criar("login-letra");
      velho.style.font = lapis.font;
      velho.style.lineHeight = "inherit";
      velho.textContent = emailSaindo;
      emailSaindo = "";
      caixa.append(velho);
      velho.animate({ opacity: [1, 0] }, { duration: P.apagaAntigo, fill: "forwards" });
    }
    const cada = 100;
    const entre = (P.email - cada) / Math.max(1, texto.length - 1);
    let antes = "";
    const anims = texto.map((c, i) => {
      const el = criar("login-letra");
      el.style.font = lapis.font;
      el.style.lineHeight = "inherit";
      el.style.left = `${lapis.measureText(antes).width}px`;
      el.textContent = c;
      antes += c;
      caixa.append(el);
      return el.animate([{ opacity: 0, transform: `translateY(${P.letraSobe}px)` }, { opacity: 1, transform: "translateY(0)" }], {
        duration: cada, delay: atraso + i * entre, fill: "both", easing: "ease-out",
      });
    });
    email.parentElement!.append(caixa);
    const minha = { caixa, anims };
    letrasEmail = minha;
    anims.at(-1)!.finished.then(() => letrasEmail === minha && fimEmail()).catch(() => {});
  }

  /** Bolinhas caindo de cima do campo (senha preenchida pelo navegador ou colada). */
  function animarQueda(atraso: number) {
    zerar();
    editando = false;
    const n = senha.value.length;
    const caem = Math.min(n, AJUSTES.maxBolinhas);
    const entre = intervaloQueda(caem);
    for (let i = 0; i < n; i++) bolinhas.push(nova(undefined, relogio + atraso + Math.min(i, caem - 1) * entre));
    quedaAte = relogio + atraso + (caem - 1) * entre + P.queda + P.assenta;
  }

  const comecarPreenchimento = seguro(() => {
    const p = pedido;
    pedido = null;
    if (!p || fase !== "digitando") return;
    const trocouEmail = p.email && email.value.length > 0;
    const trocouSenha = p.senha && senha.value.length > 0;
    // troca de conta: o que estava lá some primeiro
    const atraso = (trocouSenha && bolinhas.length) || (trocouEmail && emailSaindo) ? P.apagaAntigo : 0;
    if (trocouSenha && bolinhas.length) {
      const velhas = grupo.cloneNode(true) as HTMLElement;
      camada.append(velhas);
      velhas.animate({ opacity: [1, 0] }, { duration: P.apagaAntigo, fill: "forwards" }).finished.finally(() => velhas.remove());
    }
    if (trocouEmail) animarEmail(atraso);
    if (trocouSenha) {
      mostrarNativo(false);
      animarQueda(atraso + (trocouEmail ? P.inicioSenha : 0));
      pulsar = !p.colou;
    }
    acordar();
  });
  function pedirPreenchimento(qual: "email" | "senha", colou = false) {
    if (!pedido) {
      pedido = { email: false, senha: false, colou };
      // o navegador avisa um campo de cada vez: espera o outro para animar os dois juntos
      requestAnimationFrame(comecarPreenchimento);
    }
    pedido[qual] = true;
  }
  /** Vai direto para o final (a pessoa começou a digitar ou clicou em Entrar no meio). */
  function pularParaFim() {
    pedido = null;
    pulsar = false;
    quedaAte = 0;
    fimEmail();
    if (senha.value.length > 0 || !nativo) {
      mostrarNativo(false);
      acertarQuantidade();
    }
  }

  // ── eventos dos campos ──
  let tamanhoEmail = email.value.length;
  let emailAntes = email.value;
  const digitouEmail = seguro((e: Event) => {
    const tipo = (e as InputEvent).inputType;
    const n = email.value.length;
    if (e.type === "change" && n === tamanhoEmail) return;
    const salto = Math.abs(n - tamanhoEmail) !== 1;
    const anterior = emailAntes;
    tamanhoEmail = n;
    emailAntes = email.value;
    if ((!tipo && (salto || preenchidoPeloNavegador(email))) || tipo === "insertReplacementText") {
      if (n) {
        emailSaindo = anterior;
        return pedirPreenchimento("email");
      }
    }
    fimEmail();
  });

  const digitouSenha = seguro((e: Event) => {
    const tipo = (e as InputEvent).inputType;
    const n = senha.value.length;
    const antes = bolinhas.length;
    if (e.type === "change" && n === antes) return;
    piscar.currentTime = 0;
    if (nativo && !antes && n && !tipo && carregouPreenchido) {
      // já estava na tela com o texto do navegador: não anima de novo
      carregouPreenchido = false;
      mostrarNativo(false);
      acertarQuantidade();
      return acordar();
    }
    if (n && (!tipo || tipo === "insertReplacementText" || tipo === "insertFromPaste" || tipo === "insertFromDrop")) {
      return pedirPreenchimento("senha", tipo === "insertFromPaste" || tipo === "insertFromDrop");
    }
    mostrarNativo(false);
    pedido = null;
    if (quedaAte) {
      quedaAte = 0;
      pulsar = false;
      for (const b of bolinhas) {
        b.cai = undefined;
        b.pousou = true;
      }
    }
    // o que entrou e o que saiu, também quando a letra troca um pedaço selecionado
    const fim = senha.selectionStart ?? n;
    const inicio = Math.min(selecao?.a ?? fim, fim);
    const entrou = selecao ? fim - inicio : Math.max(0, n - antes);
    const saiu = antes + entrou - n;
    selecao = null;
    if (saiu >= 0 && inicio + saiu <= antes) {
      const novas = Array.from({ length: entrou }, (_, i) => nova(senha.value[inicio + i]));
      bolinhas.splice(inicio, saiu, ...novas).forEach(tirar);
    }
    if (bolinhas.length !== n) acertarQuantidade();
    // voltou a escrever no fim (ou apagou tudo): a linha volta a sentir o peso
    if (!n || (entrou > 0 && fim === n)) editando = false;
    abaixo = espacoAbaixo();
    if (!editando) mola.vel += n >= antes ? D.balanco : -D.balanco * 0.6;
    acordar();
  });

  let carregouPreenchido = false;
  const sinalNavegador = seguro((e: AnimationEvent) => {
    const el = e.target as HTMLInputElement;
    if (el !== email && el !== senha) return;
    if (e.animationName === "login-digitado") {
      // deixou de estar preenchido pelo navegador (ou só passou o mouse numa conta salva)
      if (el === senha && nativo && !senha.value) mostrarNativo(false);
      return;
    }
    if (e.animationName !== "login-preenchido") return;
    if (!el.value) {
      // o navegador ainda não deixa ler: mostra o texto dele, sem a nossa camada
      if (!navigator.userActivation?.hasBeenActive) carregouPreenchido = true;
      if (el === senha) {
        zerar();
        mostrarNativo(true);
      } else el.setAttribute("data-nativo", "");
      return;
    }
    // preencheu sem avisar por evento
    if (el === senha && bolinhas.length !== el.value.length) pedirPreenchimento("senha");
    if (el === email && !letrasEmail && !el.hasAttribute("data-nativo")) pedirPreenchimento("email");
  });

  const mexeuCursor = () => {
    if (document.activeElement !== senha) return;
    piscar.currentTime = 0;
    const [a, b] = [senha.selectionStart ?? 0, senha.selectionEnd ?? 0];
    if (a !== b || b < senha.value.length) editando = true;
    acordar();
  };
  const antesDeDigitar = () => {
    selecao = { a: senha.selectionStart ?? 0, b: senha.selectionEnd ?? 0 };
  };
  const tocou = () => {
    if (fase !== "digitando" || !senha.value) return;
    editando = true;
    acordar();
  };
  const saiuDoCampo = () => {
    editando = false;
    acordar();
  };
  const redesenhar = () => acordar();
  const remedir = seguro(() => {
    medir();
    abaixo = espacoAbaixo();
    for (const b of bolinhas) b.el.style.width = b.el.style.height = `${raioBola * 2}px`;
    acordar();
  });

  const ouvir: [EventTarget, string, EventListener][] = [
    [email, "input", digitouEmail as EventListener],
    [email, "change", digitouEmail as EventListener],
    [senha, "input", digitouSenha as EventListener],
    [senha, "change", digitouSenha as EventListener],
    [raiz, "animationstart", sinalNavegador as EventListener],
    [document, "selectionchange", mexeuCursor],
    [senha, "select", mexeuCursor],
    [senha, "keyup", mexeuCursor],
    [senha, "pointerup", mexeuCursor],
    [senha, "scroll", redesenhar],
    [senha, "focus", redesenhar],
    [senha, "blur", saiuDoCampo],
    [senha, "beforeinput", antesDeDigitar],
    [senha, "pointerdown", tocou],
    [senha, "pointerenter", redesenhar],
    [senha, "pointerleave", redesenhar],
    [window, "resize", remedir as EventListener],
  ];
  for (const [alvo, nome, f] of ouvir) alvo.addEventListener(nome, f);

  try {
    medir();
    abaixo = espacoAbaixo();
    if (preenchidoPeloNavegador(senha) && !senha.value) {
      carregouPreenchido = true;
      mostrarNativo(true);
    } else {
      mostrarNativo(false);
      acertarQuantidade();
    }
    email.setAttribute("data-nativo", "");
    mola.pos = afundaCom(bolinhas.length, campo.w, abaixo);
  } catch (e) {
    socorro();
    throw e;
  }
  document.fonts?.ready.then(() => ligado && remedir());
  acordar();

  return {
    enviando: seguro(() => {
      pularParaFim();
      editando = false;
      fase = "esperando";
      senha.readOnly = true;
      trocarTexto(botao, "entrando", false);
      acordar();
    }),
    errou(aviso) {
      if (!ligado) return semAnimacao(aviso, true);
      seguro(() => {
        fase = "erro";
        cor = "falha";
        avisar = aviso;
        erroT0 = relogio;
        erroFeito = { lancou: false, mostrou: false };
        erroLargada = [mola.pos];
        for (const b of bolinhas) {
          b.letra?.remove();
          b.letra = undefined;
        }
        animarAviso(espaco, false, false, () => aviso(false));
        acordar();
      })();
    },
    outroErro(aviso) {
      if (!ligado) return semAnimacao(aviso, false);
      seguro(() => {
        fase = "digitando";
        senha.readOnly = false;
        trocarTexto(botao, "entrar", false);
        animarAviso(espaco, true, false, () => aviso(true));
        depois(AJUSTES.erro.afundar, () => {
          abaixo = espacoAbaixo();
          acordar();
        });
        acordar();
      })();
    },
    acertou(navegar) {
      let foi = false;
      const ir = () => {
        if (!foi) navegar();
        foi = true;
      };
      try {
        if (!ligado) return ir();
        const pontos = linhaDoCampo(campo, mola.pos);
        const caixa = senha.getBoundingClientRect();
        const todas = bolinhas.map((b) => {
          const r = b.el.getBoundingClientRect();
          return { x: limitar(r.left + r.width / 2, caixa.left, caixa.right), y: r.top + r.height / 2 };
        });
        // senha longa: 16 bolinhas com o mesmo espaço entre elas, da primeira à última
        const bolas = todas.length > AJUSTES.maxBolinhas ? redistribuir(todas, AJUSTES.maxBolinhas) : todas;
        encerrar();
        cenaCerta(raiz, { campo, pontos, afunda: mola.pos, bolas, raioBola }, ir);
      } catch (e) {
        console.warn("Animação do login desligada:", e);
        document.querySelector(".login-palco")?.remove();
        ir();
      }
    },
    desligar() {
      encerrar();
      mostrarNativo(true);
      fimEmail();
      camada.remove();
      senha.removeAttribute("data-nativo");
      delete form.dataset.anim;
    },
  };

  function encerrar() {
    ligado = false;
    cancelAnimationFrame(quadro);
    quadro = 0;
    timers.forEach(clearTimeout);
    timers = [];
    for (const [alvo, nome, f] of ouvir) alvo.removeEventListener(nome, f);
  }
  function semAnimacao(aviso: (v: boolean) => void, limpar: boolean) {
    trocarTexto(botao, "entrar", true);
    senha.readOnly = false;
    if (limpar) {
      senha.value = "";
      senha.focus();
    }
    animarAviso(espaco, true, true, () => aviso(true));
  }
}

// ─────────────────────────────── senha certa ───────────────────────────────

/**
 * Cópia da tela de login, na frente de tudo, fora do React: o painel abre por baixo enquanto a
 * animação roda. A cópia do campo de senha vai vazia.
 */
function montarPalco(raiz: HTMLElement) {
  const palco = document.createElement("div");
  palco.className = "login-palco";
  palco.style.width = `${document.documentElement.clientWidth}px`;
  const aviso = document.createElement("p");
  aviso.className = "sr-only";
  aviso.setAttribute("role", "status");
  const frente = document.createElement("div");
  frente.className = "frente";
  frente.setAttribute("aria-hidden", "true");
  frente.inert = true;
  const copia = raiz.cloneNode(true) as HTMLElement;
  copia.removeAttribute("data-login-raiz");
  copia.querySelectorAll(".login-camada, .login-voo").forEach((el) => el.remove());
  copia.querySelectorAll("input").forEach((el) => {
    if (el.name === "email") el.value = raiz.querySelector<HTMLInputElement>('input[name="email"]')?.value ?? "";
    else el.value = "";
    el.removeAttribute("name");
    el.removeAttribute("autocomplete");
    el.removeAttribute("autofocus");
  });
  const tela = raiz.querySelector("main");
  const telaCopia = copia.querySelector("main");
  if (tela && telaCopia) {
    telaCopia.style.minHeight = `${tela.offsetHeight}px`;
    telaCopia.style.marginTop = `${tela.getBoundingClientRect().top}px`;
  }
  frente.append(copia);
  palco.append(frente, aviso);
  document.body.append(palco);
  // a tela original ficou escondida atrás: a rodinha do "Entrando" não precisa continuar girando
  raiz.getAnimations({ subtree: true }).forEach((a) => a.effect?.getTiming().iterations === Infinity && a.cancel());
  aviso.textContent = "Tudo certo. Abrindo o painel.";
  return { palco, frente, copia };
}

/** O painel já apareceu por baixo? (saiu do login e passou do "Carregando") */
function painelPronto(): boolean {
  return (
    location.pathname !== "/entrar" &&
    !document.querySelector("[data-login-raiz]") &&
    !document.querySelector('[aria-busy="true"][aria-label="Carregando"]')
  );
}
function quandoPainelPronto(palco: HTMLElement, pronto: () => void) {
  const inicio = performance.now();
  const ver = () => {
    if (painelPronto()) return pronto();
    if (performance.now() - inicio > AJUSTES.certo.desisteDeEsperar) return location.assign("/inicio");
    if (palco.isConnected) setTimeout(ver, 40);
  };
  ver();
}

/** Espera o computador terminar de montar o painel (3 quadros seguidos em dia), no máximo `calmaMax`. */
function quandoCalmo(pronto: () => void) {
  const inicio = performance.now();
  let antes = inicio;
  let emDia = 0;
  const ver = (agora: number) => {
    emDia = agora - antes < 30 ? emDia + 1 : 0;
    antes = agora;
    if (emDia >= 3 || agora - inicio > AJUSTES.certo.calmaMax) pronto();
    else requestAnimationFrame(ver);
  };
  requestAnimationFrame(ver);
}

/**
 * A janela redonda que abre para o painel, sem redesenhar nada: quatro folhas lisas em volta de um
 * quadrado com um furo. Só mudam de lugar e de tamanho (transform), trabalho da placa de vídeo.
 * Fica montada atrás da cópia do login; a função devolvida faz a abertura.
 */
function prepararAbertura(palco: HTMLElement, cx: number, cy: number, r: number) {
  const C = AJUSTES.certo;
  const L = palco.offsetWidth;
  const A = palco.offsetHeight;
  const M = 240; // meio lado do quadrado; o furo tem 2 px a menos, para a borda ficar lisa
  const meio = (raio: number) => (raio / (M - 2)) * M;
  const [m0, m1, m2] = [meio(r), meio(r * C.encolhe), meio(Math.hypot(Math.max(cx, L - cx), Math.max(cy, A - cy)) + 20)];
  const peca = (classe: string, estilo: Partial<CSSStyleDeclaration>, em: (m: number) => string) => {
    const el = criar(classe);
    Object.assign(el.style, estilo, { transform: em(m0) });
    return { el, em };
  };
  const cheia = { width: `${L}px`, height: `${A}px` };
  const quadrado = { left: `${cx - M}px`, top: `${cy - M}px`, width: `${2 * M}px`, height: `${2 * M}px` };
  // as folhas entram 1 px por baixo do quadrado, para não aparecer emenda
  const tampa = [
    peca("folha", cheia, (m) => `translate(${cx - m + 1 - L}px, 0px)`),
    peca("folha", cheia, (m) => `translate(${cx + m - 1}px, 0px)`),
    peca("folha", cheia, (m) => `translate(0px, ${cy - m + 1 - A}px)`),
    peca("folha", cheia, (m) => `translate(0px, ${cy + m - 1}px)`),
    peca("furo", quadrado, (m) => `scale(${m / M})`),
  ];
  const anel = peca("anel", quadrado, (m) => `scale(${m / M})`);
  anel.el.style.opacity = "0";
  palco.prepend(...tampa.map((p) => p.el));
  palco.append(anel.el);

  return (somem: Element[]) => {
    palco.dataset.abrindo = "";
    palco.style.pointerEvents = "none";
    const impulso = C.impulso - C.espera;
    const duration = C.abre - C.espera;
    const offset = impulso / duration;
    for (const el of somem) el.animate({ opacity: [1, 0] }, { duration: impulso, fill: "forwards", easing: "ease-out" });
    const animacoes = [...tampa, anel].map(({ el, em }) =>
      el.animate(
        [
          { transform: em(m0), easing: "ease-out" },
          { transform: em(m1), offset, easing: "cubic-bezier(0.5, 0, 0.9, 0.55)" },
          { transform: em(m2) },
        ],
        { duration, fill: "forwards" },
      ),
    );
    anel.el.animate([{ opacity: 0 }, { opacity: 1, offset }, { opacity: 0 }], { duration, fill: "forwards" });
    Promise.all(animacoes.map((a) => a.finished)).finally(() => palco.remove());
  };
}

function cenaCerta(
  raiz: HTMLElement,
  inicial: { campo: Campo; pontos: Ponto[]; afunda: number; bolas: Ponto[]; raioBola: number },
  navegar: () => void,
) {
  const C = AJUSTES.certo;
  const { campo, raioBola } = inicial;
  const { palco, frente, copia } = montarPalco(raiz);

  const cartao = copia.querySelector<HTMLElement>(".cartao")!;
  const senha = copia.querySelector<HTMLElement>("input[data-oculto], input[type=password]")!;
  const botao = copia.querySelector<HTMLElement>('button[type="submit"]')!;
  const rc = cartao.getBoundingClientRect();
  const rs = senha.getBoundingClientRect();
  const rb = botao.getBoundingClientRect();
  const cx = rc.left + rc.width / 2;
  const cy = (rc.top + rb.top) / 2;
  const r = Math.min(rc.width * C.raio, (rb.top - rc.top) * 0.3);
  const volta = 2 * Math.PI * r;
  const grossura = Math.max(3, campo.borda);

  // Tudo que se mexe é pintado num canvas só do tamanho do cartão: a página em si não muda nada a cada
  // quadro, então o navegador não recalcula estilos nem redesenha a tela (travava computador antigo)
  const cor = (nome: string) => {
    frente.style.color = `var(${nome})`;
    return getComputedStyle(frente).color;
  };
  const [verde, preto, papel] = [cor("--ok"), cor("--tinta"), cor("--superficie")];
  frente.style.color = "";
  const [x0, y0, lado, alto] = [Math.floor(rc.left) - 24, Math.floor(rc.top) - 24, Math.ceil(rc.width) + 48, Math.ceil(rc.height) + 48];
  const nitidez = Math.min(2, devicePixelRatio || 1);
  const tela = document.createElement("canvas");
  tela.width = Math.round(lado * nitidez);
  tela.height = Math.round(alto * nitidez);
  Object.assign(tela.style, { left: `${x0}px`, top: `${y0}px`, width: `${lado}px`, height: `${alto}px` });
  const c = tela.getContext("2d")!;
  c.setTransform(nitidez, 0, 0, nitidez, -x0 * nitidez, -y0 * nitidez);
  c.lineCap = c.lineJoin = "round";
  const riscar = (pts: Ponto[], cor: string, espessura: number) => {
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.strokeStyle = cor;
    c.lineWidth = espessura;
    c.stroke();
  };
  const redondo = (x: number, y: number, raio: number) => {
    c.beginPath();
    c.arc(x, y, raio, 0, 2 * Math.PI);
  };

  const n0 = inicial.bolas.length;
  const total = Math.min(AJUSTES.maxBolinhas, Math.max(C.minBolinhas, n0));
  const bolas = Array.from({ length: total }, (_, i) => ({
    q0: i < n0 ? limitar((inicial.bolas[i].x - rs.left) / campo.w, 0.03, 0.97) : 0,
    extra: i >= n0,
  }));
  // as que faltam entram logo depois da última, com o mesmo espaço
  const passo = n0 > 1 ? bolas[1].q0 - bolas[0].q0 : 0.04;
  for (let i = n0; i < total; i++) bolas[i].q0 = (i ? bolas[i - 1].q0 : 0.04) + passo;
  const sobra = bolas[total - 1].q0;
  const cabe = sobra > 0.94 ? 0.94 / sobra : 1;
  const doVisto = vertices(cx, cy, r);
  const noVisto = redistribuir(doVisto, total);
  palco.append(tela);

  trocarTexto(botao, "certo", false);
  copia.querySelectorAll<HTMLElement>("[data-some]").forEach((el) =>
    el.animate({ opacity: [1, 0] }, { duration: C.some - C.afunda, delay: C.afunda, fill: "both", easing: "ease-out" }),
  );
  // a borda original dá lugar à linha verde
  senha.style.clipPath = `inset(-8px -8px ${campo.r}px -8px)`;

  const N = 40;
  const baseY = campo.h - campo.borda / 2;
  const noArco = (q: number, comprimento: number, angulo: number, fundo: number, dentro = 0) => pontoDoArco(cx, fundo, comprimento, angulo, q, dentro);

  let t = 0;
  let antes = performance.now();

  const quadro = (agora: number) => {
    t += Math.min(PASSO_MAX, Math.max(0, agora - antes));
    antes = agora;
    c.clearRect(x0, y0, lado, alto);

    // linha → U → círculo
    const afunda = inicial.afunda + C.afundaPx * Math.sin(Math.PI * trecho(t, 0, C.some));
    const enrola = suave(trecho(t, C.some, C.circulo));
    const solta = trecho(t, C.some, C.some + 90);
    const angulo = mistura((8 * Math.max(afunda, 1)) / campo.w, 2 * Math.PI, enrola);
    const comprimento = mistura(campo.w, volta, enrola);
    const fundo = mistura(rs.top + baseY + afunda, cy + r, enrola);
    if (t < C.circulo) {
      const naLinha = solta < 1 ? redistribuir(linhaDoCampo(campo, afunda), N) : null;
      const pts = Array.from({ length: N }, (_, i) => {
        const a = noArco(i / (N - 1), comprimento, angulo, fundo);
        const p = naLinha?.[i];
        return p ? { x: mistura(p.x + rs.left, a.x, solta), y: mistura(p.y + rs.top, a.y, solta) } : a;
      });
      riscar(pts, verde, mistura(campo.borda, grossura, trecho(t, 0, C.circulo)));
    } else {
      redondo(cx, cy, r);
      c.fillStyle = papel;
      c.fill();
      c.globalAlpha = 0.18 * freia(trecho(t, C.circulo, C.check));
      c.fillStyle = verde;
      c.fill();
      c.globalAlpha = 1;
      c.strokeStyle = verde;
      c.lineWidth = grossura;
      c.stroke();
      // brilho: nasce no topo e desce pelos dois lados
      const p = trecho(t, C.circulo, C.solido);
      if (p > 0 && p < 1) {
        const fim = p * (Math.PI + 0.9);
        const [a0, a1] = [limitar(fim - 0.9, 0, Math.PI), limitar(fim, 0, Math.PI)];
        const topo = -Math.PI / 2;
        c.globalAlpha = Math.min(1, (1 - p) * 4);
        c.strokeStyle = "#fff";
        for (const [de, ate] of [[topo + a0, topo + a1], [topo - a1, topo - a0]]) {
          c.beginPath();
          c.arc(cx, cy, r, de, ate);
          c.stroke();
        }
        c.globalAlpha = 1;
      }
    }

    // bolinhas: na linha, por dentro do círculo e depois no desenho do ✓
    const apoio = trecho(t, C.afunda, C.some + 60);
    const alinhar = trecho(t, C.circulo, C.check);
    const visiveis = 1 - trecho(t, C.check, C.solido);
    c.fillStyle = preto;
    c.globalAlpha = visiveis;
    if (visiveis > 0) bolas.forEach((b, i) => {
      const cresce = b.extra ? trecho(t, C.some, C.circulo) : 1;
      if (!cresce) return;
      const q = b.q0 * mistura(1, cabe, enrola);
      const a = noArco(q, comprimento, angulo, fundo, raioBola + grossura / 2 + 2);
      let { x, y } = a;
      if (solta < 1) {
        const xCampo = q * campo.w;
        const yBola = i < n0 ? inicial.bolas[i].y - rs.top - descida(campo, xCampo, inicial.afunda) : campo.h / 2;
        const yCampo = rs.top + mistura(yBola, campo.h - campo.borda - raioBola - 1, apoio) + descida(campo, xCampo, afunda);
        x = mistura(rs.left + xCampo, a.x, solta);
        y = mistura(yCampo, a.y, solta);
      }
      const p = suave(limitar(alinhar * 1.25 - (i / total) * 0.25));
      redondo(mistura(x, noVisto[i].x, p), mistura(y, noVisto[i].y, p), raioBola * cresce * mistura(1, 1.15, p));
      c.fill();
    });

    // ✓ sólido, com um "pop"
    const surge = trecho(t, C.check, C.solido);
    if (surge > 0) {
      const pop = 1 + 0.14 * Math.sin(Math.PI * trecho(t, C.check, C.solido + 60));
      c.globalAlpha = surge;
      riscar(doVisto.map((v) => ({ x: cx + (v.x - cx) * pop, y: cy + (v.y - cy) * pop })), preto, r * 0.16 * pop);
    }
    c.globalAlpha = 1;

    // ✓ pronto: daqui até abrir, nada mais é redesenhado. Só agora o painel é montado, atrás da cópia
    if (t >= C.solido + 60) {
      const abrir = prepararAbertura(palco, cx, cy, r);
      navegar();
      return quandoPainelPronto(palco, () => quandoCalmo(() => abrir([frente, tela])));
    }
    requestAnimationFrame(seguroCena);
  };
  const seguroCena = (agora: number) => {
    try {
      quadro(agora);
    } catch (e) {
      console.warn("Animação do login desligada:", e);
      palco.remove();
      navegar(); // só abre uma vez, mesmo se já tiver sido chamado
    }
  };
  requestAnimationFrame(seguroCena);
}
