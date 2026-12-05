ALTER TABLE "clinica_agenda" ADD COLUMN "horarios" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
-- 05/12/2026: o horário da agenda começa igual ao horário que já estava salvo (nada muda para quem já usa)
UPDATE "clinica_agenda" a SET "horarios" = r."horarios" FROM "clinica_regras" r WHERE r."clinica_id" = a."clinica_id";--> statement-breakpoint
INSERT INTO "clinica_agenda" ("clinica_id", "horarios") SELECT r."clinica_id", r."horarios" FROM "clinica_regras" r WHERE r."horarios" <> '{}'::jsonb AND NOT EXISTS (SELECT 1 FROM "clinica_agenda" a WHERE a."clinica_id" = r."clinica_id");
