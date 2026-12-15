import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
import { text as textBody } from 'express';
import { AppModule } from './app.module';
import { getUploadsDir } from './common/uploads-path';
import { bundledTimeZoneHealth } from './bookings/booking-time';
import { isAllowedCorsOrigin, isLiveProduction, resolveJwtSecret } from './common/runtime-env';
import { uploadsSecurityMiddleware } from './common/upload-security';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  // Fail fast: production never starts without a strong signing secret.
  resolveJwtSecret(process.env.JWT_SECRET);

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });

  app.setGlobalPrefix('v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidUnknownValues: false,
    }),
  );

  // Browsers: our own sites only. The mobile app sends no Origin header.
  app.enableCors({
    origin: (origin, cb) => cb(null, isAllowedCorsOrigin(origin)),
    credentials: true,
  });

  // SNS delivers SES events as text/plain JSON; Nest's JSON parser would leave the body empty.
  app.use('/v1/webhooks/ses', textBody({ type: '*/*', limit: '2mb' }));

  // Uploads: known file types only, never sniffed or run as a page.
  app.use('/v1/uploads', uploadsSecurityMiddleware);
  app.useStaticAssets(getUploadsDir(), {
    prefix: '/v1/uploads/',
    index: false,
    dotfiles: 'deny',
  });

  if (isLiveProduction()) {
    logger.log('API docs are off on the live API.');
  } else {
    const config = new DocumentBuilder()
      .setTitle('RentYourRide API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api-docs', app, document);
  }

  const tzHealth = bundledTimeZoneHealth();
  if (!tzHealth.ok) {
    const detail = `Intl timezone data mismatch for ${tzHealth.zone}: Intl formats ${tzHealth.bundledUtcIso} as ${tzHealth.intlClock}, bundled tz data expects ${tzHealth.bundledClock} (runtime tz ${tzHealth.runtimeTz || 'unknown'})`;
    logger.error(detail);
    throw new Error(detail);
  }
  logger.log(
    `Timezone health ok (${tzHealth.zone}): Intl ${tzHealth.intlClock}, bundled ${tzHealth.bundledClock}, runtime tz ${tzHealth.runtimeTz}`,
  );

  const port = Number(process.env.PORT) || 8080;
  await app.listen(port);
}

bootstrap();
