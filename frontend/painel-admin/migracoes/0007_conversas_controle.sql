ALTER TABLE "contatos" ALTER COLUMN "clinica_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "conversas" ALTER COLUMN "clinica_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "mensagens" ALTER COLUMN "clinica_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "contatos" ADD COLUMN "recurso_id" uuid;--> statement-breakpoint
ALTER TABLE "contatos" ADD COLUMN "ia_ligada" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "conversas" ADD COLUMN "recurso_id" uuid;--> statement-breakpoint
ALTER TABLE "mensagens" ADD COLUMN "recurso_id" uuid;--> statement-breakpoint
ALTER TABLE "mensagens" ADD COLUMN "whatsapp_id" text;--> statement-breakpoint
ALTER TABLE "mensagens" ADD COLUMN "autor_nome" text;--> statement-breakpoint
ALTER TABLE "mensagens" ADD COLUMN "autor_numero" text;--> statement-breakpoint
ALTER TABLE "recursos_controle" ADD COLUMN "ia_ligada" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contatos" ADD CONSTRAINT "contatos_recurso_id_recursos_controle_id_fk" FOREIGN KEY ("recurso_id") REFERENCES "public"."recursos_controle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversas" ADD CONSTRAINT "conversas_recurso_id_recursos_controle_id_fk" FOREIGN KEY ("recurso_id") REFERENCES "public"."recursos_controle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mensagens" ADD CONSTRAINT "mensagens_recurso_id_recursos_controle_id_fk" FOREIGN KEY ("recurso_id") REFERENCES "public"."recursos_controle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "conversas_uma_aberta" ON "conversas" USING btree ("contato_id") WHERE status = 'aberta';--> statement-breakpoint
ALTER TABLE "contatos" ADD CONSTRAINT "contatos_recurso_telefone_unique" UNIQUE("recurso_id","telefone");--> statement-breakpoint
ALTER TABLE "mensagens" ADD CONSTRAINT "mensagens_whatsapp_id_unique" UNIQUE("whatsapp_id");--> statement-breakpoint
ALTER TABLE "contatos" ADD CONSTRAINT "contatos_um_dono" CHECK (num_nonnulls("contatos"."clinica_id", "contatos"."recurso_id") = 1);--> statement-breakpoint
ALTER TABLE "conversas" ADD CONSTRAINT "conversas_um_dono" CHECK (num_nonnulls("conversas"."clinica_id", "conversas"."recurso_id") = 1);--> statement-breakpoint
ALTER TABLE "mensagens" ADD CONSTRAINT "mensagens_um_dono" CHECK (num_nonnulls("mensagens"."clinica_id", "mensagens"."recurso_id") = 1);--> statement-breakpoint
-- Primeiros recursos do Controle: a instância provisória syn-teste (até chegar o chip da SYN)
-- e o grupo "SYN | Teste IA", onde o WF 02 grava a primeira conversa real. IDs fixos e
-- ON CONFLICT: rodar de novo não duplica.
INSERT INTO "recursos_controle" ("id", "tipo", "nome", "slug", "instancia", "config")
VALUES ('00000000-0000-4000-8000-00000000c001', 'instancia', 'syn-teste (provisória)', 'syn-teste', 'syn-teste',
        '{"provisoria": true, "observacao": "Número pessoal do Matheus até chegar o chip da SYN."}'::jsonb)
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "recursos_controle" ("id", "tipo", "nome", "slug", "whatsapp_grupo_id", "recurso_instancia_id")
VALUES ('00000000-0000-4000-8000-00000000c002', 'grupo_whatsapp', 'SYN | Teste IA', 'syn-teste-ia',
        '120363413697043116@g.us', '00000000-0000-4000-8000-00000000c001')
ON CONFLICT DO NOTHING;
