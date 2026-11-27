import type { ReactNode } from "react";
import { BellRing, CalendarCheck2, CheckCheck, Cpu } from "lucide-react";
import { IconeWhats } from "./comum";

/**
 * Exemplos do "Como funciona" (27/11/2026): no visual do WhatsApp escuro (o mesmo da simulação),
 * com a etiqueta "Exemplo" para ninguém confundir com o texto do site. Só ilustração.
 */

function Moldura({ rotulo, empresa = "Sua empresa", children }: { rotulo: string; empresa?: string; children: ReactNode }) {
  return (
    <div aria-hidden className="passo-cena w-full max-w-md overflow-hidden rounded-[20px] border border-[#1f2c33] bg-[#0b141a]">
      <div className="flex items-center justify-between gap-3 bg-[#202c33] px-4 py-2.5">
        <span className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-full bg-[#00a884] text-white">
            <IconeWhats className="size-4" />
          </span>
          <span className="text-[14px] font-medium text-[#e9edef]">{empresa}</span>
        </span>
        <span className="rounded-full bg-[#ffd279]/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#ffd279] uppercase">{rotulo}</span>
      </div>
      <div className="wa-fundo flex h-[300px] flex-col justify-center gap-2 overflow-hidden px-4 py-4">{children}</div>
    </div>
  );
}

function Hora({ h, lida = false }: { h: string; lida?: boolean }) {
  return (
    <span className="mt-0.5 flex items-center justify-end gap-1 text-[10.5px] text-[#ffffff99]">
      {h}
      {lida && <CheckCheck className="size-3.5 text-[#53bdeb]" />}
    </span>
  );
}

const Eu = ({ texto, h }: { texto: string; h: string }) => (
  <div className="flex justify-end">
    <div data-lado="eu" className="wa-bolha relative max-w-[85%] rounded-lg rounded-tr-none bg-[#005c4b] px-3 py-1.5 text-[14px] text-[#e9edef] shadow-sm">
      {texto}
      <Hora h={h} lida />
    </div>
  </div>
);

const Ela = ({ texto, h, etiqueta }: { texto: string; h: string; etiqueta?: string }) => (
  <div className="flex justify-start">
    <div data-lado="ela" className="wa-bolha relative max-w-[88%] rounded-lg rounded-tl-none bg-[#202c33] px-3 py-1.5 text-[14px] text-[#e9edef] shadow-sm">
      {etiqueta && <span className="mb-0.5 block text-[11.5px] font-semibold text-[#53bdeb]">{etiqueta}</span>}
      {texto}
      <span className="mt-0.5 block text-right text-[10.5px] text-[#8696a0]">{h}</span>
    </div>
  </div>
);

const Aviso = ({ children }: { children: ReactNode }) => (
  <p className="mx-auto w-fit rounded-lg bg-[#182229] px-3 py-1 text-center text-[11.5px] font-medium text-[#8696a0]">{children}</p>
);

export function CenaMensagem() {
  return (
    <Moldura rotulo="Exemplo">
      <Aviso>HOJE</Aviso>
      <Eu texto="Oi, boa noite! 😊" h="21:47" />
      <Eu texto="Vocês abrem amanhã de manhã? Queria marcar um horário" h="21:48" />
      <p className="mx-auto mt-1 w-fit rounded-lg bg-[#182229] px-3 py-1 text-[11px] text-[#8696a0]">Mensagem recebida às 21:48, fora do horário</p>
    </Moldura>
  );
}

export function CenaIa() {
  return (
    <Moldura rotulo="Por dentro da IA">
      <Eu texto="Vocês abrem amanhã de manhã? Queria marcar um horário" h="21:48" />
      <div className="mt-3 rounded-xl border border-[#2a3942] bg-[#111b21]/95 p-3.5">
        <p className="flex items-center gap-2 text-[12.5px] font-semibold text-[#e9edef]">
          <span className="grid size-6 place-items-center rounded-md bg-site-azul text-white">
            <Cpu className="size-3.5" strokeWidth={2.2} />
          </span>
          A IA entendeu:
        </p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[12.5px]">
          {[
            ["Pedido", "Horário de funcionamento"],
            ["Quer", "Marcar um horário"],
            ["Quando", "Amanhã"],
            ["Período", "Manhã"],
          ].map(([a, b]) => (
            <div key={a} className="contents">
              <dt className="text-[#8696a0]">{a}</dt>
              <dd>
                <span className="rounded-full bg-site-azul/20 px-2.5 py-0.5 font-medium text-[#8fb2ff]">{b}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Moldura>
  );
}

export function CenaResposta() {
  return (
    <Moldura rotulo="Exemplo">
      <Eu texto="Vocês abrem amanhã de manhã? Queria marcar um horário" h="21:48" />
      <Ela texto="Boa noite! Abrimos amanhã às 8h ☀️ Tenho horário às 8h30, 9h e 10h. Qual fica melhor para você?" h="21:48" />
      <Eu texto="Às 9h, por favor!" h="21:49" />
    </Moldura>
  );
}

export function CenaAgenda() {
  return (
    <Moldura rotulo="Exemplo">
      <Ela texto="Prontinho! Reservei amanhã às 9h para você ✅ Te mando um lembrete uma hora antes." h="21:49" />
      <div className="mt-3 rounded-xl bg-white p-3.5 shadow-[0_12px_30px_-14px_rgb(0_0_0/0.7)]">
        <p className="flex items-center gap-2 text-[12.5px] font-semibold text-[#1e8e3e]">
          <CalendarCheck2 className="size-4" /> Marcado na agenda
        </p>
        <p className="mt-1.5 text-[15px] font-semibold text-site-marinho">Amanhã · 09:00</p>
        <p className="text-[13px] text-site-texto">Maria · pelo WhatsApp</p>
        <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11.5px] font-medium">
          <span className="rounded-full bg-site-azul-claro px-2.5 py-0.5 text-site-azul">Google Agenda</span>
          <span className="text-site-texto">ou</span>
          <span className="rounded-full bg-site-azul-claro px-2.5 py-0.5 text-site-azul">Agenda do painel SYN</span>
        </div>
      </div>
    </Moldura>
  );
}

export function CenaFollowup() {
  return (
    <Moldura rotulo="Exemplo">
      <Aviso>ONTEM</Aviso>
      <Ela texto="Temos horário amanhã às 9h ou às 14h. Quer que eu reserve?" h="18:09" />
      <Eu texto="Vou pensar e te aviso" h="18:10" />
      <p className="mx-auto flex w-fit items-center gap-1.5 rounded-lg bg-[#182229] px-3 py-1 text-[11.5px] font-medium text-[#53bdeb]">
        <BellRing className="size-3.5" /> HOJE, 10:00 · follow-up automático
      </p>
      <Ela etiqueta="IA da SYN" texto="Oi, Maria! Conseguiu pensar? Ainda tenho horário amanhã às 9h. Quer que eu reserve para você? 😊" h="10:00" />
    </Moldura>
  );
}
