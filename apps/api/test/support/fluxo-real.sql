-- Somente para o ERP descartável da suíte. Sem nomes, contas ou documentos reais.
CREATE TABLE banco(id integer PRIMARY KEY, descricao text);
CREATE TABLE bancoconta(id integer PRIMARY KEY, id_loja integer, id_banco integer, agencia text, conta text, fluxocaixa boolean);
CREATE TABLE conciliacaobancaria(data date, id_banco integer, agencia text, conta text, saldo numeric, id_situacaoconciliacaobancaria integer);
INSERT INTO banco VALUES (40,'Banco Verde'), (50,'Banco Azul');
INSERT INTO bancoconta VALUES (1,1,40,'A','1',true),(2,1,50,'A','1',true),(3,1,40,'A','2',false),
  (4,2,50,'B','1',true),(5,3,40,'X','1',true);
INSERT INTO conciliacaobancaria VALUES
  ('2025-05-05',40,'A','1',700,1),('2025-05-09',40,'A','1',1100.25,0),
  ('2025-05-10',40,'A','1',9999,1),('2025-05-08',50,'A','1',-100.25,1),
  ('2025-05-09',40,'A','2',9000,1),('2025-05-09',50,'B','1',200,1);

CREATE TABLE fornecedor(id bigint PRIMARY KEY, razaosocial text);
CREATE TABLE tipopagamento(id integer PRIMARY KEY, descricao text);
CREATE TABLE tipoentrada(id integer PRIMARY KEY, tipo text);
CREATE TABLE pagarfornecedor(id bigint PRIMARY KEY, id_loja integer, id_fornecedor bigint, numerodocumento text,
  id_tipoentrada integer REFERENCES tipoentrada);
CREATE TABLE pagarfornecedorparcela(id bigint PRIMARY KEY, id_pagarfornecedor bigint, numeroparcela integer,
  datapagamento date, id_situacaopagarfornecedorparcela integer, id_tipopagamento integer,
  valor numeric, valoracrescimo numeric, id_lojabaixa integer, datapagamentocontabil date);
CREATE TABLE pagaradiantamento(id bigint PRIMARY KEY, id_loja integer, id_fornecedor bigint, numerodocumento text,
  datapagamento date, id_situacaopagaradiantamento integer, id_tipopagamento integer, valor numeric);
CREATE TABLE pagarinutilizaradiantamento(id_pagaradiantamento bigint, data date, valor numeric);
CREATE TABLE pagarfornecedorparcelaadiantamento(id_pagarfornecedorparcela bigint, id_pagaradiantamento bigint, valor numeric);
CREATE TABLE pagarfornecedorparcelaabatimento(id_pagarfornecedorparcela bigint, valor numeric);
INSERT INTO fornecedor VALUES (1,'Cereais Primavera'),(2,'Empresa restrita');
INSERT INTO tipopagamento VALUES (1,'TED'),(2,'Cheque');
INSERT INTO tipoentrada VALUES (1,'E'),(2,'D'),(3,'O'),(4,'X');
INSERT INTO pagarfornecedor VALUES (1,1,1,'1234',1),(2,2,2,'RESTRITO',1);
INSERT INTO pagarfornecedorparcela VALUES
  (10,1,1,'2025-05-12',1,1,400,10,2,'2025-05-20'),
  (11,1,2,'2025-05-12',0,1,500,0,1,'2025-05-12'),
  (12,1,3,'2025-05-13',1,2,105,0,1,'2025-05-13'),
  (13,2,1,'2025-05-12',1,1,800,0,1,'2025-05-12'),
  (14,1,4,'2025-05-16',1,2,200,0,1,'2025-05-16');
INSERT INTO pagaradiantamento VALUES
  (70,1,1,'700','2025-05-10',1,1,150),
  (71,1,1,'701','2025-05-10',0,1,800),
  (72,2,2,'RESTRITO','2025-05-09',1,1,20),
  (73,1,1,'703','2025-05-09',1,1,105);
INSERT INTO pagarfornecedorparcelaadiantamento VALUES
  (10,70,100),(10,72,20),(11,70,100),(12,73,105),(13,70,5),(14,70,25);
INSERT INTO pagarinutilizaradiantamento VALUES (70,'2025-05-12',10),(70,'2025-05-17',10);
INSERT INTO pagarfornecedorparcelaabatimento VALUES (10,2.45),(10,7.55);

CREATE TABLE tiporecebimento(id integer PRIMARY KEY, descricao text);
INSERT INTO tiporecebimento VALUES (1,'Dinheiro'), (2,'Cartão'), (3,'Compensação');
DO $fixture$
DECLARE
  origin text;
