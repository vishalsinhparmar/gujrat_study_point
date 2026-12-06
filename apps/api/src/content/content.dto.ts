import {ContentKind, Locale} from '@gsp/database';
import {ApiProperty, ApiPropertyOptional} from '@nestjs/swagger';
import {Transform, Type} from 'class-transformer';
import {IsEnum, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min} from 'class-validator';

const slugPattern = /^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u;

export class DetailParams {
  @ApiProperty({enum: Locale})
  @IsEnum(Locale)
  locale!: Locale;

  @ApiProperty({enum: ContentKind})
  @IsEnum(ContentKind)
  kind!: ContentKind;

  @ApiProperty()
  @IsString()
  @MaxLength(160)
  @Matches(slugPattern)
  slug!: string;
}

export class LocaleParams {
  @ApiProperty({enum: Locale})
  @IsEnum(Locale)
  locale!: Locale;
}

const orders = {newest: 'newest', oldest: 'oldest'} as const;

export class ListQuery {
  @ApiPropertyOptional({enum: ContentKind})
  @IsOptional()
  @IsEnum(ContentKind)
  kind?: ContentKind;

  @ApiPropertyOptional({maxLength: 120})
  @IsOptional()
  @Transform(({value}) => typeof value === 'string' ? value.trim().normalize('NFC') : value)
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  @Matches(slugPattern)
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  @Matches(slugPattern)
  tag?: string;

  @ApiPropertyOptional({minimum: 1, maximum: 1000, default: 1})
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page = 1;

  @ApiPropertyOptional({minimum: 1, maximum: 50, default: 12})
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 12;

  @ApiPropertyOptional({enum: orders, default: orders.newest})
  @IsEnum(orders)
  order: keyof typeof orders = 'newest';
}
