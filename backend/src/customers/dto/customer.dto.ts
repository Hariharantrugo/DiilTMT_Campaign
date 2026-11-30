import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateCustomerDto {
  @ApiProperty({ example: 'Sri Sai Constructions' })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty({
    example: '9876543210',
    description: '10-digit Indian mobile number (country code 91 added automatically)',
  })
  @IsString()
  @Matches(/^[6-9]\d{9}$/, {
    message: 'WhatsApp number must be a valid 10-digit mobile number',
  })
  whatsappNumber: string;

  @ApiProperty({ example: 125000 })
  @IsNumber()
  @Min(0)
  outstandingAmount: number;

  @ApiPropertyOptional({ example: '15th March' })
  @IsOptional()
  @IsString()
  dueDay?: string;

  @ApiPropertyOptional({ example: 'Hyderabad dealer' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCustomerDto extends PartialType(CreateCustomerDto) {}

export class ImportCustomerRowDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  whatsappNumber: string;

  @ApiProperty()
  @IsNumber()
  outstandingAmount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dueDay?: string;
}

export class ImportCustomersDto {
  @ApiProperty({ type: [ImportCustomerRowDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ImportCustomerRowDto)
  customers: ImportCustomerRowDto[];
}
