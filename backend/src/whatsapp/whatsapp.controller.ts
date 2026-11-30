import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { IsOptional, IsString, MinLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { WhatsappService } from './whatsapp.service';

class TestSendDto {
  @ApiProperty({ example: '919842096279' })
  @IsString()
  @MinLength(10)
  to: string;

  @ApiProperty({ example: 'diil_live_price', required: false })
  @IsOptional()
  @IsString()
  templateName?: string;

  @ApiProperty({
    example: ['Prasanth', '55000'],
    required: false,
    type: [String],
  })
  @IsOptional()
  bodyParams?: string[];

  @ApiProperty({ example: 'en', required: false })
  @IsOptional()
  @IsString()
  language?: string;
}

@ApiTags('WhatsApp')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('whatsapp')
export class WhatsappController {
  constructor(private whatsappService: WhatsappService) {}

  @Get('status')
  @ApiOperation({ summary: 'Check WhatsApp credential configuration status' })
  status() {
    return this.whatsappService.getConfigStatus();
  }

  @Get('templates')
  @ApiOperation({ summary: 'List WhatsApp message templates on the WABA' })
  listTemplates() {
    return this.whatsappService.listTemplates();
  }

  @Get('phone')
  @ApiOperation({ summary: 'Lookup phone number details' })
  phone() {
    return this.whatsappService.lookupPhoneAccount();
  }

  @Get('discover')
  @ApiOperation({
    summary: 'Discover WABA ids available to the current access token',
  })
  discover() {
    return this.whatsappService.discoverAccounts();
  }

  @Post('ensure-templates')
  @ApiOperation({
    summary:
      'Create Diil campaign message templates on the WhatsApp Business Account (must be APPROVED by Meta before sending)',
  })
  ensureTemplates() {
    return this.whatsappService.ensureCampaignTemplates();
  }

  @Post('upload-header-image')
  @ApiOperation({
    summary:
      'Upload Diil TMT header image (assets/diil-tmt-header.jpg) to WhatsApp Media API',
  })
  uploadHeaderImage() {
    return this.whatsappService.uploadHeaderImage();
  }

  @Post('test-template')
  @ApiOperation({
    summary: 'Send a template (default hello_world) to verify delivery',
  })
  testTemplate(@Body() dto: TestSendDto) {
    const name = dto.templateName || 'hello_world';
    const language =
      dto.language ||
      (name.toLowerCase() === 'hello_world' ? 'en_US' : undefined);
    return this.whatsappService.sendTemplateMessage(
      dto.to,
      name,
      dto.bodyParams || [],
      language,
    );
  }
}
