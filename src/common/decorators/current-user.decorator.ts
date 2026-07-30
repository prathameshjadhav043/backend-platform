import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface AuthUser {
  id: string;
  email?: string | null;
  roles?: string[];
  permissions?: string[];
  [key: string]: unknown;
}

/**
 * Injects the authenticated user (or a single property) from the request.
 *
 * @example
 *   handler(@CurrentUser() user: AuthUser) {}
 *   handler(@CurrentUser('id') userId: string) {}
 */
export const CurrentUser = createParamDecorator(
  (data: keyof AuthUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;

    if (!user) {
      return undefined;
    }

    return data ? user[data] : user;
  },
);
