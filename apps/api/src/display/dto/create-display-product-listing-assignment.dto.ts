import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsOptional, IsUUID } from "class-validator";

export class CreateDisplayProductListingAssignmentDto {
  @IsUUID()
  @ApiProperty()
  listingId: string;

  @IsOptional()
  @IsBoolean()
  @ApiPropertyOptional({ default: true })
  active?: boolean = true;
}
