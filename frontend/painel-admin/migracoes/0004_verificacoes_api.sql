CREATE TABLE "verificacoes_api" (
	"nome" text PRIMARY KEY NOT NULL,
	"ok" boolean,
	"detalhe" text NOT NULL,
	"verificada_em" timestamp with time zone DEFAULT now() NOT NULL
);
