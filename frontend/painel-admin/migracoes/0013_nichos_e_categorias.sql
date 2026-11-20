CREATE TABLE "opcoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lista" text NOT NULL,
	"valor" text NOT NULL,
	"nome" text NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "opcoes_lista_valor" UNIQUE("lista","valor")
);
--> statement-breakpoint
-- Padrão inicial: as mesmas áreas e categorias que estavam fixas no código (nada muda na tela).
INSERT INTO "opcoes" ("lista", "valor", "nome", "ordem") VALUES
  ('area', 'odonto', 'Odontologia', 1),
  ('area', 'estetica', 'Estética', 2),
  ('area', 'fisio', 'Fisioterapia', 3),
  ('area', 'outro', 'Outro', 4),
  ('receita', 'mensalidade', 'Mensalidades', 1),
  ('receita', 'implantacao', 'Implantação', 2),
  ('receita', 'outra_receita', 'Outras receitas', 3),
  ('despesa', 'servidor', 'Servidor', 1),
  ('despesa', 'ia', 'IA', 2),
  ('despesa', 'ferramentas', 'Ferramentas', 3),
  ('despesa', 'impostos', 'Impostos', 4),
  ('despesa', 'marketing', 'Marketing', 5),
  ('despesa', 'pessoal', 'Pessoal', 6),
  ('despesa', 'outra_despesa', 'Outras despesas', 7)
ON CONFLICT DO NOTHING;
