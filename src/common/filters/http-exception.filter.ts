import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import {
  PrismaClientKnownRequestError,
  PrismaClientValidationError,
} from '@prisma/client/runtime/library';
import type { Request, Response } from 'express';
import { createApiResponse } from '../dto/api-response.dto';
import type { ApiResponse } from '../interfaces/api-response.interface';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { status, message, errors } = this.normalizeException(exception);

    if (Number(status) >= 500) {
      this.logger.error(
        `${request.method} ${request.url} → ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.logger.warn(
        `${request.method} ${request.url} → ${status}: ${message}`,
      );
    }

    const body: ApiResponse = createApiResponse({
      success: false,
      message,
      data: null,
      errors,
    });

    response.status(status).json(body);
  }

  private normalizeException(exception: unknown): {
    status: number;
    message: string;
    errors: unknown[] | null;
  } {
    if (exception instanceof HttpException) {
      return this.fromHttpException(exception);
    }

    if (exception instanceof PrismaClientKnownRequestError) {
      return this.fromPrismaError(exception);
    }

    if (exception instanceof PrismaClientValidationError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Database validation error',
        errors: [exception.message],
      };
    }

    if (exception instanceof Error) {
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        message:
          process.env.NODE_ENV === 'production'
            ? 'Internal server error'
            : exception.message,
        errors:
          process.env.NODE_ENV === 'production' ? null : [exception.message],
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      errors: null,
    };
  }

  private fromHttpException(exception: HttpException): {
    status: number;
    message: string;
    errors: unknown[] | null;
  } {
    const status = exception.getStatus();
    const exceptionResponse = exception.getResponse();

    if (typeof exceptionResponse === 'string') {
      return { status, message: exceptionResponse, errors: null };
    }

    if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const payload = exceptionResponse as Record<string, unknown>;
      const messageValue = payload.message;
      const errorValue = payload.error;

      // class-validator / ValidationPipe shape: { message: string[], error: 'Bad Request' }
      if (Array.isArray(messageValue)) {
        return {
          status,
          message: 'Validation failed',
          errors: messageValue,
        };
      }

      if (Array.isArray(payload.errors)) {
        return {
          status,
          message:
            typeof messageValue === 'string' ? messageValue : exception.message,
          errors: payload.errors,
        };
      }

      const message =
        typeof messageValue === 'string'
          ? messageValue
          : typeof errorValue === 'string'
            ? errorValue
            : exception.message;

      return { status, message, errors: null };
    }

    return { status, message: exception.message, errors: null };
  }

  private fromPrismaError(exception: PrismaClientKnownRequestError): {
    status: number;
    message: string;
    errors: unknown[] | null;
  } {
    switch (exception.code) {
      case 'P2002': {
        const rawTarget = exception.meta?.target;
        const target = Array.isArray(rawTarget)
          ? rawTarget.map(String).join(', ')
          : typeof rawTarget === 'string'
            ? rawTarget
            : 'field';
        return {
          status: HttpStatus.CONFLICT,
          message: `Unique constraint failed on: ${target}`,
          errors: [{ code: exception.code, target }],
        };
      }
      case 'P2025':
        return {
          status: HttpStatus.NOT_FOUND,
          message: 'Record not found',
          errors: [{ code: exception.code }],
        };
      case 'P2003':
        return {
          status: HttpStatus.BAD_REQUEST,
          message: 'Related record not found (foreign key constraint)',
          errors: [{ code: exception.code }],
        };
      default:
        return {
          status: HttpStatus.BAD_REQUEST,
          message: 'Database request failed',
          errors: [{ code: exception.code, meta: exception.meta }],
        };
    }
  }
}
