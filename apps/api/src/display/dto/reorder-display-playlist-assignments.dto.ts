import { ApiProperty } from "@nestjs/swagger";
import { ArrayMinSize, ArrayUnique, IsArray, IsUUID } from "class-validator";

export class ReorderDisplayPlaylistAssignmentsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID("4", { each: true })
  @ApiProperty({ type: [String] })
  assignmentIds: string[];
}
