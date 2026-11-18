"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Aviso } from "@/components/ui";
import { verWhatsapp, type EstadoQr } from "./acoes";

const INTERVALO_MS = 20_000;

/** Mostra o QR Code e pergunta à Evolution a cada 20 s até o celular conectar. */
export function QrWhatsapp({ id }: { id: string }) {
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoQr | null>(null);

  useEffect(() => {
    let ativo = true;
    let timer: ReturnType<typeof setTimeout>;
    const ciclo = async () => {
      const r = await verWhatsapp(id);
      if (!ativo) return;
      setEstado(r);
      if (r.status === "conectado" || r.status === "sem_instancia") {
        router.refresh();
        return;
      }
      timer = setTimeout(ciclo, INTERVALO_MS);
    };
    ciclo();
    return () => {
      ativo = false;
      clearTimeout(timer);
    };
  }, [id, router]);

  if (!estado) return <p className="text-tinta-suave">Buscando o QR Code…</p>;
  if (estado.erro) return <Aviso tipo="erro">{estado.erro}</Aviso>;
  if (!estado.qr) return <p className="text-tinta-suave">Aguardando a Evolution gerar o QR Code…</p>;

  return (
    <div className="flex flex-wrap items-start gap-6">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada pela Evolution */}
      <img
        src={estado.qr}
        alt="QR Code para conectar o WhatsApp da clínica"
        className="size-64 rounded-2xl border-2 border-contorno bg-white p-2 shadow-[4px_4px_0_var(--sombra)]"
      />
      <ol className="max-w-xs list-decimal space-y-2 pl-5 text-[15px]">
        <li>No celular da clínica, abra o WhatsApp.</li>
        <li>Toque em <strong>Dispositivos conectados</strong> e depois em <strong>Conectar dispositivo</strong>.</li>
        <li>Aponte a câmera para o código ao lado.</li>
        <li className="text-tinta-suave">O código se renova sozinho. Quando conectar, esta tela atualiza.</li>
      </ol>
    </div>
  );
}
