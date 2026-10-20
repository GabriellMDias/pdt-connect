import { Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { FILE_AREAS } from "./storage-files.service";

export class StorageListDto {
  @IsIn(FILE_AREAS) @IsOptional() area: string = "managed";
  @IsString() @MaxLength(1024) @IsOptional() path = "";
  @IsString() @MaxLength(160) @IsOptional() q = "";
  @Type(() => Number) @IsInt() @Min(1) @IsOptional() page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) @IsOptional() pageSize = 50;
}
export class StorageContentDto {
  @IsIn(FILE_AREAS) area!: string;
  @IsString() @MaxLength(1024) key!: string;
}
export class ManagedFileKeyDto {
  @IsString() @MaxLength(255) key!: string;
}
export class RenameManagedFileDto extends ManagedFileKeyDto {
  @IsString() @MaxLength(160) name!: string;
}
