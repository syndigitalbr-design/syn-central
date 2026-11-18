import { z } from "zod";

const esquema = z.object({
  DATABASE_URL: z.string().min(1),
  APP_SECRET_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, {
      message: "precisa ser 32 bytes em base64",
    }),
  /** Opcionais: também dá para cadastrar em Configurações → APIs (vale mais que aqui). */
  EVOLUTION_URL: z.union([z.url(), z.literal("")]).optional(),
  EVOLUTION_API_KEY: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  /** Endereço do n8n que recebe as mensagens do WhatsApp (opcional). */
  N8N_WEBHOOK_WHATSAPP: z.union([z.url(), z.literal("")]).optional(),
  SESSION_IDLE_MINUTES: z.coerce.number().int().positive().default(30),
});

export type Env = z.infer<typeof esquema>;

/** Valida as variáveis de ambiente. Lança erro citando cada variável inválida. */
export function lerEnv(fonte: Record<string, string | undefined>): Env {
  const r = esquema.safeParse(fonte);
  if (!r.success) {
    const problemas = r.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Configuração inválida — ${problemas}`);
  }
  return r.data;
}

let cache: Env | undefined;

/** Lê process.env uma vez (só no servidor). */
export function env(): Env {
  cache ??= lerEnv(process.env);
  return cache;
}
