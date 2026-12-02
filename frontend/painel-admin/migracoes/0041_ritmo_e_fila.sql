CREATE TABLE "envios_ia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinica_id" uuid NOT NULL,
	"conversa_id" uuid NOT NULL,
	"mensagem_id" uuid,
	"ordem" integer NOT NULL,
	"texto" text NOT NULL,
	"iniciar_em" timestamp with time zone NOT NULL,
	"digitar_ms" integer NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"motivo" text,
	"enviada_em" timestamp with time zone,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "ritmo_modo" text DEFAULT 'padrao' NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "ritmo" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "envios_ia" ADD CONSTRAINT "envios_ia_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envios_ia" ADD CONSTRAINT "envios_ia_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "envios_ia_fila_idx" ON "envios_ia" USING btree ("status","iniciar_em");--> statement-breakpoint
CREATE INDEX "envios_ia_conversa_idx" ON "envios_ia" USING btree ("conversa_id","ordem");