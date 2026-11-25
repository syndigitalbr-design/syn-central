import { CalendarDays, Video } from "lucide-react";
import { Formulario } from "@/components/formulario";
import { Aviso, Painel } from "@/components/ui";
import { db } from "@/db";
import { lerChave } from "@/lib/integracoes/chaves";
import { contaGoogle } from "@/lib/integracoes/google";
import { acaoDesconectarGoogle } from "./acoes";

/**
 * Cartão de conexão com o Google (etapa 9 da Operação):
 *  - para "syn": o Google da SYN, onde a AGENDA sempre cai (tarefas, reuniões, convites);
 *  - para "pessoa": o seu Google, que cria a sala do Meet no seu nome e traz a sua foto.
 */
export async function CartaoGoogle({
  para,
  adminId,
  retorno,
}: {
  para: "syn" | "pessoa";
  adminId: string;
  retorno?: { google?: string; motivo?: string; email?: string; foto?: string };
}) {
  const banco = await db();
  const dono = para === "syn" ? "syn" : adminId;
  const [conta, id, segredo] = await Promise.all([contaGoogle(banco, dono), lerChave(banco, "GOOGLE_CLIENT_ID"), lerChave(banco, "GOOGLE_CLIENT_SECRET")]);
  const prontas = !!id && !!segredo;
  const Icone = para === "syn" ? CalendarDays : Video;
  return (
    <Painel
      faixa={conta ? "verde" : "amarelo"}
      titulo={para === "syn" ? "Google da SYN (agenda)" : "Seu Google (Meet e foto)"}
      descricao={
        para === "syn"
          ? "A agenda da Operação vai SEMPRE para o Google Agenda desta conta: tarefas, reuniões e os convites para os convidados (o Google manda o convite e o lembrete por e-mail). Conecte com a conta Google da SYN."
          : "Quando você cria uma reunião, a sala do Google Meet sai no SEU nome (você é o anfitrião). A reunião vai para a agenda da SYN. Se você ainda não tem foto no perfil, a do Google entra sozinha."
      }
      acoes={<Icone aria-hidden className="size-6 text-tinta-suave" />}
    >
      {retorno?.google === "ok" && (
        <Aviso tipo="ok">
          Conectado: {retorno.email}.{retorno.foto ? " A foto do Google virou a sua foto do perfil." : ""}
        </Aviso>
      )}
      {retorno?.google === "erro" && <Aviso tipo="erro">{retorno.motivo ?? "Não deu para conectar."}</Aviso>}
      {conta ? (
        <div className="flex flex-wrap items-center gap-3">
          {conta.foto && (
            // eslint-disable-next-line @next/next/no-img-element -- foto do Google (endereço do próprio Google)
            <img src={conta.foto} alt="" referrerPolicy="no-referrer" className="size-10 rounded-full border-2 border-contorno" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-bold break-all">{conta.email}</p>
            <p className="text-xs text-tinta-suave">Conectado em {conta.conectadoEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
          </div>
          <a href={`/api/google/conectar?para=${para}`} className="botao botao-secundario px-3 py-1.5 text-sm">
            Trocar conta
          </a>
          <Formulario
            acao={acaoDesconectarGoogle.bind(null, para)}
            textoBotao="Desconectar"
            variante="discreto"
            className=""
            confirmar={para === "syn" ? "Desconectar o Google da SYN? A agenda para de ir para o Google." : "Desconectar o seu Google? As próximas reuniões não vão ter a sala no seu nome."}
          />
        </div>
      ) : prontas ? (
        <div className="space-y-2">
          <a href={`/api/google/conectar?para=${para}`} className="botao botao-primario inline-flex px-4 py-2">
            {para === "syn" ? "Conectar o Google da SYN" : "Conectar o meu Google"}
          </a>
          <p className="text-xs text-tinta-suave">
            Abre a tela do Google: escolha {para === "syn" ? "a conta da SYN" : "a sua conta"} e deixe as permissões marcadas. Se aparecer “O Google não verificou este app”, clique em Avançado → Acessar SYN Central.
          </p>
        </div>
      ) : (
        <p className="text-sm text-tinta-suave">Primeiro cole o ID e a chave secreta do Google em Configurações → APIs (grupo “Google (Agenda e Meet)”).</p>
      )}
    </Painel>
  );
}
