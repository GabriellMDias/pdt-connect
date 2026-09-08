import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreateDisplayMediaPlaylistDto } from "./dto/create-display-media-playlist.dto";
import { ReorderDisplayMediaPlaylistItemsDto } from "./dto/reorder-display-media-playlist-items.dto";

describe("Display media DTOs", () => {
  it("aceita somente tempo padrao inteiro e positivo", async () => {
    const valid = plainToInstance(CreateDisplayMediaPlaylistDto, {
      title: " Ofertas ",
      defaultDisplaySeconds: 12,
    });
    const invalid = plainToInstance(CreateDisplayMediaPlaylistDto, {
      title: "Ofertas",
      defaultDisplaySeconds: 0,
    });

    await expect(validate(valid)).resolves.toHaveLength(0);
    expect(valid.title).toBe("Ofertas");
    await expect(validate(invalid)).resolves.not.toHaveLength(0);
  });

  it("rejeita IDs repetidos na nova ordem", async () => {
    const itemId = "c687fdf6-c8fc-44be-8bbf-f14b251b87e2";
    const dto = plainToInstance(ReorderDisplayMediaPlaylistItemsDto, {
      itemIds: [itemId, itemId],
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });
});
