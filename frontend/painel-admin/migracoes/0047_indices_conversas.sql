CREATE INDEX "conversas_contato_idx" ON "conversas" USING btree ("contato_id");--> statement-breakpoint
CREATE INDEX "mensagens_clinica_data_idx" ON "mensagens" USING btree ("clinica_id","criada_em");