import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';
import { CampaignType } from '../schemas/campaign.schema';

export class CreateCampaignDto {
  @ApiProperty({ example: 'March Payment Reminder' })
  @IsString()
  @MinLength(2)
  title: string;

  @ApiProperty({ enum: CampaignType })
  @IsEnum(CampaignType)
  type: CampaignType;

  @ApiProperty({
    example:
      'Hii {customerName}, your payment is still pending. Please complete it by day {dueDay}-({outstandingAmount}). The next dispatch will not be processed until payment is received.',
  })
  @IsString()
  @MinLength(5)
  messageTemplate: string;

  @ApiPropertyOptional({ example: 48500, description: 'Live price per MT (for live_price campaigns)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  livePricePerMt?: number;

  @ApiProperty({
    type: [String],
    example: ['65f1a2b3c4d5e6f7a8b9c0d1'],
    description: 'Customer IDs to send to',
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  customerIds: string[];
}

export class PreviewMessageDto {
  @ApiProperty({ enum: CampaignType })
  @IsEnum(CampaignType)
  type: CampaignType;

  @ApiProperty()
  @IsString()
  messageTemplate: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  livePricePerMt?: number;

  @ApiProperty({ example: '65f1a2b3c4d5e6f7a8b9c0d1' })
  @IsString()
  customerId: string;
}

export const DEFAULT_PAYMENT_TEMPLATE =
  'Hii {customerName}, your payment is still pending. Please complete it by day {dueDay}-({outstandingAmount}). The next dispatch will not be processed until payment is received.';

/** Default utility payment template name on Meta (override with WHATSAPP_TEMPLATE_PAYMENT_UTILITY). */
export const UTILITY_PAYMENT_TEMPLATE_NAME = 'diiltmtpaymentdue';

export const UTILITY_PAYMENT_TEMPLATE =
  'Hello {customerName}, your Diil TMT payment is still pending. Please complete it by {dueDay}. Pending amount: INR {outstandingAmount}. The next dispatch will be processed only after this payment is received.';

export const DEFAULT_LIVE_PRICE_TEMPLATE =
  'Dear {customerName}, Diil TMT live steel price update from Hyderabad: ₹{livePricePerMt} per MT. Contact us for bulk orders and dispatch.';

export const DEFAULT_CUSTOM_TEMPLATE =
  'Dear {customerName}, your custom update goes here.\nThank you for your business with Diil TMT.';
