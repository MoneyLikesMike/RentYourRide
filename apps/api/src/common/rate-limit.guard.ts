import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { albClientIp, IpRateLimiter } from './ip-rate-limiter';

export type RateRule = { max: number; windowMs: number };

export type RateLimitOptions = {
  /** Unique name per route; counters are kept per name. */
  name: string;
  /** Per client IP. */
  ip: RateRule;
  /** Per lower-cased `body.email`, so one account cannot be hammered from many IPs. */
  email?: RateRule;
  message?: string;
};

export const RATE_LIMIT_KEY = 'ryr:rate-limit';

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

const MIN = 60 * 1000;
export const AUTH_LIMITS = {
  // IP limits are generous because carrier NAT puts many real users behind one
  // address; the per-email limits and the 5-try code lock do the tight work.
  login: { name: 'auth-login', ip: { max: 60, windowMs: 15 * MIN }, email: { max: 10, windowMs: 15 * MIN } },
  adminLogin: { name: 'auth-admin-login', ip: { max: 20, windowMs: 15 * MIN }, email: { max: 5, windowMs: 15 * MIN } },
  forgot: { name: 'auth-forgot', ip: { max: 20, windowMs: 15 * MIN }, email: { max: 3, windowMs: 15 * MIN } },
  reset: { name: 'auth-reset', ip: { max: 20, windowMs: 15 * MIN } },
  verifyCode: { name: 'auth-verify-code', ip: { max: 60, windowMs: 15 * MIN } },
  tokenLink: { name: 'auth-token-link', ip: { max: 40, windowMs: 15 * MIN } },
  refresh: { name: 'auth-refresh', ip: { max: 300, windowMs: 15 * MIN } },
} as const;

/**
 * In-memory limiter guard (single API instance, same model as the phone OTP
 * limiter). Uses the ALB-appended client IP so a forged X-Forwarded-For cannot
 * dodge it.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly limiters = new Map<string, IpRateLimiter>();

  constructor(private readonly reflector: Reflector) {}

  private limiter(key: string, rule: RateRule, message?: string): IpRateLimiter {
    let found = this.limiters.get(key);
    if (!found) {
      found = new IpRateLimiter(rule.max, rule.windowMs, message);
      this.limiters.set(key, found);
    }
    return found;
  }

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.get<RateLimitOptions | undefined>(
      RATE_LIMIT_KEY,
      context.getHandler(),
    );
    if (!options) return true;
    const req = context.switchToHttp().getRequest();
    const message = options.message || 'Too many attempts. Please wait a few minutes and try again.';

    this.limiter(`${options.name}:ip`, options.ip, message).hit(albClientIp(req));

    if (options.email) {
      const raw = req.body?.email;
      const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
      if (email) {
        this.limiter(`${options.name}:email`, options.email, message).hit(email.slice(0, 320));
      }
    }
    return true;
  }
}
