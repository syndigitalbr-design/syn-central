"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * RASCUNHO AUTOMÁTICO (09/12/2026, pedido do Matheus: "configurando um cliente novo, se eu saio da
 * tela e volto, tenho que configurar tudo de novo"). Tudo o que se digita num formulário fica
 * guardado neste navegador até ser salvo; ao voltar para a tela, os campos voltam preenchidos.
 * - Guarda por tela (endereço) + formulário (os nomes dos campos e a posição na tela).
 * - Nunca guarda senha, arquivo nem campo escondido.
 * - Some quando o formulário é salvo com sucesso, ao clicar em "descartar" ou depois de 7 dias.
 */
const PREFIXO = "syn-rascunho:";
const VALIDADE = 7 * 86_400_000;

type Campo = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
export type Valores = [string, number, string | boolean][];
/**
 * `base` (18/12/2026): como o formulário veio do servidor quando o rascunho começou. Se o que está
 * salvo mudou depois disso (outra pessoa salvou, ou a própria pessoa salvou e a tela se refez), o
 * rascunho é velho e NÃO pode passar por cima. Antes passava: a IA marcava o Comportamento, o Breno
 * salvava, e o navegador do Matheus punha de volta o rascunho antigo dele (cada um via uma coisa).
 */
export type Guardado = { em: number; campos: Valores; base?: string };

/** O rascunho guardado ainda deve voltar para os campos? (função pura, testada em rascunho.test.ts) */
export function rascunhoVale(g: Guardado | null, agora: number, servidorAgora: Valores): "usar" | "vencido" | "velho" | "igual" {
  if (!g) return "vencido";
  if (agora - g.em > VALIDADE) return "vencido";
  // sem base = rascunho do jeito antigo, que podia passar por cima do que outra pessoa salvou
  if (g.base === undefined || g.base !== JSON.stringify(servidorAgora)) return "velho";
  if (JSON.stringify(g.campos) === g.base) return "igual";
  return "usar";
}

const ignorar = (el: Element): boolean => {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return true;
  if (!el.name || el.name.startsWith("_") || el.disabled || el.dataset.semRascunho !== undefined) return true;
  if (el instanceof HTMLInputElement && ["password", "file", "hidden", "submit", "button", "reset", "image"].includes(el.type)) return true;
  return false;
};

function camposDo(form: HTMLFormElement): Campo[] {
  return Array.from(form.elements).filter((el): el is Campo => !ignorar(el));
}

/** Chave do formulário: a tela + os nomes dos campos + quantos formulários iguais vêm antes dele. */
function chaveDo(form: HTMLFormElement) {
  // identidade fixa (10/12/2026): não depende da posição na tela
  if (form.dataset.rascunho) return `${PREFIXO}${location.pathname}${location.search}|id:${form.dataset.rascunho}`;
  const assinatura = camposDo(form)
    .map((c) => c.name)
    .join(",");
  if (!assinatura) return null;
  const iguais = Array.from(document.querySelectorAll("form")).filter(
    (f) =>
      camposDo(f)
        .map((c) => c.name)
        .join(",") === assinatura,
  );
  return `${PREFIXO}${location.pathname}${location.search}|${assinatura}|${iguais.indexOf(form)}`;
}

function ler(form: HTMLFormElement): Valores {
  const vistos = new Map<string, number>();
  return camposDo(form).map((c) => {
    const i = vistos.get(c.name) ?? 0;
    vistos.set(c.name, i + 1);
    const valor = c instanceof HTMLInputElement && (c.type === "checkbox" || c.type === "radio") ? c.checked : c.value;
    return [c.name, i, valor];
  });
}

