import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CustomersService } from '../customers/customers.service';
import { CustomerDocument } from '../customers/schemas/customer.schema';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import {
  CreateCampaignDto,
  DEFAULT_CUSTOM_TEMPLATE,
  DEFAULT_LIVE_PRICE_TEMPLATE,
  DEFAULT_PAYMENT_TEMPLATE,
  PreviewMessageDto,
  UTILITY_PAYMENT_TEMPLATE,
} from './dto/campaign.dto';
import {
  Campaign,
  CampaignDocument,
  CampaignStatus,
  CampaignType,
} from './schemas/campaign.schema';

@Injectable()
export class CampaignsService {
  constructor(
    @InjectModel(Campaign.name) private campaignModel: Model<CampaignDocument>,
    private customersService: CustomersService,
    private whatsappService: WhatsappService,
  ) {}

  async getTemplates() {
    const payment = await this.outgoingTemplate(CampaignType.PAYMENT_REMINDER);
    const utility = payment.category === 'UTILITY';
    const utilityName = this.whatsappService.utilityPaymentTemplateName();
    const utilityMeta = (await this.whatsappService.findTemplate(utilityName)) as
      | { status?: string; category?: string; language?: string }
      | null;

    let paymentNotice = utility
      ? 'Customers receive this payment reminder directly. They do not need to message the business number first.'
      : 'This payment template is still a WhatsApp marketing template. Customers receive it only after they message the business number (for example Hi).';

    if (!utility && utilityMeta?.status) {
      const status = String(utilityMeta.status).toUpperCase();
      if (status === 'PENDING') {
        paymentNotice += ` Utility template "${utilityName}" is pending Meta approval; until then marketing template "${payment.name}" is used.`;
      }
    }

    return {
      payment_reminder: utility
        ? UTILITY_PAYMENT_TEMPLATE
        : DEFAULT_PAYMENT_TEMPLATE,
      live_price: DEFAULT_LIVE_PRICE_TEMPLATE,
      custom: DEFAULT_CUSTOM_TEMPLATE,
      placeholders: [
        '{customerName}',
        '{dueDay}',
        '{outstandingAmount}',
        '{livePricePerMt}',
        '{customMessage}',
      ],
      paymentUtility: {
        name: utilityName,
        status: utilityMeta?.status || 'NOT_FOUND',
        category: utilityMeta?.category,
        language: utilityMeta?.language,
        inUse: utility,
        marketingFallback: this.whatsappService.templateNameForCampaign(
          'payment_reminder',
        ),
      },
      notices: {
        payment_reminder: paymentNotice,
        live_price:
          'This is a WhatsApp marketing template. Customers receive the price only after they have messaged the business number once.',
        custom:
          'This is a WhatsApp marketing template. Customers receive it only after they have messaged the business number once.',
      },
    };
  }

  renderMessage(
    template: string,
    customer: CustomerDocument,
    extras?: { livePricePerMt?: number; customMessage?: string },
  ): string {
    const outstanding = Number(customer.outstandingAmount || 0).toLocaleString(
      'en-IN',
    );
    return template
      .replace(/\{customerName\}/g, customer.name)
      .replace(/\{dueDay\}/g, customer.dueDay || 'the due date')
      .replace(/\{outstandingAmount\}/g, outstanding)
      .replace(
        /\{livePricePerMt\}/g,
        extras?.livePricePerMt != null
          ? Number(extras.livePricePerMt).toLocaleString('en-IN')
          : '',
      )
      .replace(/\{customMessage\}/g, extras?.customMessage || '');
  }

  async preview(dto: PreviewMessageDto) {
    const customer = await this.customersService.findOne(dto.customerId);
    if (dto.type === CampaignType.LIVE_PRICE && dto.livePricePerMt == null) {
      throw new BadRequestException('livePricePerMt is required for live price campaigns');
    }
    const message = this.renderMessage(dto.messageTemplate, customer, {
      livePricePerMt: dto.livePricePerMt,
    });
    return {
      customer: {
        id: customer._id,
        name: customer.name,
        whatsappNumber: customer.whatsappNumber,
      },
      message,
    };
  }

