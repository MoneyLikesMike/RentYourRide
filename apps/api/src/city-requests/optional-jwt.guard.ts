import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/** Reads a bearer token when one is sent. Guests continue with no user. */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<{ headers?: { authorization?: string } }>();
    if (!req.headers?.authorization) return true;
    return super.canActivate(context);
  }

  handleRequest<T>(err: unknown, user: T) {
    if (err || !user) return null;
    return user;
  }
}
