import { Injectable } from '@nestjs/common';
import { CampaignsService } from '../campaigns/campaigns.service';
import { CustomersService } from '../customers/customers.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';

@Injectable()
export class DashboardService {
  constructor(
    private customersService: CustomersService,
    private campaignsService: CampaignsService,
    private whatsappService: WhatsappService,
  ) {}

  async getStats() {
    const [customers, outstanding, campaigns, messageTotals, recent, whatsapp] =
      await Promise.all([
        this.customersService.countAll(),
        this.customersService.totalOutstanding(),
        this.campaignsService.countAll(),
        this.campaignsService.totals(),
        this.campaignsService.recent(5),
        Promise.resolve(this.whatsappService.getConfigStatus()),
      ]);

    return {
      company: 'Diil TMT',
      location: 'Hyderabad',
      customers,
      totalOutstanding: outstanding,
      campaigns,
      messagesSent: messageTotals.messagesSent,
      messagesFailed: messageTotals.messagesFailed,
      recentCampaigns: recent,
      whatsapp,
    };
  }
}
