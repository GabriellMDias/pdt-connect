import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import assert from "node:assert/strict";
import SimpleTable, { type Column } from "./SimpleTable";

type Row = { id: number; name: string };
const columns: Column<Row>[] = [
  { key: "id", field: "id", header: "Código", width: 120, sticky: "left", sortable: true },
  { key: "name", field: "name", header: "Nome", width: 240, sortable: true },
];

for (const count of [100, 1_000, 10_000, 50_000, 100_000]) {
  test(`shared table bounds rendered DOM and row reads for ${count} remote rows`, () => {
    const reads: number[] = [];
    const html = renderToStaticMarkup(
      <SimpleTable<Row>
        data={[]}
        columns={columns}
        virtualRows={{ count, overscan: 6, estimateSize: 40, getRow: (index) => {
          reads.push(index);
          return { id: index, name: `Row ${index}` };
        } }}
        wrapperClassName="h-[400px]"
      />,
    );
    // Initial viewport is 400px; only ten visible rows + overscan are consulted.
    assert.ok(reads.length > 0 && reads.length <= 17, `Read ${reads.length} rows`);
    assert.equal((html.match(/data-index=/g) ?? []).length, reads.length);
    assert.ok((html.match(/<tr/g) ?? []).length <= 19);
    assert.doesNotMatch(html, new RegExp(`Row ${count - 1}<`));
    assert.match(html, new RegExp(`aria-rowcount="${count}"`));
    assert.match(html, /position:sticky;top:0/);
  });
}

test("virtual placeholders preserve row positions and selection uses absolute row indices", () => {
  const html = renderToStaticMarkup(
    <SimpleTable<Row>
      data={[]}
      columns={columns}
      rowAriaSelected={(_, index) => index === 2}
      rowTabIndex={(_, index) => index === 2 ? 0 : -1}
      virtualRows={{ count: 100, getRow: (index) => index === 1 ? undefined : { id: index, name: String(index) } }}
    />,
  );
  assert.match(html, /data-index="1" aria-rowindex="3" aria-busy="true"/);
  assert.match(html, /data-index="2"[^>]+tabindex="0" aria-selected="true"/);
  assert.match(html, /height:40px/);
});

test("remote tables never locally sort data or offer incomplete dataset exports", () => {
  const html = renderToStaticMarkup(
    <SimpleTable<Row>
      data={[]}
      columns={columns}
      defaultSort={{ key: "name", direction: "desc" }}
      exportOptions={{ enabled: true, renderControls: () => <button>Partial export</button> }}
      virtualRows={{ count: 2, getRow: (index) => ({ id: index, name: index ? "Bravo" : "Alpha" }) }}
    />,
  );
  assert.ok(html.indexOf("Alpha") < html.indexOf("Bravo"));
  assert.doesNotMatch(html, /Partial export/);
});

test("zero remote rows retain the existing empty state", () => {
  const html = renderToStaticMarkup(<SimpleTable<Row> data={[]} columns={columns} virtualRows={{ count: 0, getRow: () => undefined }} />);
  assert.match(html, /Sem resultados/);
  assert.doesNotMatch(html, /data-index=/);
});
