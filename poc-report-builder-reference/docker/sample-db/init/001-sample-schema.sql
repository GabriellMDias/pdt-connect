CREATE TABLE IF NOT EXISTS lojas (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  cidade VARCHAR(120) NOT NULL
);

CREATE TABLE IF NOT EXISTS produtos (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(160) NOT NULL,
  categoria VARCHAR(80) NOT NULL,
  preco NUMERIC(12, 2) NOT NULL CHECK (preco >= 0)
);

CREATE TABLE IF NOT EXISTS vendas (
  id BIGSERIAL PRIMARY KEY,
  loja_id INTEGER NOT NULL REFERENCES lojas(id),
  produto_id INTEGER NOT NULL REFERENCES produtos(id),
  data_venda DATE NOT NULL,
  quantidade INTEGER NOT NULL CHECK (quantidade > 0),
  valor_unitario NUMERIC(12, 2) NOT NULL CHECK (valor_unitario >= 0)
);

CREATE INDEX IF NOT EXISTS vendas_data_venda_idx ON vendas(data_venda);
CREATE INDEX IF NOT EXISTS vendas_loja_id_idx ON vendas(loja_id);
CREATE INDEX IF NOT EXISTS vendas_produto_id_idx ON vendas(produto_id);

INSERT INTO lojas (id, nome, cidade)
VALUES
  (1, 'Loja Centro', 'Sao Paulo'),
  (2, 'Loja Norte', 'Campinas'),
  (3, 'Loja Sul', 'Santos')
ON CONFLICT (id) DO UPDATE
SET nome = EXCLUDED.nome,
    cidade = EXCLUDED.cidade;

SELECT setval(pg_get_serial_sequence('lojas', 'id'), (SELECT MAX(id) FROM lojas));

INSERT INTO produtos (id, nome, categoria, preco)
VALUES
  (1, 'Notebook Pro 14', 'Informatica', 5499.90),
  (2, 'Monitor IPS 27', 'Informatica', 1499.90),
  (3, 'Teclado Mecanico', 'Acessorios', 429.90),
  (4, 'Mouse Sem Fio', 'Acessorios', 189.90),
  (5, 'Headset USB', 'Acessorios', 319.90),
  (6, 'Webcam Full HD', 'Acessorios', 279.90),
  (7, 'Dock Station USB-C', 'Acessorios', 699.90),
  (8, 'SSD Externo 1TB', 'Armazenamento', 649.90),
  (9, 'Pen Drive 128GB', 'Armazenamento', 89.90),
  (10, 'Roteador Wi-Fi 6', 'Redes', 599.90),
  (11, 'Switch 8 Portas', 'Redes', 249.90),
  (12, 'Cabo HDMI 2m', 'Cabos', 49.90),
  (13, 'Cabo USB-C 1m', 'Cabos', 39.90),
  (14, 'Filtro de Linha', 'Energia', 79.90),
  (15, 'Nobreak 1200VA', 'Energia', 899.90),
  (16, 'Impressora Laser', 'Impressao', 1899.90),
  (17, 'Toner Compativel', 'Impressao', 219.90),
  (18, 'Cadeira Office', 'Escritorio', 1299.90),
  (19, 'Suporte para Monitor', 'Escritorio', 199.90),
  (20, 'Mochila para Notebook', 'Escritorio', 259.90)
ON CONFLICT (id) DO UPDATE
SET nome = EXCLUDED.nome,
    categoria = EXCLUDED.categoria,
    preco = EXCLUDED.preco;

SELECT setval(pg_get_serial_sequence('produtos', 'id'), (SELECT MAX(id) FROM produtos));

INSERT INTO vendas (loja_id, produto_id, data_venda, quantidade, valor_unitario)
SELECT
  ((serie - 1) % 3) + 1,
  ((serie * 7 - 1) % 20) + 1,
  DATE '2026-01-01' + ((serie - 1) % 45),
  (serie % 5) + 1,
  produtos.preco
FROM generate_series(1, 180) AS serie
JOIN produtos ON produtos.id = ((serie * 7 - 1) % 20) + 1
WHERE NOT EXISTS (SELECT 1 FROM vendas);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'report_reader') THEN
    CREATE ROLE report_reader LOGIN PASSWORD 'report_reader';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE sample_report TO report_reader;
GRANT USAGE ON SCHEMA public TO report_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO report_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO report_reader;
