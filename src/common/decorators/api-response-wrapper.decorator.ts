import { applyDecorators, Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiOkResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { ApiResponseDto } from '../dto/api-response.dto';

export interface ApiWrappedResponseOptions {
  isArray?: boolean;
  description?: string;
  message?: string;
}

/**
 * Documents a successful response wrapped in the standard ApiResponse shape.
 */
export function ApiWrappedResponse<TModel extends Type<unknown>>(
  model: TModel,
  options: ApiWrappedResponseOptions = {},
) {
  const dataSchema = options.isArray
    ? {
        type: 'array' as const,
        items: { $ref: getSchemaPath(model) },
      }
    : { $ref: getSchemaPath(model) };

  return applyDecorators(
    ApiExtraModels(ApiResponseDto, model),
    ApiOkResponse({
      description: options.description ?? 'Successful response',
      schema: {
        allOf: [
          { $ref: getSchemaPath(ApiResponseDto) },
          {
            properties: {
              success: { type: 'boolean', example: true },
              message: {
                type: 'string',
                example: options.message ?? 'Success',
              },
              data: dataSchema,
              errors: { nullable: true, example: null },
              timestamp: {
                type: 'string',
                format: 'date-time',
                example: '2026-07-30T17:00:00.000Z',
              },
            },
          },
        ],
      },
    }),
  );
}
