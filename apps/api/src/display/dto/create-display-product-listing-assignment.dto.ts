import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsOptional, IsUUID } from "class-validator";

export class CreateDisplayProductListingAssignmentDto {
  @IsUUID()
  @ApiProperty({ format: "uuid" })
  listingId: string;

  @IsOptional()
  @IsBoolean()
  @ApiPropertyOptional({ type: Boolean, default: true, nullable: true })
  active?: boolean = true;
}
