import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type CampaignDocument = HydratedDocument<Campaign>;

export enum CampaignType {
  PAYMENT_REMINDER = 'payment_reminder',
  LIVE_PRICE = 'live_price',
  CUSTOM = 'custom',
}

export enum CampaignStatus {
  DRAFT = 'draft',
  SENDING = 'sending',
  COMPLETED = 'completed',
  PARTIAL = 'partial',
  FAILED = 'failed',
}

@Schema({ _id: false })
export class CampaignRecipientResult {
  @Prop({ type: Types.ObjectId, ref: 'Customer' })
  customerId?: Types.ObjectId;

  @Prop()
  customerName: string;

  @Prop()
  whatsappNumber: string;

  @Prop()
  message: string;

  @Prop({ default: false })
  success: boolean;

  @Prop()
  messageId?: string;

  @Prop()
  error?: string;
}

@Schema({ timestamps: true })
export class Campaign {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ required: true, enum: CampaignType })
  type: CampaignType;

  @Prop({ required: true })
  messageTemplate: string;

  @Prop({ type: Number })
  livePricePerMt?: number;

  @Prop({ type: [Types.ObjectId], ref: 'Customer', default: [] })
  customerIds: Types.ObjectId[];

  @Prop({ enum: CampaignStatus, default: CampaignStatus.DRAFT })
  status: CampaignStatus;

  @Prop({ type: [CampaignRecipientResult], default: [] })
  results: CampaignRecipientResult[];

  @Prop({ default: 0 })
  sentCount: number;

  @Prop({ default: 0 })
  failedCount: number;

  @Prop()
  deliveryNote?: string;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  createdBy?: Types.ObjectId;
}

export const CampaignSchema = SchemaFactory.createForClass(Campaign);
