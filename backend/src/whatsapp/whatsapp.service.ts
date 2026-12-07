import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import FormData from 'form-data';
import { normalizeWhatsAppNumber } from '../common/phone.util';

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  to: string;
  error?: string;
  mode?: 'text' | 'template';
}

@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(private config: ConfigService) {}

  private get version() {
    return this.config.get<string>('WHATSAPP_API_VERSION') || 'v21.0';
  }

  private get phoneId() {
    return this.config.get<string>('WHATSAPP_PHONE_NUMBER_ID');
  }

  private get wabaId() {
    return this.config.get<string>('WHATSAPP_BUSINESS_ACCOUNT_ID');
  }

  private get token() {
    return this.config.get<string>('WHATSAPP_ACCESS_TOKEN');
  }

  private get endpoint() {
    return `https://graph.facebook.com/${this.version}/${this.phoneId}/messages`;
  }

  private get defaultCountryCode() {
    return this.config.get<string>('WHATSAPP_DEFAULT_COUNTRY_CODE') || '91';
  }

  /** template = Meta-approved templates (required for cold outreach). text = free-form (24h window only). */
  get messageMode(): 'template' | 'text' {
    const mode = (this.config.get<string>('WHATSAPP_MESSAGE_MODE') || 'template')
      .toLowerCase()
      .trim();
    return mode === 'text' ? 'text' : 'template';
  }

  private get templateLanguage() {
    return this.config.get<string>('WHATSAPP_TEMPLATE_LANGUAGE') || 'en_US';
  }

  private authHeaders() {
    return {
      Authorization: `Bearer ${this.token}`,
      'Content-Type': 'application/json',
    };
  }

  private extractError(error: unknown): string {
    const err = error as {
      response?: { data?: { error?: { message?: string; error_user_msg?: string } } };
      message?: string;
    };
    return (
      err.response?.data?.error?.error_user_msg ||
      err.response?.data?.error?.message ||
      err.message ||
      'Failed to send WhatsApp message'
    );
  }

  async sendTextMessage(
    to: string,
    body: string,
  ): Promise<WhatsAppSendResult> {
    const normalizedTo = normalizeWhatsAppNumber(to, this.defaultCountryCode);

    try {
      const response = await axios.post(
        this.endpoint,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: normalizedTo,
          type: 'text',
          text: {
            preview_url: false,
            body,
          },
        },
        {
          headers: this.authHeaders(),
          timeout: 30000,
        },
      );

      const messageId = response.data?.messages?.[0]?.id;
      this.logger.log(`WhatsApp text sent to ${normalizedTo}: ${messageId}`);
      return { success: true, messageId, to: normalizedTo, mode: 'text' };
    } catch (error: unknown) {
      const message = this.extractError(error);
      this.logger.error(`WhatsApp text failed for ${normalizedTo}: ${message}`);
      return { success: false, to: normalizedTo, error: message, mode: 'text' };
    }
  }

  private cachedHeaderMediaId: string | null = null;

  private templateListCache: {
    at: number;
    result: {
      ok: boolean;
      wabaId?: string;
      phoneLookup?: unknown;
      data: Array<Record<string, unknown>>;
      error?: string;
    };
  } | null = null;

  private get templateHeaderImageLink() {
    return (
      this.config.get<string>('WHATSAPP_TEMPLATE_HEADER_IMAGE_URL') || ''
    ).trim();
  }

  private get templateHeaderImageId() {
    return (
      this.config.get<string>('WHATSAPP_TEMPLATE_HEADER_IMAGE_ID') || ''
    ).trim();
  }

  /**
   * Production often starts Node inside backend/dist, so a relative
   * assets/ path must also be checked against the backend folder.
   */
  private headerImageCandidates(configured?: string): string[] {
    const relative = configured || path.join('assets', 'diil-tmt-header.jpg');
    const candidates: string[] = [];
    const add = (candidate: string) => {
      const resolved = path.resolve(candidate);
      if (!candidates.includes(resolved)) candidates.push(resolved);
    };

    if (configured && path.isAbsolute(configured)) {
      add(configured);
    }
    add(path.resolve(process.cwd(), relative));
    add(path.resolve(process.cwd(), '..', relative));
    add(path.resolve(__dirname, '..', '..', relative));
    add(path.resolve(__dirname, '..', '..', '..', relative));
    return candidates;
  }

  private get templateHeaderImagePath() {
    const configured = (
      this.config.get<string>('WHATSAPP_TEMPLATE_HEADER_IMAGE_PATH') || ''
    ).trim();
    const candidates = this.headerImageCandidates(configured || undefined);
    return (
      candidates.find((candidate) => fs.existsSync(candidate)) || candidates[0]
    );
  }

  /**
   * Upload local Diil header image to WhatsApp Media API and return media id.
   */
  async uploadHeaderImage(filePath?: string) {
    const candidates = filePath
      ? this.headerImageCandidates(filePath)
      : this.headerImageCandidates(
          (
            this.config.get<string>('WHATSAPP_TEMPLATE_HEADER_IMAGE_PATH') || ''
          ).trim() || undefined,
        );
    const resolved = candidates.find((candidate) => fs.existsSync(candidate));

    if (!resolved) {
      return {
        ok: false,
        error: `Header image not found. Looked in: ${candidates.join(' | ')}`,
      };
    }
    if (!this.phoneId || !this.token) {
      return {
        ok: false,
        error: 'WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN required',
      };
    }

    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', 'image/jpeg');
    form.append('file', fs.createReadStream(resolved), {
      filename: path.basename(resolved),
      contentType: 'image/jpeg',
    });

    try {
      const response = await axios.post(
        `https://graph.facebook.com/${this.version}/${this.phoneId}/media`,
        form,
        {
          headers: {
            Authorization: `Bearer ${this.token}`,
            ...form.getHeaders(),
          },
          timeout: 60000,
          maxContentLength: Infinity,
          maxBodyLength: Infinity,
        },
      );

      const mediaId = response.data?.id as string | undefined;
      if (!mediaId) {
        return { ok: false, error: 'Upload succeeded but no media id returned' };
      }

      this.cachedHeaderMediaId = mediaId;
      this.logger.log(`Uploaded WhatsApp header image media id=${mediaId}`);
      return { ok: true, mediaId, path: resolved };
    } catch (error: unknown) {
      return { ok: false, error: this.extractError(error), path: resolved };
    }
  }

  /** Resolve header image id: env → cache → upload local file. */
  private async resolveHeaderImage(): Promise<{
    id?: string;
    link?: string;
    error?: string;
  }> {
    if (this.templateHeaderImageId) {
      return { id: this.templateHeaderImageId };
    }
    if (this.templateHeaderImageLink) {
      return { link: this.templateHeaderImageLink };
    }
    if (this.cachedHeaderMediaId) {
      return { id: this.cachedHeaderMediaId };
    }

    const uploaded = await this.uploadHeaderImage();
    if (uploaded.ok && uploaded.mediaId) {
      return { id: uploaded.mediaId };
    }
    return {
      error:
        uploaded.error ||
        'Set WHATSAPP_TEMPLATE_HEADER_IMAGE_URL or WHATSAPP_TEMPLATE_HEADER_IMAGE_ID',
    };
  }

  /**
   * Send an approved Meta template. Required outside the 24-hour customer-care window.
   * IMAGE header uses env media id/url, or auto-uploads assets/diil-tmt-header.jpg.
   */
  async sendTemplateMessage(
    to: string,
    templateName: string,
    bodyParams: string[] = [],
    language?: string,
  ): Promise<WhatsAppSendResult> {
    const normalizedTo = normalizeWhatsAppNumber(to, this.defaultCountryCode);
    const lang = language || this.templateLanguage;
    const isHelloWorld = templateName.toLowerCase() === 'hello_world';

    const components: Array<Record<string, unknown>> = [];

    // Attach an image header only when this approved template actually has one.
    // A body-only utility template is rejected by Meta if we send a header.
    const headerFormat = await this.headerFormatFor(templateName, lang);
    const attachImage =
      headerFormat === 'IMAGE' || (headerFormat === 'UNKNOWN' && !isHelloWorld);

    if (attachImage) {
      const header = await this.resolveHeaderImage();
      if (header.error) {
        return {
          success: false,
          to: normalizedTo,
          error: `Template header image missing: ${header.error}`,
          mode: 'template',
        };
      }
      components.push({
        type: 'header',
        parameters: [
          {
            type: 'image',
            image: header.id ? { id: header.id } : { link: header.link },
          },
        ],
      });
    }

    if (!isHelloWorld && bodyParams.length > 0) {
      components.push({
        type: 'body',
        parameters: bodyParams.map((text) => ({
          type: 'text',
          text: String(text ?? '').slice(0, 1024) || '-',
        })),
      });
    }

    const template: Record<string, unknown> = {
      name: templateName,
      language: { code: lang },
      ...(components.length ? { components } : {}),
    };

    try {
      const response = await axios.post(
        this.endpoint,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: normalizedTo,
          type: 'template',
          template,
        },
        {
          headers: this.authHeaders(),
          timeout: 30000,
        },
      );

      const messageId = response.data?.messages?.[0]?.id;
      this.logger.log(
        `WhatsApp template "${templateName}" sent to ${normalizedTo}: ${messageId}`,
      );
      return {
        success: true,
        messageId,
        to: normalizedTo,
        mode: 'template',
      };
    } catch (error: unknown) {
      const message = this.extractError(error);
      this.logger.error(
        `WhatsApp template "${templateName}" failed for ${normalizedTo}: ${message}`,
      );
      return {
        success: false,
        to: normalizedTo,
        error: message,
        mode: 'template',
      };
    }
  }

  /** Meta utility template for payment (no opt-in). Override via WHATSAPP_TEMPLATE_PAYMENT_UTILITY. */
  utilityPaymentTemplateName(): string {
    return (
      this.config.get<string>('WHATSAPP_TEMPLATE_PAYMENT_UTILITY') ||
      'diiltmtpaymentdue'
    );
  }

  private templateIsApproved(status?: string): boolean {
    const normalized = String(status || '').toUpperCase();
    return normalized === 'APPROVED' || normalized === 'ACTIVE';
  }

  /**
   * Approved utility payment template + language from Meta (e.g. en vs en_US).
   * Returns null while pending or missing.
   */
  async resolveUtilityPaymentTemplate(): Promise<{
    name: string;
    language: string;
    category: 'UTILITY';
  } | null> {
    const name = this.utilityPaymentTemplateName();
    const template = (await this.findTemplate(name)) as {
      status?: string;
      category?: string;
      language?: string;
    } | null;
    if (!template) return null;

    const category = String(template.category || '').toUpperCase();
    const status = String(template.status || '').toUpperCase();
    if (category !== 'UTILITY' || !this.templateIsApproved(status)) {
      return null;
    }

    const language = String(template.language || this.templateLanguage);
    return { name, language, category: 'UTILITY' };
  }

  templateNameForCampaign(
    type: 'payment_reminder' | 'live_price' | 'custom',
  ): string {
    if (type === 'live_price') {
      return (
        this.config.get<string>('WHATSAPP_TEMPLATE_LIVE_PRICE') ||
        'diil_live_price'
      );
    }
    if (type === 'payment_reminder') {
      return (
        this.config.get<string>('WHATSAPP_TEMPLATE_PAYMENT') ||
        'diil_payment_reminder'
      );
    }
    return (
      this.config.get<string>('WHATSAPP_TEMPLATE_CUSTOM') || 'diil_custom'
    );
  }

  async lookupPhoneAccount() {
    if (!this.phoneId || !this.token) {
      return {
        ok: false,
        error: 'WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN required',
      };
    }

    try {
      const response = await axios.get(
        `https://graph.facebook.com/${this.version}/${this.phoneId}`,
        {
          headers: this.authHeaders(),
          params: {
            fields:
              'id,display_phone_number,verified_name,code_verification_status,quality_rating,account_mode,name_status,messaging_limit_tier',
          },
          timeout: 30000,
        },
      );
      return { ok: true, data: response.data };
    } catch (error: unknown) {
      return { ok: false, error: this.extractError(error) };
    }
  }

  /**
   * Phone health_status carries the real WABA id.
   * WHATSAPP_BUSINESS_ACCOUNT_ID is sometimes set to the Business Manager id, which cannot list templates.
   */
  private async wabaIdFromPhoneHealth(): Promise<string | undefined> {
    if (!this.phoneId || !this.token) return undefined;
    try {
      const response = await axios.get(
        `https://graph.facebook.com/${this.version}/${this.phoneId}`,
        {
          headers: this.authHeaders(),
          params: { fields: 'health_status' },
          timeout: 30000,
        },
      );
      const entities = response.data?.health_status?.entities as
        | Array<{ entity_type?: string; id?: string }>
        | undefined;
      return entities?.find((entity) => entity.entity_type === 'WABA')?.id;
    } catch (error: unknown) {
      this.logger.warn(`WABA lookup failed: ${this.extractError(error)}`);
      return undefined;
    }
  }

  /** Collect candidate WABA ids. Real WABA from the phone is tried before the env id. */
  async candidateWabaIds(): Promise<{ ids: string[]; phoneLookup?: unknown; errors: string[] }> {
    const ids: string[] = [];
    const errors: string[] = [];

    const healthWaba = await this.wabaIdFromPhoneHealth();
    if (healthWaba) ids.push(healthWaba);
    if (this.wabaId && !ids.includes(this.wabaId)) ids.push(this.wabaId);

    const phone = await this.lookupPhoneAccount();
    if (phone.ok) {
      const resolved =
        (phone.data as { whatsapp_business_account?: { id?: string } | string })
          ?.whatsapp_business_account;
      const id = typeof resolved === 'string' ? resolved : resolved?.id;
      if (id && !ids.includes(id)) ids.push(id);
    } else if (phone.error) {
      errors.push(phone.error);
    }

    return { ids, phoneLookup: phone.ok ? phone.data : undefined, errors };
  }

  async listTemplates() {
    if (
      this.templateListCache &&
      Date.now() - this.templateListCache.at < 60_000
    ) {
      return this.templateListCache.result;
    }

    if (!this.token) {
      return {
        ok: false,
        error: 'WHATSAPP_ACCESS_TOKEN required',
        data: [],
      };
    }

    const { ids, phoneLookup, errors } = await this.candidateWabaIds();
    if (!ids.length) {
      return {
        ok: false,
        error: errors.join(' | ') || 'No WABA id available',
        phoneLookup,
        data: [],
      };
    }

    const attemptErrors: string[] = [...errors];
    for (const wabaId of ids) {
      try {
        const response = await axios.get(
          `https://graph.facebook.com/${this.version}/${wabaId}/message_templates`,
          {
            headers: this.authHeaders(),
            params: {
              limit: 100,
              fields: 'name,status,language,category,id,components',
            },
            timeout: 30000,
          },
        );
        const result = {
          ok: true as const,
          wabaId,
          phoneLookup,
          data: (response.data?.data || []) as Array<Record<string, unknown>>,
          error: undefined as string | undefined,
        };
        this.templateListCache = { at: Date.now(), result };
        return result;
      } catch (error: unknown) {
        attemptErrors.push(`${wabaId}: ${this.extractError(error)}`);
      }
    }

    return {
      ok: false,
      error: attemptErrors.join(' | '),
      phoneLookup,
      data: [],
    };
  }

  /** Approved template record, if Meta returned it. */
  async findTemplate(name: string, language?: string) {
    const listed = await this.listTemplates();
    if (!listed.ok) return null;
    const lang = (language || this.templateLanguage).toLowerCase();
    const rows = (listed.data || []).filter(
      (t) => String(t.name || '') === name,
    );
    return (
      rows.find((t) => String(t.language || '').toLowerCase() === lang) ||
      rows[0] ||
      null
    );
  }

  /**
   * IMAGE when the template header is an image.
   * NONE when the template exists and has no image header.
   * UNKNOWN when the template list could not be loaded.
   */
  private async headerFormatFor(
    templateName: string,
    language: string,
  ): Promise<'IMAGE' | 'NONE' | 'UNKNOWN'> {
    const listed = await this.listTemplates();
    if (!listed.ok) return 'UNKNOWN';

    const template = await this.findTemplate(templateName, language);
    if (!template) return 'UNKNOWN';

    const components = template.components as
      | Array<{ type?: string; format?: string }>
      | undefined;
    const header = (components || []).find(
      (component) => (component.type || '').toUpperCase() === 'HEADER',
    );
    if (!header) return 'NONE';
    return (header.format || '').toUpperCase() === 'IMAGE' ? 'IMAGE' : 'NONE';
  }

  /** Create required campaign templates on the WABA (idempotent-ish). */
  async ensureCampaignTemplates() {
    if (!this.token) {
      return {
        ok: false,
        error: 'WHATSAPP_ACCESS_TOKEN required',
      };
    }

    this.templateListCache = null;
    const listed = await this.listTemplates();
    const wabaId = listed.wabaId || this.wabaId;
    if (!wabaId) {
      return {
        ok: false,
        error:
          listed.error ||
          'Could not access WhatsApp Business Account. Check WHATSAPP_BUSINESS_ACCOUNT_ID and token permissions (whatsapp_business_management).',
        phoneLookup: listed.phoneLookup,
      };
    }

    const language = this.templateLanguage;
    const existing = new Set(
      (listed.data || []).map(
        (t: { name?: string; language?: string }) =>
          `${t.name}::${t.language || ''}`.toLowerCase(),
      ),
    );

    const defs = [
      {
        name: this.templateNameForCampaign('live_price'),
        category: 'MARKETING',
        body: 'Dear {{1}}, Diil TMT live steel price update from Hyderabad: INR {{2}} per MT. Contact us for bulk orders and dispatch.',
        examples: [['Prasanth', '55000']],
      },
      {
        name: this.templateNameForCampaign('payment_reminder'),
        category: 'UTILITY',
        body: 'Hii {{1}}, your payment is still pending. Please complete it by day {{2}}-({{3}}). The next dispatch will not be processed until payment is received.',
        examples: [['Prasanth', '15th March', '125000']],
      },
      {
        name: this.utilityPaymentTemplateName(),
        category: 'UTILITY',
        allowCategoryChange: false,
        body: 'Hello {{1}}, your Diil TMT payment is still pending. Please complete it by {{2}}. Pending amount: INR {{3}}. The next dispatch will be processed only after this payment is received.',
        examples: [['Hari Dealer', '10 December', '1250000']],
      },
      {
        name: this.templateNameForCampaign('custom'),
        category: 'MARKETING',
        body: 'Dear {{1}}\nThank you for your business with Diil TMT.',
        examples: [['Prasanth , we are opening the New factory']],
      },
    ];

    const results = [];
    for (const def of defs) {
      const key = `${def.name}::${language}`.toLowerCase();
      if (existing.has(key) || existing.has(`${def.name}::`.toLowerCase())) {
        const current = (listed.data || []).find(
          (t: { name?: string }) => t.name === def.name,
        );
        results.push({
          name: def.name,
          status: current?.status || 'EXISTS',
          skipped: true,
        });
        continue;
      }

      try {
        const response = await axios.post(
          `https://graph.facebook.com/${this.version}/${wabaId}/message_templates`,
          {
            name: def.name,
            language,
            category: def.category,
            ...('allowCategoryChange' in def
              ? { allow_category_change: def.allowCategoryChange }
              : {}),
            components: [
              {
                type: 'BODY',
                text: def.body,
                example: { body_text: def.examples },
              },
            ],
          },
          { headers: this.authHeaders(), timeout: 30000 },
        );
        results.push({
          name: def.name,
          status: response.data?.status || 'CREATED',
          id: response.data?.id,
        });
      } catch (error: unknown) {
        results.push({
          name: def.name,
          status: 'ERROR',
          error: this.extractError(error),
        });
      }
    }

    this.templateListCache = null;

    return {
      ok: true,
      wabaId,
      language,
      existingTemplates: listed.data,
      results,
    };
  }

  async discoverAccounts() {
    const out: Record<string, unknown> = {};
    try {
      const debug = await axios.get(
        `https://graph.facebook.com/${this.version}/debug_token`,
        {
          headers: this.authHeaders(),
          params: { input_token: this.token },
          timeout: 30000,
        },
      );
      out.debugToken = debug.data?.data;
    } catch (error: unknown) {
      out.debugTokenError = this.extractError(error);
    }

    try {
      const me = await axios.get(`https://graph.facebook.com/${this.version}/me`, {
        headers: this.authHeaders(),
        params: {
          fields:
            'id,name,owned_whatsapp_business_accounts{id,name,phone_numbers{id,display_phone_number,verified_name}}',
        },
        timeout: 30000,
      });
      out.me = me.data;
    } catch (error: unknown) {
      out.meError = this.extractError(error);
    }

    try {
      const businesses = await axios.get(
        `https://graph.facebook.com/${this.version}/me/businesses`,
        {
          headers: this.authHeaders(),
          params: {
            fields:
              'id,name,owned_whatsapp_business_accounts{id,name},client_whatsapp_business_accounts{id,name}',
          },
          timeout: 30000,
        },
      );
      out.businesses = businesses.data?.data;
    } catch (error: unknown) {
      out.businessesError = this.extractError(error);
    }

    out.phone = await this.lookupPhoneAccount();

    const systemUserId = (out.debugToken as { user_id?: string } | undefined)
      ?.user_id;
    if (systemUserId) {
      try {
        const assigned = await axios.get(
          `https://graph.facebook.com/${this.version}/${systemUserId}/assigned_whatsapp_business_accounts`,
          {
            headers: this.authHeaders(),
            params: {
              fields:
                'id,name,currency,owner_business_info,phone_numbers{id,display_phone_number,verified_name}',
            },
            timeout: 30000,
          },
        );
        out.assignedWabas = assigned.data?.data;
      } catch (error: unknown) {
        out.assignedWabasError = this.extractError(error);
      }
    }

    return out;
  }

  getConfigStatus() {
    return {
      appId: this.config.get<string>('WHATSAPP_APP_ID'),
      phoneNumberId: this.phoneId,
      businessAccountId: this.wabaId,
      senderDisplay: this.config.get<string>('WHATSAPP_SENDER_DISPLAY'),
      apiVersion: this.version,
      messageMode: this.messageMode,
      templateLanguage: this.templateLanguage,
      headerImageConfigured: Boolean(
        this.templateHeaderImageId ||
          this.templateHeaderImageLink ||
          this.cachedHeaderMediaId ||
          fs.existsSync(this.templateHeaderImagePath),
      ),
      headerImagePath: this.templateHeaderImagePath,
      templates: {
        live_price: this.templateNameForCampaign('live_price'),
        payment_reminder: this.templateNameForCampaign('payment_reminder'),
        payment_reminder_utility: this.utilityPaymentTemplateName(),
        custom: this.templateNameForCampaign('custom'),
      },
      tokenConfigured: Boolean(this.token),
    };
  }
}
