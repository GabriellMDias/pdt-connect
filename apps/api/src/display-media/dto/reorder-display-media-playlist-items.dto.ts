import { ApiProperty } from "@nestjs/swagger";
import { ArrayNotEmpty, ArrayUnique, IsArray, IsUUID } from "class-validator";

export class ReorderDisplayMediaPlaylistItemsDto {
  @ApiProperty({
    type: "array",
    items: { type: "string", format: "uuid" },
    minItems: 1,
    uniqueItems: true,
    description:
      "Todos os IDs dos itens da playlist, exatamente uma vez, na ordem desejada.",
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  itemIds: string[];
}
