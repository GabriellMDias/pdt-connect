import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import assert from "node:assert/strict";
import SimpleTable from "../../components/table/SimpleTable";
import { aggregateFormatter, tableConfig } from "./table-config";
import { canvasHeight, geometryFromPixels } from "./designer-geometry";

const data = [{ name: "Charlie" }, { name: "Alpha" }, { name: "Bravo" }];
const columns = [
  { key: "name", field: "name" as const, header: "Name", sortable: true },
];
test("integer averages keep decimals and detected type changes discard incompatible settings", () => {
  const field = {
    name: "amount",
    label: "Valor",
    type: "INTEGER",
    visible: true,
  };
  const config = tableConfig({ fields: [field] });
  const column = { ...config.columns[0], aggregate: "avg" as const };
  assert.equal(aggregateFormatter(field, column)(1.5), "1,5");
  const detected = tableConfig({
    fields: [{ ...field, type: "TEXT" }],
    tableConfig: {
      columns: [{ ...column, aggregate: "sum", format: "currency" }],
    },
  });
  assert.equal(detected.columns[0].aggregate, undefined);
  assert.equal(detected.columns[0].format, "");
});
test("standard table sorts the whole dataset before slicing the requested page", () => {
  const html = renderToStaticMarkup(
    <SimpleTable
      data={data}
      columns={columns}
      defaultSort={{ key: "name", direction: "asc" }}
      pagination={{ page: 2, pageSize: 1 }}
    />,
  );
  assert.match(html, /Bravo/);
  assert.doesNotMatch(html, /Charlie|Alpha/);
});
test("existing consumers without pagination still render every row", () => {
  const html = renderToStaticMarkup(
    <SimpleTable data={data} columns={columns} />,
  );
  for (const row of data) assert.match(html, new RegExp(row.name));
});
test("dashboard tables preserve the standard empty state and escape row HTML", () => {
  const empty = renderToStaticMarkup(
    <SimpleTable
      data={[]}
      columns={columns}
      pagination={{ page: 1, pageSize: 20 }}
    />,
  );
  assert.match(empty, /Sem resultados/);
  const html = renderToStaticMarkup(
    <SimpleTable
      data={[{ name: "<script>alert(1)</script>" }]}
      columns={columns}
    />,
  );
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});
test("designer snaps geometry and keeps components inside the 12-column canvas", () => {
  assert.deepEqual(geometryFromPixels(731, 47, 410, 143), {
    x: 7,
    y: 50,
    width: 5,
    height: 140,
  });
});
test("each level canvas expands to contain its own components", () => {
  assert.equal(
    canvasHeight([
      {
        key: "text",
        title: "Text",
        type: "TEXT",
        sortOrder: 0,
        x: 0,
        y: 700,
        width: 4,
        height: 120,
        sqlText: "",
        text: "",
        fields: [],
      },
    ]),
    860,
  );
});
