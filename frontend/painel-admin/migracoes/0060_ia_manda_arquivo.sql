CREATE TABLE "base_arquivos" (
	"base_id" uuid PRIMARY KEY NOT NULL,
	"clinica_id" uuid NOT NULL,
	"nome_arquivo" text NOT NULL,
	"tipo" text NOT NULL,
	"conteudo" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "base_conhecimento" ADD COLUMN "ia_envia" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "envios_ia" ADD COLUMN "arquivo_base_id" uuid;--> statement-breakpoint
ALTER TABLE "base_arquivos" ADD CONSTRAINT "base_arquivos_base_id_base_conhecimento_id_fk" FOREIGN KEY ("base_id") REFERENCES "public"."base_conhecimento"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "base_arquivos" ADD CONSTRAINT "base_arquivos_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE cascade ON UPDATE no action;