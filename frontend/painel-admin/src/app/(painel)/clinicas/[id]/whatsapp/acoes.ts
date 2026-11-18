"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import type { Resultado } from "@/components/formulario";
import { tentar } from "@/lib/acao";
import { exigirAdmin } from "@/lib/auth/sessao";
import { evolution } from "@/lib/integracoes/evolution";
import {
  conectarWhatsapp,
  desconectarWhatsapp,
  sincronizarWhatsapp,
  vincularInstancia,
} from "@/lib/whatsapp";

const atualizar = (id: string) => revalidatePath(`/clinicas/${id}`, "layout");

export async function acaoConectar(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  const r = await tentar("Instância criada. Escaneie o QR Code.", async () =>
    conectarWhatsapp(await db(), await evolution(), admin.id, id),
  );
  atualizar(id);
  return r;
}

export async function acaoVincular(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  const nome = String(form.get("instancia") ?? "");
  const r = await tentar("Conexão ligada a esta clínica.", async () => {
    const evo = await evolution();
    await vincularInstancia(await db(), evo, admin.id, id, nome);
    // já puxa a foto e o número, se estiver conectado
    const { atualizarPerfilWhatsapp } = await import("@/lib/whatsapp");
    await atualizarPerfilWhatsapp(await db(), evo, id).catch(() => undefined);
  });
  atualizar(id);
  return r;
}

export async function acaoDesconectar(id: string, _: Resultado, _f: FormData): Promise<Resultado> {
  const admin = await exigirAdmin();
  const r = await tentar("WhatsApp desconectado.", async () =>
    desconectarWhatsapp(await db(), await evolution(), admin.id, id),
  );
  atualizar(id);
  return r;
}

export type EstadoQr = { status: string; qr?: string; erro?: string };

/** Usado pela tela a cada 20 s enquanto espera o QR Code ser escaneado. */
export async function verWhatsapp(id: string): Promise<EstadoQr> {
  await exigirAdmin();
  const banco = await db();
  try {
    const status = await sincronizarWhatsapp(banco, await evolution(), id);
    if (status === "conectado") {
      // acabou de conectar: já puxa a foto e o número do WhatsApp
      const { atualizarPerfilWhatsapp } = await import("@/lib/whatsapp");
      await atualizarPerfilWhatsapp(banco, await evolution(), id).catch(() => undefined);
      return { status };
    }
    if (status === "sem_instancia") return { status };
    const { obterClinica } = await import("@/lib/clinicas");
    const c = await obterClinica(banco, id);
    const qr = await (await evolution()).qrCode(c!.whatsapp.instancia!);
    return { status, qr: qr?.base64 };
  } catch (e) {
    return { status: "erro", erro: e instanceof Error ? e.message : "Erro desconhecido." };
  }
}
