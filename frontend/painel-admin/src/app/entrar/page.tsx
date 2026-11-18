import { MarcaSyn } from "@/components/marca";
import { BotaoTema } from "@/components/tema";
import { Aviso } from "@/components/ui";
import { env, googleLigado } from "@/lib/env";
import { FormularioEntrar } from "./formulario";

const ERROS: Record<string, string> = {
  google_nao_autorizado: "Essa conta Google não tem acesso à SYN Central. Use o e-mail cadastrado como sócio.",
  google_cancelado: "O login com Google foi cancelado.",
  google_expirou: "O login demorou demais ou foi aberto em outra aba. Tente de novo.",
  google_falhou: "Não deu para falar com o Google agora. Tente de novo em instantes.",
  google_desligado: "O login com Google ainda não foi configurado. Use e-mail e senha.",
  bloqueado: "Acesso bloqueado por 15 minutos depois de várias tentativas erradas.",
};

export default async function Entrar({ searchParams }: PageProps<"/entrar">) {
  const { erro } = await searchParams;
  const mensagem = typeof erro === "string" ? ERROS[erro] : undefined;
  const comGoogle = googleLigado(env());

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      {/* formas de fundo, só decoração */}
      <span aria-hidden className="absolute -top-16 -left-16 size-64 rounded-full border-2 border-contorno bg-[#211d3a]/40" />
      <span aria-hidden className="absolute -right-10 bottom-10 size-40 rotate-12 rounded-[40px] border-2 border-contorno bg-acao/60" />
      <span aria-hidden className="absolute right-[18%] top-[12%] size-10 rounded-full border-2 border-contorno bg-secundaria" />

      <div className="absolute top-4 right-4">
        <BotaoTema />
      </div>

      <div className="relative w-full max-w-sm">
        <div className="mb-7 flex justify-center">
          <MarcaSyn />
        </div>
        <div className="cartao space-y-5 p-7">
          <div>
            <h1 className="text-3xl font-extrabold">Entrar</h1>
            <p className="text-tinta-suave">Clínicas, dinheiro, WhatsApp e IA num lugar só.</p>
          </div>

          {mensagem && <Aviso tipo="erro">{mensagem}</Aviso>}

          {comGoogle && (
            <a href="/api/auth/google" className="botao botao-primario w-full">
              <LogoGoogle /> Entrar com Google
            </a>
          )}

          {comGoogle ? (
            <details className="group">
              <summary className="cursor-pointer text-center text-sm font-bold text-tinta-suave hover:text-tinta">
                Entrar com e-mail e senha
              </summary>
              <div className="pt-4">
                <FormularioEntrar />
              </div>
            </details>
          ) : (
            <FormularioEntrar />
          )}
        </div>
        <p className="mt-6 text-center text-sm text-tinta-suave">Acesso restrito aos sócios da Syngroup.</p>
      </div>
    </main>
  );
}

function LogoGoogle() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-5 rounded-full bg-white p-0.5">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-10l-7.8 6C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}
