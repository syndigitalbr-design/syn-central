CREATE TABLE "crm_contatos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa" text NOT NULL,
	"responsavel" text,
	"telefone" text,
	"email" text,
	"nicho" text,
	"cidade" text,
	"etapa" text DEFAULT 'novo' NOT NULL,
	"valor_mensal_centavos" integer DEFAULT 0 NOT NULL,
	"origem" text,
	"proximo_contato" date,
	"observacoes" text,
	"clinica_id" uuid,
	"criado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crm_notas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contato_id" uuid NOT NULL,
	"admin_id" uuid,
	"texto" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integracoes" (
	"nome" text PRIMARY KEY NOT NULL,
	"valor_cifrado" text NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_por" uuid
);
--> statement-breakpoint
ALTER TABLE "sessoes" ADD COLUMN "visto_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD CONSTRAINT "crm_contatos_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD CONSTRAINT "crm_contatos_criado_por_admins_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_notas" ADD CONSTRAINT "crm_notas_contato_id_crm_contatos_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."crm_contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_notas" ADD CONSTRAINT "crm_notas_admin_id_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integracoes" ADD CONSTRAINT "integracoes_atualizado_por_admins_id_fk" FOREIGN KEY ("atualizado_por") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_etapa_idx" ON "crm_contatos" USING btree ("etapa");--> statement-breakpoint
CREATE INDEX "crm_notas_contato_idx" ON "crm_notas" USING btree ("contato_id","criado_em");