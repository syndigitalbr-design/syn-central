"use client";

import { useEffect, useRef } from "react";

const CORES = ["#ffcf33", "#f5b301", "#ffe9a3", "#1a5df0", "#6f9bff", "#ff5d8f", "#22c55e"];

/** Uma chuva de confete saindo do topo de `alvo` (fica numa camada por cima de tudo e some sozinha). */
function soltarConfete(alvo: HTMLElement) {
  const r = alvo.getBoundingClientRect();
  const camada = document.createElement("div");
  camada.setAttribute("aria-hidden", "true");
  Object.assign(camada.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "70", overflow: "hidden" });
  document.body.appendChild(camada);
  const origemX = r.left + r.width / 2;
  const origemY = r.top + 24;
  const n = 70;
  let maior = 0;
  for (let i = 0; i < n; i++) {
    const p = document.createElement("span");
    const larg = 6 + Math.random() * 6;
    const redondo = Math.random() < 0.3;
    Object.assign(p.style, {
      position: "absolute",
      left: `${origemX}px`,
      top: `${origemY}px`,
      width: `${larg}px`,
      height: `${redondo ? larg : larg * 1.6}px`,
      background: CORES[i % CORES.length],
      borderRadius: redondo ? "999px" : "2px",
    });
    camada.appendChild(p);
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1;
    const forca = 140 + Math.random() * 220;
    const dx = Math.cos(ang) * forca;
    const dy = Math.sin(ang) * forca;
    const queda = 260 + Math.random() * 260;
    const giro = (Math.random() - 0.5) * 1080;
    const dur = 1500 + Math.random() * 900;
    maior = Math.max(maior, dur);
    p.animate(
      [
        { transform: "translate(-50%, -50%) rotate(0deg)", opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${giro / 2}deg)`, opacity: 1, offset: 0.35 },
        { transform: `translate(calc(-50% + ${dx * 1.25}px), calc(-50% + ${dy + queda}px)) rotate(${giro}deg)`, opacity: 0 },
      ],
      { duration: dur, easing: "cubic-bezier(0.2, 0.6, 0.3, 1)", fill: "forwards" },
    );
  }
  setTimeout(() => camada.remove(), maior + 100);
}

/**
 * Confete no SYN ELITE (27/11/2026): ao passar o mouse por cima do cartão (e, no celular, quando ele
 * chega ao meio da fileira). No máximo uma chuva a cada 1,6 s.
 */
export function ConfeteElite() {
  const marca = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const cartao = marca.current?.closest("li");
    if (!cartao) return;
    let ultimo = 0;
    const festa = () => {
      const agora = Date.now();
      if (agora - ultimo < 1600) return;
      ultimo = agora;
      soltarConfete(cartao);
    };
    const entrar = (e: PointerEvent) => {
      if (e.pointerType === "mouse") festa();
    };
    cartao.addEventListener("pointerenter", entrar);
    // celular: quando o ELITE vira o cartão do meio
    const obs = new MutationObserver(() => {
      if (cartao.hasAttribute("data-centro")) festa();
    });
    obs.observe(cartao, { attributes: true, attributeFilter: ["data-centro"] });
    return () => {
      cartao.removeEventListener("pointerenter", entrar);
      obs.disconnect();
    };
  }, []);
  return <span ref={marca} hidden />;
}
