import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { FluxoMensalQueryDto } from "./fluxo-mensal.query.dto";

const validDates = {
  initialDate: "2026-06-29",
  finalDate: "2026-07-29",
};

describe("FluxoMensalQueryDto", () => {
  it("aceita storeIds separados por virgula", async () => {
    const dto = plainToInstance(FluxoMensalQueryDto, {
      ...validDates,
      storeIds: "1,2,3",
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto.storeIds).toEqual([1, 2, 3]);
  });

  it("mantem compatibilidade com storeId", async () => {
    const dto = plainToInstance(FluxoMensalQueryDto, {
      ...validDates,
      storeId: "5",
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto.storeId).toBe(5);
  });

  it("rejeita consulta sem loja ou com IDs invalidos", async () => {
    const withoutStore = plainToInstance(FluxoMensalQueryDto, validDates);
    const invalidStores = plainToInstance(FluxoMensalQueryDto, {
      ...validDates,
      storeIds: "1,invalida,0",
    });

    expect(await validate(withoutStore)).not.toHaveLength(0);
    expect(await validate(invalidStores)).not.toHaveLength(0);
  });
});
