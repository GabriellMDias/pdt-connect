CREATE SCHEMA contabilidade;
CREATE TABLE contabilidade.dre (
  id INT PRIMARY KEY, descricao TEXT, tipo INT, titulo BOOLEAN, ordem INT, tipototalizacao INT
);
CREATE TABLE contabilidade.dreitem (
  id INT PRIMARY KEY, id_dre INT, id_contacontabilfiscal INT, id_dregrupo INT
);
CREATE TABLE contacontabilfiscal (id INT PRIMARY KEY, descricao TEXT);
CREATE TABLE tipoorigemcontabilidade (id INT PRIMARY KEY, descricao TEXT);
CREATE TABLE contabilidade (id INT PRIMARY KEY, id_loja INT, "data" DATE, id_tipoorigemcontabilidade INT);
CREATE TABLE contabilidadelancamento (
  id INT PRIMARY KEY, id_contabilidade INT, id_contacontabilfiscal INT, valordebito NUMERIC,
  valorcredito NUMERIC, historico TEXT
);
CREATE TABLE contabilidadelancamentocentrocusto (
  id_contabilidadelancamento INT, id_centrocusto INT, id_loja INT, percentual NUMERIC
);
