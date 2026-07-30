import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { createApiResponse } from '../dto/api-response.dto';
import type { ApiResponse } from '../interfaces/api-response.interface';

function isApiResponse(value: unknown): value is ApiResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    typeof (value as { success: unknown }).success === 'boolean'
  );
}

@Injectable()
export class TransformInterceptor<T>
  implements NestInterceptor<T, ApiResponse<T>>
{
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiResponse<T>> {
    return next.handle().pipe(
      map((data) => {
        if (isApiResponse(data)) {
          return data as ApiResponse<T>;
        }

        return createApiResponse<T>({
          success: true,
          message: 'Success',
          data: (data ?? null) as T | null,
        });
      }),
    );
  }
}
