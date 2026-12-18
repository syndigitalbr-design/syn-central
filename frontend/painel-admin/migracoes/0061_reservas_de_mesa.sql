CREATE TABLE "reservas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinica_id" uuid NOT NULL,
	"contato_id" uuid,
	"conversa_id" uuid,
	"inicio" timestamp with time zone NOT NULL,
	"pessoas" integer NOT NULL,
	"nome" text NOT NULL,
	"telefone" text DEFAULT '' NOT NULL,
	"obs" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'confirmada' NOT NULL,
	"origem" text NOT NULL,
	"codigo" text NOT NULL,
	"teste" boolean DEFAULT false NOT NULL,
	"lembrete_id" uuid,
	"motivo" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_contato_id_contatos_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contatos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reservas_clinica_inicio_idx" ON "reservas" USING btree ("clinica_id","inicio");--> statement-breakpoint
CREATE INDEX "reservas_contato_idx" ON "reservas" USING btree ("contato_id");