CREATE TABLE "testes_ia_itens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rodada_id" uuid NOT NULL,
	"ordem" integer NOT NULL,
	"categoria" text DEFAULT '' NOT NULL,
	"mensagem" text NOT NULL,
	"resposta" text,
	"sinais" text[] DEFAULT '{}' NOT NULL,
	"erro" text,
	"avaliacao" text,
	"nota" text DEFAULT '' NOT NULL,
	"avaliado_por" uuid,
	"avaliado_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "testes_ia_rodadas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinica_id" uuid NOT NULL,
	"admin_id" uuid,
	"modelo" text DEFAULT '' NOT NULL,
	"custo_microdolares" bigint DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "testes_ia_itens" ADD CONSTRAINT "testes_ia_itens_rodada_id_testes_ia_rodadas_id_fk" FOREIGN KEY ("rodada_id") REFERENCES "public"."testes_ia_rodadas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "testes_ia_itens" ADD CONSTRAINT "testes_ia_itens_avaliado_por_admins_id_fk" FOREIGN KEY ("avaliado_por") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "testes_ia_rodadas" ADD CONSTRAINT "testes_ia_rodadas_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "testes_ia_rodadas" ADD CONSTRAINT "testes_ia_rodadas_admin_id_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "testes_ia_itens_rodada_idx" ON "testes_ia_itens" USING btree ("rodada_id","ordem");--> statement-breakpoint
CREATE INDEX "testes_ia_rodadas_clinica_idx" ON "testes_ia_rodadas" USING btree ("clinica_id","criado_em");