import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export enum SortOrder {
  ASC = 'ASC',
  DESC = 'DESC',
}

export class PageOptionsDto {
  @ApiPropertyOptional({ enum: SortOrder, default: SortOrder.ASC })
  @IsEnum(SortOrder)
  @IsOptional()
  readonly order: SortOrder = SortOrder.ASC;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  readonly page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 10 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  @IsOptional()
  readonly take = 10;

  get skip(): number {
    return (this.page - 1) * this.take;
  }
}

export class PageMetaDto {
  readonly page: number;
  readonly take: number;
  readonly itemCount: number;
  readonly pageCount: number;

  constructor(pageOptions: PageOptionsDto, itemCount: number) {
    this.page = pageOptions.page;
    this.take = pageOptions.take;
    this.itemCount = itemCount;
    this.pageCount = Math.ceil(itemCount / pageOptions.take) || 0;
  }
}

export class PaginatedDto<T> {
  readonly data: T[];
  readonly meta: PageMetaDto;

  constructor(data: T[], meta: PageMetaDto) {
    this.data = data;
    this.meta = meta;
  }
}

export class AdminUsersPageOptionsDto extends PageOptionsDto {
  @ApiPropertyOptional({ enum: ['createdAt', 'fullName', 'email'] })
  @IsOptional()
  @IsString()
  readonly field: 'createdAt' | 'fullName' | 'email' = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly query?: string;

  /** When true, only members whose email domain is a known typo (e.g. gmil.com). */
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  readonly emailTypo?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  readonly host?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  readonly guest?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  readonly verified?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  readonly blocked?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  readonly deletion?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  readonly test?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly signupFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly signupTo?: string;
}

export class AdminBookingsPageOptionsDto extends PageOptionsDto {
  @ApiPropertyOptional({
    enum: ['requestTime', 'requestStart', 'requestEnd', 'hostName', 'guestName'],
  })
  @IsOptional()
  @IsString()
  readonly field?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly query?: string;
}

export class AdminListingsPageOptionsDto extends PageOptionsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly query?: string;

  @ApiPropertyOptional({ enum: ['draft', 'listed', 'snoozed', 'unpublished'] })
  @IsOptional()
  @IsIn(['draft', 'listed', 'snoozed', 'unpublished'])
  readonly status?: 'draft' | 'listed' | 'snoozed' | 'unpublished';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly vehicleType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  readonly instantBook?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  readonly smartPricing?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly hostId?: string;
}

export class AdminPayoutsPageOptionsDto extends PageOptionsDto {
  /** scheduled | sent | in_bank | failed | flagged */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly status?: string;
}

export class AdminLicencesQueueOptionsDto extends PageOptionsDto {
  /** needs_action | in_review | not_finished | declined | expiring | stuck */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly group?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly query?: string;
}

export class AdminLicensesPageOptionsDto extends PageOptionsDto {
  @ApiPropertyOptional({ enum: ['fullName'] })
  @IsOptional()
  @IsString()
  readonly field: 'fullName' = 'fullName';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly query?: string;
}

export class AdminAuditPageOptionsDto extends PageOptionsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly targetId?: string;
}

export class AdminBookingsListOptionsDto extends PageOptionsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly hostId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly guestId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  readonly hasReport?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly payout?: string;

  /** returns_overdue | awaiting_inspection | licences_stuck */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly attention?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly sort?: string;
}
