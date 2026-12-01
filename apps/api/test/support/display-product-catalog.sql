-- Synthetic ERP structure for isolated product query/HTTP tests.
CREATE TABLE produto (
  id integer PRIMARY KEY, descricaocompleta text,
  mercadologico1 integer, mercadologico2 integer, mercadologico3 integer,
  mercadologico4 integer, mercadologico5 integer, id_familiaproduto integer
);
CREATE TABLE produtocomplemento (
  id integer PRIMARY KEY, id_produto integer, id_loja integer,
  id_situacaocadastro integer, precovenda numeric(16, 2)
);
CREATE TABLE produtoautomacao (
  id integer PRIMARY KEY, id_produto integer,
  codigobarras numeric(14), lojavirtual boolean
);
CREATE TABLE produtolojavirtual (
  id integer PRIMARY KEY, id_produto integer, descricao text
);
CREATE TABLE oferta (
  id integer PRIMARY KEY, id_produto integer, id_loja integer,
  datainicio date, datatermino date, id_situacaooferta integer,
  preconormal numeric(16, 2), precooferta numeric(16, 2), controle integer
);
CREATE SCHEMA connect;
CREATE TABLE connect.oferta (
  id integer PRIMARY KEY, id_oferta integer,
  precoconnect numeric(16, 2), prioridade boolean
);
CREATE TABLE mercadologico (
  id integer PRIMARY KEY, nivel integer, descricao text,
  mercadologico1 integer, mercadologico2 integer, mercadologico3 integer,
  mercadologico4 integer, mercadologico5 integer
);
