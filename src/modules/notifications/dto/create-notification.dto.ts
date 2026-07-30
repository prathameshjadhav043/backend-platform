import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  NotificationChannel,
  NotificationScheduleType,
} from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateNotificationDto {
  @ApiProperty({ example: 'Welcome' })
  @IsString()
  @MaxLength(200)
  title!: string;

  @ApiProperty({ example: 'Thanks for joining us.' })
  @IsString()
  @MaxLength(4000)
  body!: string;

  @ApiProperty({ enum: NotificationChannel })
  @IsEnum(NotificationChannel)
  channel!: NotificationChannel;

  @ApiPropertyOptional({ description: 'Target user ID' })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiProperty({
    enum: NotificationScheduleType,
    default: NotificationScheduleType.IMMEDIATE,
  })
  @IsEnum(NotificationScheduleType)
  scheduleType!: NotificationScheduleType;

  @ApiPropertyOptional({
    description: 'Required when scheduleType is DELAYED',
    example: '2026-08-01T10:00:00.000Z',
  })
  @ValidateIf(
    (o: CreateNotificationDto) =>
      o.scheduleType === NotificationScheduleType.DELAYED,
  )
  @IsDateString()
  scheduledAt?: string;

  @ApiPropertyOptional({
    description: 'Required when scheduleType is RECURRING',
    example: '0 9 * * *',
  })
  @ValidateIf(
    (o: CreateNotificationDto) =>
      o.scheduleType === NotificationScheduleType.RECURRING,
  )
  @IsString()
  cronExpr?: string;

  @ApiPropertyOptional({
    description: 'Arbitrary payload delivered with the notification',
    type: 'object',
    additionalProperties: true,
  })
  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;
}
