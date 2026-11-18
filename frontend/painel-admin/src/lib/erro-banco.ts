/**
 * Transforma um erro do banco numa mensagem útil e SEGURA para mostrar no terminal.
 *
 * O Drizzle embrulha o erro do Postgres numa mensagem "Failed query: ... params: ..."
 * que inclui os valores enviados (resumo da senha, segredos cifrados). Aqui a gente
 * nunca usa essa mensagem: mostra só o erro real do Postgres (o `cause`), o código
 * e uma dica em português.
 */

type ErroPg = {
  message?: string;
  code?: string;
  detail?: string;
  hint?: string;
  table?: string;
  column?: string;
  constraint?: string;
  cause?: unknown;
};

const DICAS: Record<string, string> = {
  "23505": "Já existe um registro com esse valor (ex.: um acesso com esse e-mail). Para trocar a senha de quem já existe, use: node redefinir-senha.mjs email@exemplo.com",
  "23502": "Faltou preencher um campo obrigatório.",
  "42P01": "A tabela não existe: as migrations não rodaram. Rode: node conferir-banco.mjs",
  "42703": "Uma coluna não existe: o banco está numa versão antiga. Rode: node conferir-banco.mjs",
  "42501": "O usuário do banco não tem permissão para isso. Confira o usuário na DATABASE_URL.",
  "28P01": "Usuário ou senha do banco errados. Confira a DATABASE_URL no Easypanel.",
  "3D000": "O banco informado na DATABASE_URL não existe.",
  ECONNREFUSED: "Não conectou no banco. O syn-central-db está ligado? O host na DATABASE_URL está certo?",
  ENOTFOUND: "O endereço do banco na DATABASE_URL não foi encontrado (confira o host).",
};

/** Pega o erro mais "de dentro" (o do Postgres), sem passar pela mensagem com params. */
function erroReal(e: unknown): ErroPg | null {
  let atual: unknown = e;
  for (let i = 0; i < 5 && atual && typeof atual === "object"; i++) {
    const c = (atual as ErroPg).cause;
    if (!c || typeof c !== "object") break;
    atual = c;
  }
  return atual && typeof atual === "object" ? (atual as ErroPg) : null;
}

function ehErroDeConsulta(e: unknown): boolean {
  return e instanceof Error && (e.name === "DrizzleQueryError" || e.message.startsWith("Failed query:"));
}

export function explicarErroBanco(e: unknown): string {
  const real = erroReal(e);
  const deConsulta = ehErroDeConsulta(e);

  // erro nosso (ex.: "A senha precisa ter..."), sem nada de banco por dentro
  if (!deConsulta && real === e) {
    return e instanceof Error ? e.message : String(e);
  }

  const linhas: string[] = [];
  // a mensagem do Postgres nunca traz os params; a do Drizzle traz, por isso não é usada
  const msg = real && real !== e ? real.message : deConsulta ? undefined : (real?.message ?? String(e));
  linhas.push(msg ? `Banco recusou: ${msg}` : "Banco recusou a operação (sem detalhe do Postgres).");
  if (real?.code) linhas.push(`Código do Postgres: ${real.code}`);
  if (real?.detail) linhas.push(`Detalhe: ${real.detail}`);
  if (real?.constraint) linhas.push(`Regra: ${real.constraint}`);
  if (real?.table) linhas.push(`Tabela: ${real.table}`);
  if (real?.hint) linhas.push(`Dica do Postgres: ${real.hint}`);
  const dica = real?.code ? DICAS[real.code] : undefined;
  if (dica) linhas.push(`O que fazer: ${dica}`);
  return linhas.join("\n");
}
