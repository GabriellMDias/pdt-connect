import type { ApiPropertyOptions } from "@nestjs/swagger";
import { DailyResultLineFormat } from "@prisma/client";

export const dailyResultJson = {
  oneOf: [
    { type: "object", nullable: true, additionalProperties: true },
    { type: "array", items: {} },
    { type: "string" },
    { type: "number" },
    { type: "boolean" },
  ],
} satisfies ApiPropertyOptions;

export const dailyResultFormat = {
  oneOf: [
    { type: "string", nullable: true, enum: [...Object.values(DailyResultLineFormat), null] },
  ],
} satisfies ApiPropertyOptions;
