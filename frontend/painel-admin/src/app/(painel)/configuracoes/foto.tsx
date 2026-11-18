"use client";

import { useRef, useState } from "react";
import { Avatar } from "@/components/avatar";

const LADO = 160;

/** Escolhe uma imagem, recorta no centro e reduz para 160×160 antes de enviar. */
export function CampoFoto({ nome, fotoAtual }: { nome: string; fotoAtual: string | null }) {
  const [previa, setPrevia] = useState<string | null>(fotoAtual);
  const [valor, setValor] = useState("manter");
  const [erro, setErro] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  function escolher(arquivo: File | undefined) {
    setErro(null);
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) {
      setErro("Escolha um arquivo de imagem (JPG ou PNG).");
      return;
    }
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const lado = Math.min(img.width, img.height);
      const tela = document.createElement("canvas");
      tela.width = LADO;
      tela.height = LADO;
      tela
        .getContext("2d")!
        .drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, LADO, LADO);
      const dados = tela.toDataURL("image/jpeg", 0.85);
      URL.revokeObjectURL(url);
      setPrevia(dados);
      setValor(dados);
    };
    img.onerror = () => setErro("Não deu para abrir essa imagem.");
    img.src = url;
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar nome={nome} foto={previa} tamanho="size-20" />
      <input type="hidden" name="foto" value={valor} />
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => escolher(e.target.files?.[0])}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="botao botao-secundario" onClick={() => entrada.current?.click()}>
          Escolher foto
        </button>
        {previa && (
          <button
            type="button"
            className="rounded-full px-3 py-1.5 text-sm font-bold text-tinta-suave transition-colors hover:bg-superficie-2 hover:text-tinta"
            onClick={() => {
              setPrevia(null);
              setValor("");
            }}
          >
            Tirar foto
          </button>
        )}
      </div>
      {erro && <p className="w-full text-sm font-semibold text-falha">{erro}</p>}
    </div>
  );
}
