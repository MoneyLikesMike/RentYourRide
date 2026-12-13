import { Controller, Get, UseGuards } from '@nestjs/common';
import { OpsHealthService } from './ops-health.service';
import { OpsTokenGuard } from './ops-token.guard';

@Controller('ops')
@UseGuards(OpsTokenGuard)
export class OpsHealthController {
  constructor(private readonly health: OpsHealthService) {}

  /** Deep dependency check for staff / monitoring (not load-balancer probe). Needs OPS_HEALTH_TOKEN. */
  @Get('health')
  async deepHealth() {
    const snap = await this.health.runChecks();
    return snap;
  }
}
