CREATE TABLE "contrato_arquivos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contrato_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"tipo" text NOT NULL,
	"bytes" integer NOT NULL,
	"papel" text NOT NULL,
	"enviado_por" text NOT NULL,
	"dados_cifrados" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contrato_modelos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"plano" text,
	"conteudo_cifrado" text NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contratos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinica_id" uuid,
	"cliente_nome" text NOT NULL,
	"numero" text NOT NULL,
	"modelo_id" uuid,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"modelo_cifrado" text NOT NULL,
	"campos_syn_cifrado" text NOT NULL,
	"campos_cliente_cifrado" text,
	"texto_final_cifrado" text,
	"criado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"liberado_em" timestamp with time zone,
	"preenchido_em" timestamp with time zone,
	"assinado_em" timestamp with time zone,
	"cancelado_em" timestamp with time zone,
	CONSTRAINT "contratos_numero_unique" UNIQUE("numero")
);
--> statement-breakpoint
ALTER TABLE "admins" ADD COLUMN "contratos_liberado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contrato_arquivos" ADD CONSTRAINT "contrato_arquivos_contrato_id_contratos_id_fk" FOREIGN KEY ("contrato_id") REFERENCES "public"."contratos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_modelos" ADD CONSTRAINT "contrato_modelos_criado_por_admins_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratos" ADD CONSTRAINT "contratos_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratos" ADD CONSTRAINT "contratos_modelo_id_contrato_modelos_id_fk" FOREIGN KEY ("modelo_id") REFERENCES "public"."contrato_modelos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratos" ADD CONSTRAINT "contratos_criado_por_admins_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contratos_clinica_idx" ON "contratos" USING btree ("clinica_id");