import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CampaignsService } from './campaigns.service';
import { CreateCampaignDto, PreviewMessageDto } from './dto/campaign.dto';

@ApiTags('Campaigns')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('campaigns')
export class CampaignsController {
  constructor(private campaignsService: CampaignsService) {}

  @Get('templates')
  @ApiOperation({ summary: 'Get default message templates and placeholders' })
  templates() {
    return this.campaignsService.getTemplates();
  }

  @Post('preview')
  @ApiOperation({ summary: 'Preview personalized message for one customer' })
  preview(@Body() dto: PreviewMessageDto) {
    return this.campaignsService.preview(dto);
  }

  @Post()
  @ApiOperation({
    summary:
      'Create and send a WhatsApp campaign (payment reminder / live price / custom)',
  })
  create(
    @Body() dto: CreateCampaignDto,
    @Req() req: { user: { userId: string } },
  ) {
    return this.campaignsService.createAndSend(dto, req.user.userId);
  }

  @Get()
  @ApiOperation({ summary: 'List campaigns' })
  findAll() {
    return this.campaignsService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get campaign details and delivery results' })
  findOne(@Param('id') id: string) {
    return this.campaignsService.findOne(id);
  }
}
