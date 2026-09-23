"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_BANDS = exports.DEFAULT_PAGE_CONFIG = void 0;
exports.defaultLayout = defaultLayout;
exports.DEFAULT_PAGE_CONFIG = {
    size: "A4",
    orientation: "portrait",
    widthPx: 794,
    heightPx: 1123,
    marginTop: 32,
    marginRight: 32,
    marginBottom: 32,
    marginLeft: 32,
    gridSize: 8,
    showGrid: true,
    snapToGrid: true,
    showGuides: true,
    showRulers: true,
};
exports.DEFAULT_BANDS = [
    { id: "title", type: "title", height: 80, enabled: true, components: [] },
    {
        id: "pageHeader",
        type: "pageHeader",
        height: 56,
        enabled: true,
        components: [],
    },
    {
        id: "columnHeader",
        type: "columnHeader",
        height: 40,
        enabled: true,
        components: [],
    },
    { id: "detail", type: "detail", height: 160, enabled: true, components: [] },
    {
        id: "columnFooter",
        type: "columnFooter",
        height: 40,
        enabled: true,
        components: [],
    },
    {
        id: "pageFooter",
        type: "pageFooter",
        height: 56,
        enabled: true,
        components: [],
    },
    { id: "summary", type: "summary", height: 80, enabled: true, components: [] },
];
function defaultLayout() {
    return {
        schemaVersion: 1,
        pageConfig: { ...exports.DEFAULT_PAGE_CONFIG },
        bands: exports.DEFAULT_BANDS.map((band) => ({ ...band, components: [] })),
        componentGroups: [],
    };
}
//# sourceMappingURL=report-layout.types.js.map