-- Additional synthetic ERP columns and cases used by the import queries.
ALTER TABLE centrocusto ADD COLUMN id_situacaocadastro integer NOT NULL DEFAULT 1;
ALTER TABLE centrocusto ADD COLUMN descricao text NOT NULL DEFAULT '';
UPDATE centrocusto SET id_situacaocadastro = 2 WHERE id = 9102;
INSERT INTO centrocusto (id, centrocusto1, centrocusto2, centrocusto3, nivel) VALUES (9199, 1, 1, 9, 2);
UPDATE centrocusto SET descricao = 'Synthetic center ' || id;

ALTER TABLE centrocustoitem ALTER COLUMN id_loja DROP NOT NULL;
ALTER TABLE centrocustoitem ALTER COLUMN percentual DROP NOT NULL;
INSERT INTO tipocentrocusto VALUES (21, 'Synthetic Sankhya template', 1, 1, true);
INSERT INTO centrocustoitem (id_centrocusto, centrocusto1, centrocusto2, centrocusto3, id_loja, percentual)
VALUES (21, 1, 1, 1, 9201, 100), (90, 1, 1, 1, 9201, 37.5), (90, 1, 1, 2, NULL, NULL);

REVOKE INSERT, UPDATE, DELETE ON centrocusto FROM pdt_runtime;
