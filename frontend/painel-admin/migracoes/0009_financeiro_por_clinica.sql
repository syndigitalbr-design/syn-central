ALTER TABLE "clinicas" ADD COLUMN "vencimento_dia" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "lancamentos" ADD COLUMN "pago_em" date;