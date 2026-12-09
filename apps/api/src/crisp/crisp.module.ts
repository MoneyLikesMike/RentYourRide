import { Global, Module } from '@nestjs/common';
import { CrispService } from './crisp.service';

@Global()
@Module({
  providers: [CrispService],
  exports: [CrispService],
})
export class CrispModule {}