BEGIN
  FOREACH origin IN ARRAY ARRAY['caixa','cheque','contrato','conveniado','creditorotativo','devolucao','outrasreceitas','vendaprazo','verba']
  LOOP
    EXECUTE format('CREATE TABLE receber%s(id bigint PRIMARY KEY, id_situacaoreceber%s integer DEFAULT 1,
      valor numeric DEFAULT 0 %s)',origin,origin,CASE WHEN origin='contrato' THEN '' ELSE ', id_loja integer DEFAULT 1' END);
    EXECUTE format('CREATE TABLE receber%sitem(id bigint PRIMARY KEY, id_receber%s bigint, databaixa date,
      id_tiporecebimento integer DEFAULT 1, valor numeric, valordesconto numeric DEFAULT 0, valormulta numeric DEFAULT 0
      %s %s %s %s)',origin,origin,
      CASE WHEN origin='creditorotativo' THEN '' ELSE ', valorjuros numeric DEFAULT 0' END,
      CASE WHEN origin='contrato' THEN ', id_loja integer' ELSE '' END,
      CASE WHEN origin='caixa' THEN ', valortaxa numeric DEFAULT 0, valortaxaantecipacao numeric DEFAULT 0' ELSE '' END,
      CASE WHEN origin IN ('cheque','contrato','devolucao','verba') THEN ', id_pagarfornecedorparcela bigint' ELSE '' END);
    EXECUTE format('CREATE TABLE receber%sitemrecebercaixa(id_receber%sitem bigint, id_recebercaixa bigint)',origin,origin);
    IF origin IN ('cheque','contrato','devolucao','verba') THEN
      EXECUTE format('CREATE TABLE pagarfornecedorparcela%s(id_pagarfornecedorparcela bigint, id_receber%s bigint, valor numeric)',origin,origin);
    END IF;
  END LOOP;
END $fixture$;
INSERT INTO pagarfornecedorparceladevolucao VALUES (10,30,50);
INSERT INTO pagarfornecedorparcelacheque VALUES (10,90,5);
INSERT INTO pagarfornecedorparcelacontrato VALUES (10,91,10);
INSERT INTO pagarfornecedorparcelaverba VALUES (10,92,15);
INSERT INTO recebercaixa VALUES (1,0,500,1),(2,1,600,2),(3,1,300,1),(4,1,25,1);
INSERT INTO recebercaixaitem(id,id_recebercaixa,databaixa,id_tiporecebimento,valor,valortaxa,valortaxaantecipacao)
  VALUES (1,1,'2025-05-12',2,200,2.25,1.25),(2,1,'2025-05-13',1,300,0,0),(3,2,'2025-05-12',1,600,0,0),
    (4,3,'2025-05-13',2,300,5,0);
INSERT INTO receberdevolucao(id) VALUES (30),(31);
INSERT INTO receberdevolucaoitem(id,id_receberdevolucao,databaixa,valor,id_tiporecebimento,id_pagarfornecedorparcela)
  VALUES (1,30,'2025-05-12',50,3,10),(2,31,'2025-05-15',77,3,11);
INSERT INTO recebercreditorotativo(id,id_situacaorecebercreditorotativo) VALUES (10,1),(11,2);
INSERT INTO recebercreditorotativoitem(id,id_recebercreditorotativo,databaixa,valor,valordesconto,valormulta)
  VALUES (1,10,'2025-05-10',302,5,3),(2,11,'2025-05-10',400,0,0);
INSERT INTO recebercreditorotativoitemrecebercaixa VALUES (1,3),(1,3);
INSERT INTO recebercontrato(id) VALUES (40);
INSERT INTO recebercontratoitem(id,id_recebercontrato,databaixa,valor,id_loja)
  VALUES (1,40,'2025-05-12',48,1),(2,40,'2025-05-12',99,2),(3,40,'2025-05-12',999,NULL);
INSERT INTO receberconveniado(id) VALUES (50);
INSERT INTO receberconveniadoitem(id,id_receberconveniado,databaixa,valor,valordesconto,valorjuros,valormulta)
  VALUES (1,50,'2025-05-12',100,4.25,3.50,0.80);
INSERT INTO recebercheque(id) VALUES (60);
INSERT INTO receberchequeitem(id,id_recebercheque,databaixa,valor) VALUES (1,60,'2025-05-13',10);
INSERT INTO receberverba(id) VALUES (70);
INSERT INTO receberverbaitem(id,id_receberverba,databaixa,valor) VALUES (1,70,'2025-05-13',20);
INSERT INTO receberoutrasreceitas(id) VALUES (80);
INSERT INTO receberoutrasreceitasitem(id,id_receberoutrasreceitas,databaixa,valor)
  VALUES (1,80,'2025-05-13',50),(2,80,'2025-05-15',25);
INSERT INTO recebervendaprazo(id) VALUES (90);
INSERT INTO recebervendaprazoitem(id,id_recebervendaprazo,databaixa,valor)
  VALUES (1,90,'2025-05-13',50),(2,90,'2025-05-16',25);
INSERT INTO receberoutrasreceitasitemrecebercaixa VALUES (2,4);
INSERT INTO recebervendaprazoitemrecebercaixa VALUES (2,4);
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO pdt_catalog;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO pdt_catalog;
