"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BaseICMSC100xC190 = void 0;
const createC100C190Comparison_1 = require("../../utils/createC100C190Comparison");
exports.BaseICMSC100xC190 = (0, createC100C190Comparison_1.createC100C190Comparison)({
    code: 'BaseICMSC100xC190',
    description: 'Validação de Base de Cálculo ICMS entre C100 e C190',
    fieldC100: 'VL_BC_ICMS',
    fieldC190: 'VL_BC_ICMS',
    label: 'ICMS',
    groupName: 'C100'
});
//# sourceMappingURL=c100xc190-baseIcms.js.map