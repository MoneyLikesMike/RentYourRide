import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, Length, MinLength, IsEmail, IsOptional, IsIn, Equals } from 'class-validator';
import { AuthService } from './auth.service';
import { clientIpFromRequest } from './phone-otp-policy';
import { albClientIp } from '../common/ip-rate-limiter';
import { AUTH_LIMITS, RateLimit, RateLimitGuard } from '../common/rate-limit.guard';

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsString()
  @MinLength(1)
  firstName: string;

  @IsString()
  @MinLength(1)
  lastName: string;

  @Equals(true, {
    message: 'Accept the Terms of Service and Privacy Policy to create an account',
  })
  acceptedTerms: boolean;

  @IsString()
  @IsOptional()
  referralCode?: string;
}

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;
}

export class RefreshDto {
  @IsString()
  refreshToken: string;
}

export class ForgotDto {
  @IsEmail()
  email: string;
}

export class ChangeEmailDto {
  @IsEmail()
  email: string;
}

export class ResetDto {
  @IsString()
  token: string;

  @IsString()
  @MinLength(8)
  newPassword: string;
}

export class StartPhoneVerificationDto {
  @IsString()
  phoneNumber: string;

  @IsOptional()
  @IsIn(['sms', 'call'])
  channel?: 'sms' | 'call';
}

export class FinishPhoneVerificationDto {
  @IsString()
  @Length(6, 6)
  code: string;
}

export class GoogleLoginDto {
  @IsString()
  idToken: string;

  @IsString()
  @IsOptional()
  firstName?: string;

  @IsString()
  @IsOptional()
  lastName?: string;

  @IsString()
  @IsOptional()
  referralCode?: string;
}

export class AppleLoginDto {
  @IsString()
  identityToken: string;

  @IsString()
  @IsOptional()
  firstName?: string;

  @IsString()
  @IsOptional()
  lastName?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  referralCode?: string;
}

@ApiTags('auth')
@UseGuards(RateLimitGuard)
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  async register(@Body() body: RegisterDto) {
    return this.auth.register(body);
  }

  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @Post('accept-terms')
  @HttpCode(200)
  async acceptTerms(@Req() req) {
    return this.auth.acceptTerms(req.user.id);
  }

  @RateLimit(AUTH_LIMITS.login)
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginDto) {
    return this.auth.login(body.email, body.password);
  }

  /** Bedev only. One-tap sign-in for qa-* accounts. Production 404s. */
  @Post('qa-login')
  @HttpCode(200)
  async qaLogin(@Body() body: { email?: string }) {
    return this.auth.qaLogin(String(body?.email || ''));
  }

  @RateLimit(AUTH_LIMITS.adminLogin)
  @Post('admin/login')
  @HttpCode(200)
  async adminLogin(@Req() req, @Body() body: LoginDto) {
    return this.auth.adminLogin(body.email, body.password, albClientIp(req));
  }

  @Post('google')
  @HttpCode(200)
  async googleLogin(@Body() body: GoogleLoginDto) {
    return this.auth.loginWithGoogle(body);
  }

  @Post('apple')
  @HttpCode(200)
  async appleLogin(@Body() body: AppleLoginDto) {
    return this.auth.loginWithApple(body);
  }

  @RateLimit(AUTH_LIMITS.refresh)
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() body: RefreshDto) {
    return this.auth.refresh(body.refreshToken);
  }

  @RateLimit(AUTH_LIMITS.forgot)
  @Post('password/forgot')
  @HttpCode(200)
  async forgot(@Body() body: ForgotDto) {
    return this.auth.forgotPassword(body.email);
  }

  @RateLimit(AUTH_LIMITS.reset)
  @Post('password/reset')
  @HttpCode(200)
  async reset(@Body() body: ResetDto) {
    return this.auth.resetPassword(body.token, body.newPassword);
  }

  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @Post('start-phone-verification')
  async startPhoneVerification(@Req() req, @Body() body: StartPhoneVerificationDto) {
    return this.auth.startPhoneVerification(
      req.user.id,
      body.phoneNumber,
      clientIpFromRequest(req),
      body.channel === 'call' ? 'call' : 'sms',
    );
  }

  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @RateLimit(AUTH_LIMITS.verifyCode)
  @Post('finish-phone-verification')
  @HttpCode(200)
  async finishPhoneVerification(@Req() req, @Body() body: FinishPhoneVerificationDto) {
    return this.auth.finishPhoneVerification(req.user.id, body.code);
  }

  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @Post('start-email-verification')
  @HttpCode(200)
  async startEmailVerification(@Req() req) {
    return this.auth.startEmailVerification(req.user.id);
  }

  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @RateLimit(AUTH_LIMITS.verifyCode)
  @Post('finish-email-verification')
  @HttpCode(200)
  async finishEmailVerification(
    @Req() req,
    @Body() body: FinishPhoneVerificationDto,
  ) {
    return this.auth.finishEmailVerification(req.user.id, body.code);
  }

  @RateLimit(AUTH_LIMITS.tokenLink)
  @Post('verify-email')
  @HttpCode(200)
  async verifyEmail(@Body() body: { token: string }) {
    return this.auth.verifyEmail(body.token);
  }

  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @Post('change-email')
  @HttpCode(200)
  async startEmailChange(@Req() req, @Body() body: ChangeEmailDto) {
    return this.auth.startEmailChange(req.user.id, body.email);
  }

  @RateLimit(AUTH_LIMITS.tokenLink)
  @Post('confirm-email-change')
  @HttpCode(200)
  async confirmEmailChange(@Body() body: { token: string }) {
    return this.auth.confirmEmailChange(body.token);
  }
}
