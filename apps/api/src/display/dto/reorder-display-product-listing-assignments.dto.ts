import { ApiProperty } from "@nestjs/swagger";
import { ArrayMinSize, ArrayUnique, IsArray, IsUUID } from "class-validator";

export class ReorderDisplayProductListingAssignmentsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID("4", { each: true })
  @ApiProperty({
    type: "array",
    items: { type: "string", format: "uuid" },
    minItems: 1,
    uniqueItems: true,
    description: "UUIDs v4 de todos os vínculos atuais na ordem desejada.",
  })
  assignmentIds: string[];
}
