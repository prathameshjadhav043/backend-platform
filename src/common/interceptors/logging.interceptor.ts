import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<{ method?: string; url?: string }>();
    const method = request.method ?? 'UNKNOWN';
    const url = request.url ?? '';
    const startedAt = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const response = http.getResponse<{ statusCode?: number }>();
          const statusCode = response.statusCode ?? 200;
          const durationMs = Date.now() - startedAt;
          this.logger.log(
            `${method} ${url} ${statusCode} +${durationMs}ms`,
          );
        },
        error: (error: unknown) => {
          const durationMs = Date.now() - startedAt;
          const status =
            typeof error === 'object' &&
            error !== null &&
            'status' in error &&
            typeof (error as { status: unknown }).status === 'number'
              ? (error as { status: number }).status
              : 500;
          this.logger.warn(
            `${method} ${url} ${status} +${durationMs}ms`,
          );
        },
      }),
    );
  }
}
