CREATE TABLE "crm_cadencias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"passos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ativa" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_cadencias_nome_unique" UNIQUE("nome")
);
--> statement-breakpoint
CREATE TABLE "crm_interacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contato_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"direcao" text DEFAULT 'enviada' NOT NULL,
	"resultado" text,
	"conteudo" text,
	"data" timestamp with time zone DEFAULT now() NOT NULL,
	"usuario_id" uuid
);
--> statement-breakpoint
CREATE TABLE "crm_lead_cadencias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contato_id" uuid NOT NULL,
	"cadencia_id" uuid NOT NULL,
	"passo_atual" integer DEFAULT 0 NOT NULL,
	"pausada" boolean DEFAULT false NOT NULL,
	"iniciada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_lead_cadencia_unica" UNIQUE("contato_id","cadencia_id")
);
--> statement-breakpoint
CREATE TABLE "crm_tarefas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contato_id" uuid,
	"tipo" text NOT NULL,
	"titulo" text NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fim" timestamp with time zone,
	"local_ou_link" text,
	"concluida" boolean DEFAULT false NOT NULL,
	"concluida_em" timestamp with time zone,
	"usuario_id" uuid,
	"chave" text,
	"google_evento_id" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_tarefas_chave_unique" UNIQUE("chave")
);
--> statement-breakpoint
CREATE TABLE "crm_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"canal" text NOT NULL,
	"nome" text NOT NULL,
	"texto" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crm_contatos" ALTER COLUMN "etapa" SET DEFAULT 'lead_frio';--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "cargo" text;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "instagram" text;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "linkedin_url" text;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "whatsapp" text;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "site" text;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "canal_origem" text;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "temperatura" text DEFAULT 'frio' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "tags" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "responsavel_id" uuid;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "proximo_followup_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "ultimo_contato_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD COLUMN "motivo_perda" text;--> statement-breakpoint
