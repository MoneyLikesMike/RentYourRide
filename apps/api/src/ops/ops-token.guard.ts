import { CanActivate, ExecutionContext, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';

type Env = Record<string, string | undefined>;

/** Pure check so it can be tested: is this request allowed to read ops data? */
export function opsTokenDecision(
  provided: string | undefined,
  env: Env = process.env,
): 'ok' | 'unauthorized' | 'disabled' {
  const expected = (env.OPS_HEALTH_TOKEN || '').trim();
  if (!expected) {
    // No token configured: open for local runs, closed in production.
    return env.NODE_ENV === 'production' ? 'disabled' : 'ok';
  }
  const given = Buffer.from((provided || '').trim());
  const want = Buffer.from(expected);
  if (given.length !== want.length) return 'unauthorized';
  return timingSafeEqual(given, want) ? 'ok' : 'unauthorized';
}

/** Staff/monitoring endpoints: `X-Ops-Token: <OPS_HEALTH_TOKEN>` or `Authorization: Bearer <token>`. */
@Injectable()
export class OpsTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header = String(req.headers?.['x-ops-token'] || '');
    const bearer = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '');
    const decision = opsTokenDecision(header || bearer);
    if (decision === 'ok') return true;
    if (decision === 'disabled') throw new NotFoundException();
    throw new UnauthorizedException();
  }
}