  async createAndSend(dto: CreateCampaignDto, userId?: string) {
    if (dto.type === CampaignType.LIVE_PRICE && dto.livePricePerMt == null) {
      throw new BadRequestException(
        'livePricePerMt is required for live price campaigns',
      );
    }

    const requestedIds = [...new Set(dto.customerIds.map((id) => String(id)))];
    const customers = await this.customersService.findByIds(requestedIds);
    if (!customers.length) {
      throw new BadRequestException('No valid customers selected');
    }

    const foundIds = new Set(customers.map((c) => String(c._id)));
    const missingIds = requestedIds.filter((id) => !foundIds.has(id));

    const campaign = await this.campaignModel.create({
      title: dto.title,
      type: dto.type,
      messageTemplate: dto.messageTemplate,
      livePricePerMt: dto.livePricePerMt,
      customerIds: customers.map((c) => c._id),
      status: CampaignStatus.SENDING,
      createdBy: userId ? new Types.ObjectId(userId) : undefined,
    });

    const outgoing = await this.outgoingTemplate(dto.type);
    const sender =
      this.whatsappService.getConfigStatus().senderDisplay ||
      'the business number';

    const results = [];
    let sentCount = 0;
    let failedCount = 0;

    for (const id of missingIds) {
      failedCount += 1;
      results.push({
        customerName: 'Unknown customer',
        whatsappNumber: id,
        message: '',
        success: false,
        error: `Customer id ${id} was selected but not found`,
      });
    }

    for (let i = 0; i < customers.length; i += 1) {
      const customer = customers[i];

      if (customer.isActive === false) {
        failedCount += 1;
        results.push({
          customerId: customer._id,
          customerName: customer.name,
          whatsappNumber: customer.whatsappNumber,
          message: '',
          success: false,
          error: 'Customer is inactive — message not sent',
        });
        continue;
      }

      const message = this.renderMessage(dto.messageTemplate, customer, {
        livePricePerMt: dto.livePricePerMt,
      });

      const sendResult = await this.sendToCustomer(
        dto,
        customer,
        message,
        outgoing.name,
        outgoing.language,
      );

      if (sendResult.success) {
        sentCount += 1;
      } else {
        failedCount += 1;
      }

      results.push({
        customerId: customer._id,
        customerName: customer.name,
        whatsappNumber: sendResult.to || customer.whatsappNumber,
        message,
        success: sendResult.success,
        messageId: sendResult.messageId,
        error: sendResult.error,
      });

      // Avoid Meta burst throttling when sending to many recipients
      if (i < customers.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    }

    campaign.results = results;
    campaign.sentCount = sentCount;
    campaign.failedCount = failedCount;
    campaign.deliveryNote = this.deliveryNote(
      dto.type,
      outgoing.category,
      sender,
    );
    if (sentCount === 0) {
      campaign.status = CampaignStatus.FAILED;
    } else if (failedCount > 0) {
      campaign.status = CampaignStatus.PARTIAL;
    } else {
      campaign.status = CampaignStatus.COMPLETED;
    }
    await campaign.save();

    return campaign;
  }

  /**
   * Payment reminders use the configured utility template once Meta has approved it.
   * Live price and custom stay marketing templates.
   */
  private async outgoingTemplate(type: CampaignType): Promise<{
    name: string;
    category: 'UTILITY' | 'MARKETING';
    language?: string;
  }> {
    const configured = this.whatsappService.templateNameForCampaign(type);
    if (type !== CampaignType.PAYMENT_REMINDER) {
      return { name: configured, category: 'MARKETING' };
    }

    const utility = await this.whatsappService.resolveUtilityPaymentTemplate();
    if (utility) {
      return {
        name: utility.name,
        category: 'UTILITY',
        language: utility.language,
      };
    }

    return { name: configured, category: 'MARKETING' };
  }

  private deliveryNote(
    type: CampaignType,
    category: 'UTILITY' | 'MARKETING',
    sender: string,
  ): string {
    const utilityName = this.whatsappService.utilityPaymentTemplateName();
    if (category === 'UTILITY') {
      return `Payment reminder uses utility template "${utilityName}". Customers receive it on WhatsApp without messaging ${sender} first.`;
    }
    if (type === CampaignType.PAYMENT_REMINDER) {
      return `Payment reminder uses marketing template "${this.whatsappService.templateNameForCampaign('payment_reminder')}". WhatsApp may deliver only after the customer messages ${sender} (for example Hi). Approve utility template "${utilityName}" on Meta to change this.`;
    }
    return `This campaign uses a marketing template. WhatsApp delivers it only after the customer has messaged ${sender} once.`;
  }

  /**
   * Always sends an approved Meta template. Free-form text is never used.
   * Text messages only work inside the 24-hour window after a customer replies.
   */
  private async sendToCustomer(
    dto: CreateCampaignDto,
    customer: CustomerDocument,
    renderedMessage: string,
    templateName: string,
    templateLanguage?: string,
  ) {

    // Built-in Meta test template has no variables / no image header
    if (templateName.toLowerCase() === 'hello_world') {
      return this.whatsappService.sendTemplateMessage(
        customer.whatsappNumber,
        templateName,
        [],
        templateLanguage,
      );
    }

    // Keep body vars plain (no ₹ / locale commas) so they match Meta template samples
    const outstanding = String(Number(customer.outstandingAmount || 0));
    const price =
      dto.livePricePerMt != null ? String(Number(dto.livePricePerMt)) : '';

    let bodyParams: string[] = [];
    if (dto.type === CampaignType.LIVE_PRICE) {
      bodyParams = [customer.name, price];
    } else if (dto.type === CampaignType.PAYMENT_REMINDER) {
      bodyParams = [
        customer.name,
        customer.dueDay || 'the due date',
        outstanding,
      ];
    } else {
      // Meta custom body: Dear {{1}} + fixed thank-you line
      let variable = renderedMessage
        .replace(/^Dear\s+/i, '')
        .replace(/\n?Thank you for your business with Diil TMT\.?\s*$/i, '')
        .trim();
      if (!variable.toLowerCase().startsWith(customer.name.toLowerCase())) {
        variable = `${customer.name}, ${variable}`;
      }
      bodyParams = [variable || customer.name];
    }

    return this.whatsappService.sendTemplateMessage(
      customer.whatsappNumber,
      templateName,
      bodyParams,
      templateLanguage,
    );
  }

  async findAll() {
    return this.campaignModel.find().sort({ createdAt: -1 }).exec();
  }

  async findOne(id: string) {
    const campaign = await this.campaignModel.findById(id).exec();
    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }
    return campaign;
  }

  async countAll(): Promise<number> {
    return this.campaignModel.countDocuments().exec();
  }

  async recent(limit = 5) {
    return this.campaignModel.find().sort({ createdAt: -1 }).limit(limit).exec();
  }

  async totals() {
    const result = await this.campaignModel.aggregate([
      {
        $group: {
          _id: null,
          sent: { $sum: '$sentCount' },
          failed: { $sum: '$failedCount' },
        },
      },
    ]);
    return {
      messagesSent: result[0]?.sent || 0,
      messagesFailed: result[0]?.failed || 0,
    };
  }
}
