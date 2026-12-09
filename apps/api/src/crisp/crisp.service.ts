import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * B12 groundwork: server-side Crisp REST credentials.
 * Never log token values — only whether they are present.
 */
@Injectable()
export class CrispService implements OnModuleInit {
  private readonly logger = new Logger(CrispService.name);

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    this.logger.log(this.isConfigured() ? 'Crisp: configured' : 'Crisp: not configured');
  }

  isConfigured(): boolean {
    return !!(this.websiteId() && this.tokenId() && this.tokenKey());
  }

  websiteId(): string | null {
    const value = this.config.get<string>('CRISP_WEBSITE_ID')?.trim();
    return value || null;
  }

  /** Token identifier — for Authorization Basic only; never log. */
  tokenId(): string | null {
    const value = this.config.get<string>('CRISP_TOKEN_ID')?.trim();
    return value || null;
  }

  /** Token key — for Authorization Basic only; never log. */
  tokenKey(): string | null {
    const value = this.config.get<string>('CRISP_TOKEN_KEY')?.trim();
    return value || null;
  }
}
