CREATE TABLE "avisos_grupo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recurso_id" uuid NOT NULL,
	"clinica_id" uuid,
	"tipo" text NOT NULL,
	"chave" text NOT NULL,
	"texto" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'enviando' NOT NULL,
	"via" text,
	"detalhe" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "avisos_grupo_unico" UNIQUE("recurso_id","chave")
);
--> statement-breakpoint
CREATE TABLE "crm_cliente_atividades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinica_id" uuid NOT NULL,
	"contato_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"texto" text NOT NULL,
	"vence_em" date,
	"feita_em" timestamp with time zone,
	"autor" text DEFAULT '' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crm_cliente_etapas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinica_id" uuid NOT NULL,
	"chave" text NOT NULL,
	"nome" text NOT NULL,
	"tipo" text DEFAULT 'aberta' NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "crm_cliente_etapas_unica" UNIQUE("clinica_id","chave")
);
--> statement-breakpoint
ALTER TABLE "crm_cliente" ADD COLUMN "interesse" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_cliente" ADD COLUMN "origem" text DEFAULT 'WhatsApp' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_cliente" ADD COLUMN "responsavel" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_cliente" ADD COLUMN "email" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_cliente" ADD COLUMN "etiquetas" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_cliente" ADD COLUMN "motivo_perda" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_cliente" ADD COLUMN "etapa_desde" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "avisos_grupo" ADD CONSTRAINT "avisos_grupo_recurso_id_recursos_controle_id_fk" FOREIGN KEY ("recurso_id") REFERENCES "public"."recursos_controle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avisos_grupo" ADD CONSTRAINT "avisos_grupo_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_cliente_atividades" ADD CONSTRAINT "crm_cliente_atividades_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_cliente_atividades" ADD CONSTRAINT "crm_cliente_atividades_contato_id_contatos_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_cliente_etapas" ADD CONSTRAINT "crm_cliente_etapas_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "avisos_grupo_recurso_idx" ON "avisos_grupo" USING btree ("recurso_id","criado_em");--> statement-breakpoint
CREATE INDEX "crm_cliente_atividades_idx" ON "crm_cliente_atividades" USING btree ("clinica_id","contato_id","criado_em");