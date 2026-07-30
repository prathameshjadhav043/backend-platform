import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { ApiResponse } from '../interfaces/api-response.interface';

export class ApiResponseDto<T = unknown> implements ApiResponse<T> {
  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ example: 'Success' })
  message!: string;

  @ApiPropertyOptional({ nullable: true })
  data!: T | null;

  @ApiPropertyOptional({
    nullable: true,
    isArray: true,
    example: null,
  })
  errors!: unknown[] | null;

  @ApiProperty({ example: '2026-07-30T17:00:00.000Z' })
  timestamp!: string;
}

export interface CreateApiResponseOptions<T> {
  success?: boolean;
  message?: string;
  data?: T | null;
  errors?: unknown[] | null;
}

export function createApiResponse<T = unknown>(
  options: CreateApiResponseOptions<T> = {},
): ApiResponse<T> {
  const errors = options.errors ?? null;
  const hasErrors = Array.isArray(errors) && errors.length > 0;

  return {
    success: options.success ?? !hasErrors,
    message: options.message ?? (hasErrors ? 'Error' : 'Success'),
    data: (options.data ?? null) as T | null,
    errors,
    timestamp: new Date().toISOString(),
  };
}
