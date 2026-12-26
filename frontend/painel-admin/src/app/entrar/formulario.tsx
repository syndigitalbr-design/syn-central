"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { Aviso, Botao, estiloCampo } from "@/components/ui";
import { entrar, type EstadoEntrar } from "./acoes";
import { criarMotor, type Motor } from "./animacao/motor";
import "./animacao/login.css";

/**
 * Login do admin com a animação da linha elástica (26/12/2026). Os campos são os de verdade; o motor
 * (animacao/motor.ts) só desenha por cima. Sem JavaScript, ou se a animação falhar, o login funciona igual.
 */
export function FormularioEntrar() {
  const [estado, acao] = useActionState<EstadoEntrar, FormData>(entrar, {});
  const [aviso, setAviso] = useState({ texto: estado.erro ?? "", visivel: Boolean(estado.erro) });
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const motor = useRef<Motor | null>(null);
  const ocupado = useRef(false);

  useEffect(() => {
    try {
      motor.current = criarMotor(form.current!.closest<HTMLElement>("[data-login-raiz]")!);
    } catch (e) {
      console.warn("Login sem animação:", e);
    }
    return () => {
      motor.current?.desligar();
      motor.current = null;
    };
  }, []);

  async function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado.current) return; // clique duplo
    ocupado.current = true;
    const dados = new FormData(e.currentTarget);
    dados.set("animado", "1");
    motor.current?.enviando();

    let r: EstadoEntrar;
    try {
      r = await entrar({}, dados);
    } catch {
      r = {
        erro: navigator.onLine
          ? "Não deu para falar com o servidor agora. Espere um pouco e tente de novo."
          : "Você está sem internet. Confira a conexão e tente de novo.",
      };
    }
    const abrir = () => router.push("/inicio");
    if (r.ok) {
      // busca o painel já; a animação só manda montar quando o ✓ está parado (leve em computador antigo)
      router.prefetch("/inicio", { kind: "full" as NonNullable<Parameters<typeof router.prefetch>[1]>["kind"] });
      if (motor.current) motor.current.acertou(abrir);
      else abrir();
      return;
    }
    ocupado.current = false;
    const texto = r.erro ?? "Não deu para entrar. Tente de novo.";
    const mostrar = (visivel: boolean) => flushSync(() => setAviso({ texto, visivel }));
    if (!motor.current) mostrar(true);
    else if (r.senhaErrada) motor.current.errou(mostrar);
    else motor.current.outroErro(mostrar);
  }

  return (
    <form ref={form} action={acao} onSubmit={aoEnviar} className="space-y-4">
      <label className="block" data-some>
        <span className="mb-1.5 block text-sm font-bold">E-mail</span>
        <span className="login-caixa">
          <input name="email" type="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" required autoFocus className={`campo-vivo ${estiloCampo}`} />
        </span>
      </label>
      <div data-some>
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">Senha</span>
          <span className="login-caixa">
            <input name="senha" type="password" autoComplete="current-password" enterKeyHint="go" required className={`campo-vivo ${estiloCampo}`} />
          </span>
        </label>
        {/* o espaço da mensagem abre enquanto a linha afunda; o texto entra depois */}
        <div data-aviso className="overflow-hidden">
          <div>
            {aviso.texto && (
              <div key={String(aviso.visivel)} aria-hidden={!aviso.visivel} className="pt-4">
                <div data-aviso-texto>
                  <Aviso tipo="erro">{aviso.texto}</Aviso>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <Botao type="submit" className="w-full" aria-label="Entrar">
        <span className="login-textos">
          <span data-rotulo="entrar">Entrar</span>
          <span data-rotulo="entrando" aria-hidden>
            <span className="login-giro" />
            Entrando
          </span>
          <span data-rotulo="certo" aria-hidden>
            Tudo certo
          </span>
        </span>
      </Botao>
    </form>
  );
}
