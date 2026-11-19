CREATE TABLE "etapas_provisao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"alvo_tipo" text NOT NULL,
	"alvo_id" uuid NOT NULL,
	"operacao" text NOT NULL,
	"etapa" text NOT NULL,
	"ordem" integer NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"detalhe" text,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "etapas_provisao_unica" UNIQUE("alvo_tipo","alvo_id","operacao","etapa")
);
--> statement-breakpoint
CREATE TABLE "modelo_padrao" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"prompt" text DEFAULT '' NOT NULL,
	"modelo_ia" text DEFAULT '' NOT NULL,
	"limite_mensal_centavos" integer DEFAULT 0 NOT NULL,
	"horarios" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"pausa_humana_minutos" integer DEFAULT 120 NOT NULL,
	"mensagens" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_por" uuid
);
--> statement-breakpoint
CREATE TABLE "recursos_controle" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" text NOT NULL,
	"nome" text NOT NULL,
	"slug" text NOT NULL,
	"instancia" text,
	"instancia_chave_cifrada" text,
	"whatsapp_grupo_id" text,
	"recurso_instancia_id" uuid,
	"telegram_chat_id" text,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"n8n_pasta_id" text,
	"n8n_fluxo_id" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"excluido_em" timestamp with time zone,
	"apagar_em" timestamp with time zone,
	CONSTRAINT "recursos_controle_nome_unique" UNIQUE("nome"),
	CONSTRAINT "recursos_controle_slug_unique" UNIQUE("slug"),
	CONSTRAINT "recursos_controle_instancia_unique" UNIQUE("instancia")
);
--> statement-breakpoint
CREATE TABLE "telegram_grupos" (
	"chat_id" text PRIMARY KEY NOT NULL,
	"titulo" text DEFAULT '' NOT NULL,
	"situacao" text DEFAULT 'membro' NOT NULL,
	"vinculado_tipo" text,
	"vinculado_id" uuid,
	"visto_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clinica_regras" ADD COLUMN "mensagens" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "instancia_chave_cifrada" text;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "webhook_ok" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_whatsapp" ADD COLUMN "webhook_url" text;--> statement-breakpoint
ALTER TABLE "clinicas" ADD COLUMN "n8n_pasta_id" text;--> statement-breakpoint
ALTER TABLE "clinicas" ADD COLUMN "n8n_fluxo_id" text;--> statement-breakpoint
ALTER TABLE "clinicas" ADD COLUMN "excluida_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "clinicas" ADD COLUMN "apagar_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "modelo_padrao" ADD CONSTRAINT "modelo_padrao_atualizado_por_admins_id_fk" FOREIGN KEY ("atualizado_por") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "etapas_provisao_alvo_idx" ON "etapas_provisao" USING btree ("alvo_tipo","alvo_id");--> statement-breakpoint
ALTER TABLE "modelo_padrao" ADD CONSTRAINT "modelo_padrao_uma_linha" CHECK ("id" = 1);