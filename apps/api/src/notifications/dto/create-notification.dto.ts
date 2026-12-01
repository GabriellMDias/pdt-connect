import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, IsInt } from 'class-validator';
import { notificationDataSchema } from '../notification-data.schema';

export class CreateNotificationDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiProperty()
  @IsString()
  message: string;

  @ApiProperty({ ...notificationDataSchema, required: false })
  @IsOptional()
  data?: Record<string, any>;

  @ApiProperty({ type: 'array', items: { type: 'integer' }, description: 'IDs dos destinatários; array vazio é aceito e duplicados chegam à restrição única do banco.' })
  @IsArray()
  @IsInt({ each: true })
  userIds: number[];
}
