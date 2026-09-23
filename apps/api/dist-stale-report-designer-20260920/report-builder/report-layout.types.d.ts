export declare const DEFAULT_PAGE_CONFIG: {
    readonly size: "A4";
    readonly orientation: "portrait";
    readonly widthPx: 794;
    readonly heightPx: 1123;
    readonly marginTop: 32;
    readonly marginRight: 32;
    readonly marginBottom: 32;
    readonly marginLeft: 32;
    readonly gridSize: 8;
    readonly showGrid: true;
    readonly snapToGrid: true;
    readonly showGuides: true;
    readonly showRulers: true;
};
export declare const DEFAULT_BANDS: readonly [{
    readonly id: "title";
    readonly type: "title";
    readonly height: 80;
    readonly enabled: true;
    readonly components: readonly [];
}, {
    readonly id: "pageHeader";
    readonly type: "pageHeader";
    readonly height: 56;
    readonly enabled: true;
    readonly components: readonly [];
}, {
    readonly id: "columnHeader";
    readonly type: "columnHeader";
    readonly height: 40;
    readonly enabled: true;
    readonly components: readonly [];
}, {
    readonly id: "detail";
    readonly type: "detail";
    readonly height: 160;
    readonly enabled: true;
    readonly components: readonly [];
}, {
    readonly id: "columnFooter";
    readonly type: "columnFooter";
    readonly height: 40;
    readonly enabled: true;
    readonly components: readonly [];
}, {
    readonly id: "pageFooter";
    readonly type: "pageFooter";
    readonly height: 56;
    readonly enabled: true;
    readonly components: readonly [];
}, {
    readonly id: "summary";
    readonly type: "summary";
    readonly height: 80;
    readonly enabled: true;
    readonly components: readonly [];
}];
export declare function defaultLayout(): {
    schemaVersion: number;
    pageConfig: {
        size: "A4";
        orientation: "portrait";
        widthPx: 794;
        heightPx: 1123;
        marginTop: 32;
        marginRight: 32;
        marginBottom: 32;
        marginLeft: 32;
        gridSize: 8;
        showGrid: true;
        snapToGrid: true;
        showGuides: true;
        showRulers: true;
    };
    bands: ({
        components: any[];
        id: "title";
        type: "title";
        height: 80;
        enabled: true;
    } | {
        components: any[];
        id: "pageHeader";
        type: "pageHeader";
        height: 56;
        enabled: true;
    } | {
        components: any[];
        id: "columnHeader";
        type: "columnHeader";
        height: 40;
        enabled: true;
    } | {
        components: any[];
        id: "detail";
        type: "detail";
        height: 160;
        enabled: true;
    } | {
        components: any[];
        id: "columnFooter";
        type: "columnFooter";
        height: 40;
        enabled: true;
    } | {
        components: any[];
        id: "pageFooter";
        type: "pageFooter";
        height: 56;
        enabled: true;
    } | {
        components: any[];
        id: "summary";
        type: "summary";
        height: 80;
        enabled: true;
    })[];
    componentGroups: any[];
};
