-- Minimal synthetic ERP shape for the SQL issued by CostCentersService.
CREATE TABLE tipocentrocusto (
  id integer PRIMARY KEY,
  descricao text NOT NULL,
  id_situacaocadastro integer NOT NULL,
  id_grupoeconomico integer NOT NULL,
  utilizapercentual boolean NOT NULL
);
CREATE TABLE centrocusto (
  id integer PRIMARY KEY,
  centrocusto1 integer NOT NULL,
  centrocusto2 integer NOT NULL,
  centrocusto3 integer NOT NULL,
  nivel integer NOT NULL
);
CREATE TABLE centrocustoitem (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_centrocusto integer NOT NULL REFERENCES tipocentrocusto(id),
  centrocusto1 integer NOT NULL,
  centrocusto2 integer NOT NULL,
  centrocusto3 integer NOT NULL,
  id_loja integer NOT NULL,
  percentual numeric NOT NULL
);
INSERT INTO tipocentrocusto VALUES (90, 'Synthetic legacy', 1, 1, false), (91, 'Synthetic empty legacy', 1, 1, false),
  (100, 'Synthetic existing maximum', 1, 1, true);
INSERT INTO centrocusto VALUES (9101, 1, 1, 1, 3), (9102, 1, 1, 2, 3);
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO pdt_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON tipocentrocusto, centrocusto, centrocustoitem TO pdt_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO pdt_runtime;