/** Põe o valor no campo do jeito que o React também percebe (vale para campos controlados). */
function preencher(c: Campo, valor: string | boolean) {
  if (c instanceof HTMLInputElement && (c.type === "checkbox" || c.type === "radio")) {
    if (c.checked !== valor) c.click();
    return;
  }
  if (typeof valor !== "string" || c.value === valor) return;
  const proto = c instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : c instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(c, valor);
  c.dispatchEvent(new Event(c instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

/** Existe algum rascunho guardado nesta tela? (barato: só olha os nomes guardados no navegador) */
function temRascunhoNaTela() {
  const inicio = `${PREFIXO}${location.pathname}${location.search}|`;
  try {
    for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith(inicio)) return true;
  } catch {
    /* sem acesso ao navegador */
  }
  return false;
}

export function useRascunho(ref: RefObject<HTMLFormElement | null>, salvoComSucesso: unknown, desligado = false) {
  const [recuperado, setRecuperado] = useState(false);
  const chave = useRef<string | null>(null);
  const original = useRef<Valores | null>(null);
  const [substituido, setSubstituido] = useState(false);

  // ao abrir: lembra como o formulário veio e devolve o rascunho, se houver
  useEffect(() => {
    const form = ref.current;
    if (!form || desligado) return;
    // só na 1ª vez: se o efeito roda de novo (modo de desenvolvimento), o formulário já está com o
    // rascunho, e "como veio do servidor" virava o rascunho (o Descartar não voltava nada)
    original.current ??= ler(form);
    // 09/12/2026: a chave compara com todos os formulários da tela (caro com centenas, como no
    // Comportamento da IA). Só calcula agora se há rascunho guardado aqui; senão, na 1ª tecla.
    if (!temRascunhoNaTela()) return;
    const k = chaveDo(form);
    chave.current = k;
    if (!k) return;
    try {
      const g = JSON.parse(localStorage.getItem(k) ?? "null") as Guardado | null;
      if (!g) return;
      const vale = rascunhoVale(g, Date.now(), original.current);
      if (vale !== "usar") {
        localStorage.removeItem(k);
        // alguém salvou depois do rascunho: avisa que a tela mostra o que está salvo agora
        // eslint-disable-next-line react-hooks/set-state-in-effect -- o rascunho fica no navegador; só dá para ler depois de montar
        if (vale === "velho" && JSON.stringify(g.campos) !== JSON.stringify(original.current)) setSubstituido(true);
        return;
      }
      const vistos = new Map<string, number>();
      for (const c of camposDo(form)) {
        const i = vistos.get(c.name) ?? 0;
        vistos.set(c.name, i + 1);
        const achado = g.campos.find(([n, j]) => n === c.name && j === i);
        if (!achado) continue;
        const antes = c instanceof HTMLInputElement && (c.type === "checkbox" || c.type === "radio") ? c.checked : c.value;
        if (antes !== achado[2]) {
          preencher(c, achado[2]);
        }
      }
      // "usar" já garante que o rascunho é diferente do salvo (o "igual" sai antes)
      setRecuperado(true);
    } catch {
      /* rascunho estragado: ignora */
    }
  }, [ref, desligado]);

  // salvou com sucesso: o rascunho some
  useEffect(() => {
    if (salvoComSucesso && chave.current) {
      localStorage.removeItem(chave.current);
      setRecuperado(false);
      if (ref.current) original.current = ler(ref.current);
    }
  }, [salvoComSucesso, ref]);

  /** Chamado a cada tecla/mudança no formulário. */
  function guardar() {
    const form = ref.current;
    if (!form || desligado) return;
    if (!chave.current) chave.current = chaveDo(form);
    const k = chave.current;
    if (!k) return;
    const campos = ler(form);
    // igual ao que veio do servidor: nada a guardar
    if (JSON.stringify(campos) === JSON.stringify(original.current)) return localStorage.removeItem(k);
    try {
      localStorage.setItem(k, JSON.stringify({ em: Date.now(), campos, base: JSON.stringify(original.current) } satisfies Guardado));
    } catch {
      /* navegador cheio: segue sem rascunho */
    }
  }

  /** "Descartar": volta ao que estava salvo. */
  function descartar() {
    const form = ref.current;
    if (chave.current) localStorage.removeItem(chave.current);
    setRecuperado(false);
    if (!form || !original.current) return;
    const vistos = new Map<string, number>();
    for (const c of camposDo(form)) {
      const i = vistos.get(c.name) ?? 0;
      vistos.set(c.name, i + 1);
      const o = original.current.find(([n, j]) => n === c.name && j === i);
      if (o) preencher(c, o[2]);
    }
  }

  return { recuperado, substituido, guardar, descartar };
}
