"use client";

import { useEffect } from "react";

/** Liga o aparecer suave das seções (.revelar): marca `data-visivel` quando entram na tela. */
export function AtivarRevelar() {
  useEffect(() => {
    const itens = document.querySelectorAll<HTMLElement>(".revelar");
    if (!("IntersectionObserver" in window)) {
      itens.forEach((el) => el.setAttribute("data-visivel", ""));
      return;
    }
    const obs = new IntersectionObserver(
      (entradas) =>
        entradas.forEach((e) => {
          if (e.isIntersecting) {
            e.target.setAttribute("data-visivel", "");
            obs.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    itens.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, []);
  return null;
}
