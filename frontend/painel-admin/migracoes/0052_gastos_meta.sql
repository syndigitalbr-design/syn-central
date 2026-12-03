CREATE TABLE "meta_gastos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dia" date NOT NULL,
	"telefone" text NOT NULL,
	"categoria" text NOT NULL,
	"tipo" text NOT NULL,
	"volume" integer DEFAULT 0 NOT NULL,
	"custo_micro" bigint DEFAULT 0 NOT NULL,
	"moeda" text DEFAULT 'USD' NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meta_gastos_dia_telefone_categoria_tipo_unique" UNIQUE("dia","telefone","categoria","tipo")
);
--> statement-breakpoint
ALTER TABLE "mensagens" ADD COLUMN "modelo" text;--> statement-breakpoint
CREATE INDEX "meta_gastos_dia_idx" ON "meta_gastos" USING btree ("dia");