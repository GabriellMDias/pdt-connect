import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean } from "class-validator";

export class ToggleDisplayProductListingAssignmentDto {
  @IsBoolean()
  @ApiProperty()
  active: boolean;
}
