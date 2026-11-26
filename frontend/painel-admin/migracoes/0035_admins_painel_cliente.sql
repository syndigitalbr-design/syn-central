CREATE TABLE "admins_painel_cliente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"login" text NOT NULL,
	"nome" text NOT NULL,
	"senha_hash" text NOT NULL,
	"falhas_login" integer DEFAULT 0 NOT NULL,
	"bloqueado_ate" timestamp with time zone,
	"ultimo_login_em" timestamp with time zone,
	"criado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admins_painel_cliente_login_unique" UNIQUE("login")
);
--> statement-breakpoint
CREATE TABLE "sessoes_admin_painel_cliente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_painel_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"clinica_id" uuid,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_uso" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessoes_admin_painel_cliente_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "admins_painel_cliente" ADD CONSTRAINT "admins_painel_cliente_criado_por_admins_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes_admin_painel_cliente" ADD CONSTRAINT "sessoes_admin_painel_cliente_admin_painel_id_admins_painel_cliente_id_fk" FOREIGN KEY ("admin_painel_id") REFERENCES "public"."admins_painel_cliente"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes_admin_painel_cliente" ADD CONSTRAINT "sessoes_admin_painel_cliente_clinica_id_clinicas_id_fk" FOREIGN KEY ("clinica_id") REFERENCES "public"."clinicas"("id") ON DELETE set null ON UPDATE no action;