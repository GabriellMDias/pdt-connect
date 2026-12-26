-- Synthetic VRMaster rows for the five operational queries used by DreService.
CREATE SCHEMA contabilidade;
CREATE TABLE mercadologico (mercadologico1 integer, nivel integer, id_centrocusto integer);
CREATE TABLE produto (id integer, mercadologico1 integer);
CREATE TABLE venda (
  id_produto integer, id_loja integer, data timestamp, valortotal numeric,
  quantidade numeric, customediosemimposto numeric, icmsdebito numeric, piscofins numeric
);
CREATE TABLE consumo (
  id_produto integer, id_tipoconsumo integer, id_loja integer, data date,
  quantidade numeric, customediocomimposto numeric
);
CREATE TABLE tipoconsumo (id integer, id_centrocustototal integer, id_contacontabilvalortotaldebito integer, emitenota boolean);
CREATE TABLE notasaida (id integer, id_loja integer, datasaida date, id_situacaonfe integer);
CREATE TABLE notasaidaitem (
  id_notasaida integer, id_produto integer, id_tiposaida integer,
  valortotal numeric, valoricms numeric, valorpiscofins numeric
);
CREATE TABLE quebra (id_produto integer, id_loja integer, data date, quantidade numeric, customediocomimposto numeric, id_tipomotivoquebra integer);
CREATE TABLE perda (id_produto integer, id_loja integer, data date, quantidade numeric, customediocomimposto numeric, id_tipomotivoperda integer);
CREATE TABLE tipomotivoquebra (id integer, emitenota boolean);
CREATE TABLE tipomotivoperda (id integer, emitenota boolean);
CREATE TABLE notaentrada (id integer, id_loja integer, dataentrada date);
CREATE TABLE notaentradaitem (id_notaentrada integer, id_produto integer, id_tipoentrada integer, valortotalfinal numeric);
CREATE TABLE tipoentrada (id integer);
CREATE TABLE tipoentradacontabilidade (id_tipoentrada integer, id_tipovalorcontabilidade integer, id_contacontabilcredito integer);
CREATE TABLE contabilidade.dreitem (id_dre integer, id_contacontabilfiscal integer);
CREATE TABLE verba (mercadologico1 integer, id_loja integer, dataemissao date, valor numeric);

INSERT INTO mercadologico VALUES (1, 1, 10), (2, 1, 20), (3, 1, NULL);
INSERT INTO produto VALUES (101, 1), (201, 2), (301, 3);
INSERT INTO venda VALUES
  (101, 8701, '2026-09-29', 800, 1, 0, 0, 0), -- explicit close uses the saved value
  (101, 8702, '2026-09-29', 200, 1, 0, 0, 0),
  (101, 8702, '2026-10-03', 1000, 1, 0, 0, 0), -- inferred close uses the saved value
  (101, 8701, '2026-10-04 23:59:59', 300, 3, 30, 10, 0),
  (201, 8701, '2026-10-04', 100, 1, 20, 5, 0),
  (301, 8701, '2026-10-02', 40, 1, 0, 0, 0), -- no cost center
  (101, 8701, '2026-10-05', 900, 1, 0, 0, 0), -- outside partial interval
  (101, 8703, '2026-10-04', 9000, 1, 0, 0, 0); -- outside selected stores

INSERT INTO consumo VALUES
  (101, 42, 8701, '2026-10-03', 1, 4),
  (101, 43, 8701, '2026-10-03', 1, 2),
  (101, 25, 8701, '2026-10-03', 1, 6),
  (301, 27, 8701, '2026-10-03', 2, 4);
INSERT INTO tipoconsumo VALUES (42, 10, 261, false), (43, 10, 100, true), (25, 10, 100, false), (27, NULL, 100, false);
INSERT INTO notasaida VALUES (1, 8701, '2026-10-04', 1), (2, 8701, '2026-10-04', 2);
INSERT INTO notasaidaitem VALUES (1, 101, 9, 12, 1, 0), (2, 101, 9, 999, 0, 0), (1, 101, 1, 999, 0, 0);
INSERT INTO quebra VALUES
  (101, 8701, '2026-10-03', 1, 4, 1), (101, 8701, '2026-10-03', -1, 10, 1), (101, 8701, '2026-10-03', 1, 999, 2);
INSERT INTO perda VALUES
  (101, 8701, '2026-10-03', 1, 3, 1),
  (101, 8701, '2026-11-03', 1, 7, 1); -- dry goods loss in a month without sales
INSERT INTO tipomotivoquebra VALUES (1, true), (2, false);
INSERT INTO tipomotivoperda VALUES (1, true);
INSERT INTO notaentrada VALUES (1, 8701, '2026-10-03');
INSERT INTO notaentradaitem VALUES (1, 101, 1, 13), (1, 101, 2, 999);
INSERT INTO tipoentrada VALUES (1), (2);
INSERT INTO tipoentradacontabilidade VALUES (1, 5, 101), (2, 5, 102);
INSERT INTO contabilidade.dreitem VALUES (22, 101), (23, 102);
INSERT INTO verba VALUES (1, 8701, '2026-10-03', 7);

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public, contabilidade TO pdt_catalog;
GRANT SELECT ON ALL TABLES IN SCHEMA public, contabilidade TO pdt_catalog;
