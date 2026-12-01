-- Minimal synthetic ERP hierarchy for DepartmentsService.getDepartmentsFromVr.
CREATE TABLE mercadologico (
  id integer PRIMARY KEY,
  mercadologico1 integer NOT NULL,
  mercadologico2 integer NOT NULL,
  nivel integer NOT NULL,
  id_centrocusto integer,
  descricao text NOT NULL
);
INSERT INTO mercadologico VALUES
  (8101, 1, 0, 1, 9101, 'Synthetic parent one'),
  (8102, 1, 1, 2, 9999, 'Synthetic child one'),
  (8201, 2, 0, 1, 9102, 'Synthetic parent two'),
  (8202, 2, 1, 2, NULL, 'Synthetic child two'),
  (8301, 1, 1, 3, 9101, 'Synthetic excluded level three'),
  (8402, 4, 1, 2, 9101, 'Synthetic excluded orphan'),
  (8501, 5, 0, 1, NULL, 'Synthetic unassigned parent'),
  (8502, 5, 1, 2, 9102, 'Synthetic unassigned child');
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO pdt_catalog;
GRANT SELECT ON mercadologico TO pdt_catalog;
ALTER ROLE pdt_catalog SET default_transaction_read_only = on;
