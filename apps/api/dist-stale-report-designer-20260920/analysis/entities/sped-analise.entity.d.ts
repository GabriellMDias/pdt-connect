import type { Prisma } from "@prisma/client";
export declare class SpedAnaliseEntity {
    id: number;
    resultadoJson: Prisma.JsonValue;
    analysisTypeId: number;
    arquivoAnaliseId: number;
    analysisType: {
        code: string;
        description: string;
        groupName: string;
    };
}
