-- Minimal synthetic VRMaster shape for CostCenterComparativeService.
CREATE TABLE mercadologico (
  mercadologico1 integer NOT NULL,
  mercadologico2 integer NOT NULL DEFAULT 0,
  nivel integer NOT NULL,
  id_centrocusto integer,
  descricao text NOT NULL,
  PRIMARY KEY (mercadologico1, mercadologico2, nivel)
);
CREATE TABLE produto (
  id integer PRIMARY KEY,
  mercadologico1 integer NOT NULL,
  mercadologico2 integer NOT NULL
);
CREATE TABLE venda (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_produto integer NOT NULL REFERENCES produto(id),
  id_loja integer NOT NULL,
  data timestamp NOT NULL,
  valortotal numeric NOT NULL,
  quantidade numeric NOT NULL DEFAULT 1,
  customediosemimposto numeric NOT NULL DEFAULT 0,
  piscofins numeric NOT NULL DEFAULT 0,
  icmsdebito numeric NOT NULL DEFAULT 0
);
INSERT INTO mercadologico (mercadologico1, mercadologico2, nivel, id_centrocusto, descricao) VALUES
  (1, 0, 1, 1, 'Synthetic grocery'),
  (1, 1, 2, NULL, 'Synthetic grocery subgroup'),
  (2, 0, 1, 3, 'Synthetic bakery'),
  (2, 1, 2, NULL, 'Synthetic bread'),
  (2, 2, 2, NULL, 'Synthetic cake'),
  (3, 0, 1, 2, 'Synthetic historical department'),
  (3, 1, 2, NULL, 'Synthetic historical subgroup'),
  (4, 0, 1, NULL, 'Synthetic unassigned department'),
  (4, 1, 2, NULL, 'Synthetic unassigned subgroup'),
  (5, 0, 1, 4, 'Synthetic zero department'),
  (5, 1, 2, NULL, 'Synthetic zero subgroup');
INSERT INTO produto VALUES
  (101, 1, 1), (201, 2, 1), (202, 2, 2), (301, 3, 1), (401, 4, 1), (501, 5, 1),
  (999, 9, 9);
INSERT INTO venda (id_produto, id_loja, data, valortotal) VALUES
  (101, 9201, '2025-05-10 00:00', 100),
  (101, 9202, '2025-05-20 23:59:59', 50),
  (201, 9201, '2025-05-15', 60),
  (202, 9202, '2025-05-15', 40),
  (101, 9201, '2025-05-09 23:59:59', 1000),
  (101, 9201, '2025-05-21 00:00', 2000),
  (101, 9299, '2025-05-15', 9000),
  (999, 9201, '2025-05-15', 8000),
  (101, 9201, '2025-04-10', 80),
  (101, 9202, '2025-04-20', 20),
  (201, 9201, '2025-04-15', 30),
  (101, 9201, '2024-05-10', 50),
  (201, 9201, '2024-05-15', 20),
  (301, 9201, '2024-05-15', 30),
  (101, 9201, '2024-02-01', 10),
  (101, 9201, '2024-02-29 23:59:59', 20),
  (101, 9201, '2024-01-01', 15),
  (101, 9201, '2023-02-28', 6),
  (101, 9201, '2020-03-31', 62),
  (101, 9201, '2020-03-02', 31),
  (101, 9201, '2020-02-29', 900),
  (101, 9201, '2019-03-31', 31),
  (101, 9201, '2021-11-15', 100),
  (101, 9201, '2021-12-15', 300),
  (101, 9201, '2021-09-15', 50),
  (101, 9201, '2021-10-15', 150),
  (101, 9201, '2020-11-15', 25),
  (101, 9201, '2020-12-15', 75),
  (401, 9201, '2022-07-01', 10),
  (501, 9201, '2022-07-01', 0);
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO pdt_catalog;
GRANT SELECT ON mercadologico, produto, venda TO pdt_catalog;
ALTER ROLE pdt_catalog SET default_transaction_read_only = on;
