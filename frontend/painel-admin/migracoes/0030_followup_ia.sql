CREATE TABLE "followups_ia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversa_id" uuid NOT NULL,
	"clinica_id" uuid,
	"status" text NOT NULL,
	"motivo" text,
	"texto" text,
	"mensagem_id" uuid,
	"custo_microdolares" bigint DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "followup_ligado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "followup_horas" integer DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "followup_max" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "clinica_ia" ADD COLUMN "followup_instrucao" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "followups_ia" ADD CONSTRAINT "followups_ia_conversa_id_conversas_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "followups_ia" ADD CONSTRAINT "followups_ia_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "followups_ia" ADD CONSTRAINT "followups_ia_mensagem_id_mensagens_id_fk" FOREIGN KEY ("mensagem_id") REFERENCES "public"."mensagens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "followups_ia_conversa_idx" ON "followups_ia" USING btree ("conversa_id","criado_em");--> statement-breakpoint
CREATE UNIQUE INDEX "followups_ia_um_processando" ON "followups_ia" USING btree ("conversa_id") WHERE status = 'processando';