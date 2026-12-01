-- Minimal synthetic VRMaster shape used by StoresService.getStoresFromVR.
CREATE TABLE fornecedor (
  id integer PRIMARY KEY,
  cnpj numeric
);
CREATE TABLE loja (
  id integer PRIMARY KEY,
  descricao text,
  id_fornecedor integer NOT NULL
);
INSERT INTO fornecedor VALUES (1, 11111111119301), (2, 11111111119401), (3, 11111111119402);
INSERT INTO loja VALUES
  (9301, 'Updated ERP description', 1),
  (9401, 'Synthetic imported store', 2),
  (9402, NULL, 3),
  (9501, 'Synthetic unmatched supplier', 999);
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO pdt_catalog;
GRANT SELECT ON loja, fornecedor TO pdt_catalog;
ALTER ROLE pdt_catalog SET default_transaction_read_only = on;
