import { DataDictionaryLogicalType } from "@prisma/client";
export function logicalTypeByOid(
  oid: number,
): DataDictionaryLogicalType | "UNKNOWN" {
  if ([20, 21, 23, 26].includes(oid)) return DataDictionaryLogicalType.INTEGER;
  if ([700, 701, 1700].includes(oid)) return DataDictionaryLogicalType.DECIMAL;
  if (oid === 16) return DataDictionaryLogicalType.BOOLEAN;
  if (oid === 1082) return DataDictionaryLogicalType.DATE;
  if ([1114, 1184].includes(oid)) return DataDictionaryLogicalType.DATETIME;
  if (oid === 1083) return DataDictionaryLogicalType.TIME;
  if (oid === 2950) return DataDictionaryLogicalType.UUID;
  if ([114, 3802].includes(oid)) return DataDictionaryLogicalType.JSON;
  if ([25, 1042, 1043].includes(oid)) return DataDictionaryLogicalType.TEXT;
  return "UNKNOWN";
}
