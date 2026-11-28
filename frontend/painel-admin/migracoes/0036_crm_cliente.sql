CREATE TABLE "crm_cliente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinica_id" uuid NOT NULL,
	"contato_id" uuid NOT NULL,
	"etapa" text DEFAULT 'novo' NOT NULL,
	"valor_centavos" integer DEFAULT 0 NOT NULL,
	"notas" text DEFAULT '' NOT NULL,
	"proximo_contato" date,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_cliente_contato_id_unique" UNIQUE("contato_id")
);
--> statement-breakpoint
ALTER TABLE "crm_cliente" ADD CONSTRAINT "crm_cliente_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_cliente" ADD CONSTRAINT "crm_cliente_contato_id_contatos_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_cliente_clinica_idx" ON "crm_cliente" USING btree ("clinica_id","etapa");