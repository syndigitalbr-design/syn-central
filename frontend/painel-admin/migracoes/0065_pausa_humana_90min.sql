ALTER TABLE "clinica_regras" ALTER COLUMN "pausa_humana_minutos" SET DEFAULT 90;--> statement-breakpoint
ALTER TABLE "modelo_padrao" ALTER COLUMN "pausa_humana_minutos" SET DEFAULT 90;--> statement-breakpoint
UPDATE "clinica_regras" SET "pausa_humana_minutos" = 90 WHERE "pausa_humana_minutos" = 120;--> statement-breakpoint
UPDATE "modelo_padrao" SET "pausa_humana_minutos" = 90 WHERE "pausa_humana_minutos" = 120;--> statement-breakpoint
UPDATE "conversas" SET "ia_pausada_ate" = "ia_pausada_ate" - interval '630 minutes' WHERE "ia_pausada_ate" > now() + interval '90 minutes';
