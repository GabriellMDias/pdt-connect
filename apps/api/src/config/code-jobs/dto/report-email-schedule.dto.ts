import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import {
  ReportEmailFormat,
  ReportScheduleParameterMode,
  ScriptScheduleType,
} from "@prisma/client";

export class ReportScheduleParameterValueDto {
  @IsEnum(ReportScheduleParameterMode)
  mode!: ReportScheduleParameterMode;

  @IsOptional()
  value?: unknown;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  days?: number;
}

class ReportScheduleCronDto {
  @IsString() cron!: string;
  @IsOptional() @IsString() timezone?: string;
}

class ReportScheduleIntervalDto {
  @IsInt() @Min(60) everySeconds!: number;
}

class ReportScheduleDailyDto {
  @IsString() time!: string;
  @IsOptional() @IsString() timezone?: string;
}

class ReportScheduleWeeklyDto {
  @IsInt() @Min(0) @Max(6) weekday!: number;
  @IsString() time!: string;
  @IsOptional() @IsString() timezone?: string;
}

export class CreateReportEmailScheduleDto {
  @ApiProperty()
  @IsString()
  @MaxLength(160)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsUUID()
  reportId!: string;

  @IsEnum(ReportEmailFormat)
  format: ReportEmailFormat = ReportEmailFormat.PDF;

  @IsObject()
  parameterValues!: Record<string, ReportScheduleParameterValueDto>;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsInt({ each: true })
  recipientUserIds!: number[];

  @IsString()
  @MaxLength(300)
  subjectTemplate!: string;

  @IsString()
  @MaxLength(10000)
  bodyTemplate!: string;

  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsBoolean() notificarSucesso?: boolean;
  @IsOptional() @IsBoolean() notificarFalha?: boolean;

  @IsEnum(ScriptScheduleType)
  scheduleType!: ScriptScheduleType;

  @IsOptional() @ValidateNested() @Type(() => ReportScheduleCronDto)
  cron?: ReportScheduleCronDto;
  @IsOptional() @ValidateNested() @Type(() => ReportScheduleIntervalDto)
  interval?: ReportScheduleIntervalDto;
  @IsOptional() @ValidateNested() @Type(() => ReportScheduleDailyDto)
  dailyAt?: ReportScheduleDailyDto;
  @IsOptional() @ValidateNested() @Type(() => ReportScheduleWeeklyDto)
  weeklyAt?: ReportScheduleWeeklyDto;

  @IsOptional() @IsInt() @Min(1) @Max(5) maxAttempts?: number;
  @IsOptional() @IsInt() @Min(1) @Max(3600) retryDelaySeconds?: number;
}

export class UpdateReportEmailScheduleDto extends PartialType(
  CreateReportEmailScheduleDto,
) {}

export class PreviewReportEmailDto {
  @IsUUID() reportId!: string;
  @IsObject()
  parameterValues!: Record<string, ReportScheduleParameterValueDto>;
  @IsArray() @ArrayMinSize(1) @ArrayUnique() @IsInt({ each: true })
  recipientUserIds!: number[];
  @IsString() @MaxLength(300) subjectTemplate!: string;
  @IsString() @MaxLength(10000) bodyTemplate!: string;
  @IsOptional() @IsString() timezone?: string;
}