ALTER TABLE "crm_interacoes" ADD CONSTRAINT "crm_interacoes_contato_id_crm_contatos_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."crm_contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_interacoes" ADD CONSTRAINT "crm_interacoes_usuario_id_admins_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_lead_cadencias" ADD CONSTRAINT "crm_lead_cadencias_contato_id_crm_contatos_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."crm_contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_lead_cadencias" ADD CONSTRAINT "crm_lead_cadencias_cadencia_id_crm_cadencias_id_fk" FOREIGN KEY ("cadencia_id") REFERENCES "public"."crm_cadencias"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_tarefas" ADD CONSTRAINT "crm_tarefas_contato_id_crm_contatos_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."crm_contatos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_tarefas" ADD CONSTRAINT "crm_tarefas_usuario_id_admins_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_interacoes_contato_idx" ON "crm_interacoes" USING btree ("contato_id","data");--> statement-breakpoint
CREATE INDEX "crm_interacoes_data_idx" ON "crm_interacoes" USING btree ("data");--> statement-breakpoint
CREATE INDEX "crm_tarefas_inicio_idx" ON "crm_tarefas" USING btree ("inicio");--> statement-breakpoint
CREATE INDEX "crm_tarefas_contato_idx" ON "crm_tarefas" USING btree ("contato_id");--> statement-breakpoint
ALTER TABLE "crm_contatos" ADD CONSTRAINT "crm_contatos_responsavel_id_admins_id_fk" FOREIGN KEY ("responsavel_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_followup_idx" ON "crm_contatos" USING btree ("proximo_followup_em");
--> statement-breakpoint
-- ── Dados: leads existentes passam para o funil novo (nada é apagado) ──
UPDATE "crm_contatos" SET "etapa" = 'lead_frio' WHERE "etapa" = 'novo';--> statement-breakpoint
-- próximo contato (só data) vira próximo follow-up às 09:00 de Brasília
UPDATE "crm_contatos" SET "proximo_followup_em" = ("proximo_contato"::timestamp + interval '9 hours') AT TIME ZONE 'America/Sao_Paulo'
  WHERE "proximo_contato" IS NOT NULL AND "proximo_followup_em" IS NULL;--> statement-breakpoint
-- canal de origem: tenta reconhecer o texto livre que já existia
UPDATE "crm_contatos" SET "canal_origem" = CASE
    WHEN "origem" ILIKE '%insta%' THEN 'instagram'
    WHEN "origem" ILIKE '%linkedin%' THEN 'linkedin'
    WHEN "origem" ILIKE '%whats%' OR "origem" ILIKE '%zap%' THEN 'whatsapp'
    WHEN "origem" ILIKE '%indica%' THEN 'indicacao'
    WHEN "origem" ILIKE '%liga%' OR "origem" ILIKE '%telefone%' THEN 'cold_call'
    WHEN "origem" ILIKE '%mail%' THEN 'cold_email'
    WHEN "origem" IS NOT NULL AND "origem" <> '' THEN 'outro'
  END
  WHERE "canal_origem" IS NULL;--> statement-breakpoint
-- anotações antigas viram interações do tipo "nota" (crm_notas continua intacta)
INSERT INTO "crm_interacoes" ("contato_id", "tipo", "direcao", "conteudo", "data", "usuario_id")
  SELECT "contato_id", 'nota', 'enviada', "texto", "criado_em", "admin_id" FROM "crm_notas";--> statement-breakpoint
-- último contato = última anotação (ou a última atualização do lead)
UPDATE "crm_contatos" c SET "ultimo_contato_em" = COALESCE(
    (SELECT max(n."criado_em") FROM "crm_notas" n WHERE n."contato_id" = c."id"), c."atualizado_em")
  WHERE c."ultimo_contato_em" IS NULL AND c."etapa" <> 'lead_frio';--> statement-breakpoint
-- cadência padrão e modelos de mensagem
INSERT INTO "crm_cadencias" ("nome", "passos") VALUES ('Padrão SYN (14 dias)', '[
  {"dia": 0, "canal": "dm_instagram", "texto": "DM no Instagram"},
  {"dia": 2, "canal": "whatsapp", "texto": "Mensagem no WhatsApp"},
  {"dia": 4, "canal": "ligacao", "texto": "Ligação"},
  {"dia": 7, "canal": "email", "texto": "E-mail"},
  {"dia": 14, "canal": "whatsapp", "texto": "Último toque"}
]'::jsonb) ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "crm_templates" ("canal", "nome", "texto") VALUES
  ('dm_instagram', 'Primeira DM', 'Oi, {{nome}}! Vi o perfil da {{empresa}} e adorei o trabalho. A gente ajuda {{segmento}} a responder clientes no WhatsApp 24h com IA. Posso te mostrar em 2 minutos?'),
  ('whatsapp', 'Primeiro WhatsApp', 'Oi, {{nome}}, tudo bem? Aqui é da SYN. Ajudamos {{segmento}} como a {{empresa}} a atender e agendar pelo WhatsApp com IA, sem perder cliente fora do horário. Faz sentido conversarmos 10 minutos esta semana?'),
  ('msg_linkedin', 'Convite LinkedIn', 'Oi, {{nome}}! Trabalho com atendimento por IA no WhatsApp para {{segmento}}. Seria ótimo trocar uma ideia sobre como a {{empresa}} atende hoje.'),
  ('email', 'Primeiro e-mail', 'Olá, {{nome}},\n\nA SYN coloca uma atendente com IA no WhatsApp da {{empresa}}: tira dúvidas, agenda e avisa a equipe quando precisa de humano.\n\nPodemos marcar 15 minutos para eu mostrar?\n\nAbraço'),
  ('ligacao', 'Roteiro de ligação', 'Apresentar a SYN → perguntar como a {{empresa}} atende no WhatsApp hoje → dor (demora, fora do horário) → propor demonstração de 15 min.');--> statement-breakpoint
INSERT INTO "preferencias" ("chave", "valor") VALUES ('crm.atraso_dias', '3'::jsonb), ('crm.meta_diaria', '30'::jsonb) ON CONFLICT DO NOTHING;
