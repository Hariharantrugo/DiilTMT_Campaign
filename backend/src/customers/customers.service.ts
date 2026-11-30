import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { parse } from 'csv-parse/sync';
import { Customer, CustomerDocument } from './schemas/customer.schema';
import {
  CreateCustomerDto,
  ImportCustomerRowDto,
  UpdateCustomerDto,
} from './dto/customer.dto';
import {
  isValidIndianMobile10,
  normalizeWhatsAppNumber,
  phoneLookupVariants,
  toLocalMobile10,
} from '../common/phone.util';

@Injectable()
export class CustomersService {
  constructor(
    @InjectModel(Customer.name) private customerModel: Model<CustomerDocument>,
  ) {}

  private normalizePhone(phone: string): string {
    if (!isValidIndianMobile10(phone)) {
      throw new BadRequestException(
        'WhatsApp number must be a valid 10-digit mobile number',
      );
    }
    return normalizeWhatsAppNumber(phone);
  }

  /** Find customers stored as 10-digit, 91-prefixed, or 0-prefixed same mobile. */
  private async findAllByPhone(phone: string): Promise<CustomerDocument[]> {
    const variants = phoneLookupVariants(phone);
    if (!variants.length) return [];
    return this.customerModel
      .find({ whatsappNumber: { $in: variants } })
      .sort({ createdAt: 1 })
      .exec();
  }

  async create(dto: CreateCustomerDto): Promise<CustomerDocument> {
    const whatsappNumber = this.normalizePhone(dto.whatsappNumber);
    const existing = await this.findAllByPhone(whatsappNumber);
    if (existing.length) {
      const keep = existing[0];
      keep.name = dto.name;
      keep.outstandingAmount = dto.outstandingAmount;
      if (dto.dueDay !== undefined) keep.dueDay = dto.dueDay;
      if (dto.notes !== undefined) keep.notes = dto.notes;
      if (dto.isActive !== undefined) keep.isActive = dto.isActive;
      keep.whatsappNumber = whatsappNumber;
      await keep.save();

      const extras = existing.slice(1).map((c) => c._id);
      if (extras.length) {
        await this.customerModel.deleteMany({ _id: { $in: extras } }).exec();
      }
      return keep;
    }

    return this.customerModel.create({
      ...dto,
      whatsappNumber,
    });
  }

  async findAll(search?: string): Promise<CustomerDocument[]> {
    // Keep list clean if older imports stored 10-digit and 91-prefixed separately
    await this.dedupeExistingByMobile();

    const filter: Record<string, unknown> = {};
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { whatsappNumber: { $regex: search, $options: 'i' } },
      ];
    }
    return this.customerModel.find(filter).sort({ createdAt: -1 }).exec();
  }

  async findByIds(ids: string[]): Promise<CustomerDocument[]> {
    const uniqueIds = [...new Set((ids || []).map((id) => String(id)))];
    if (!uniqueIds.length) return [];

    const found = await this.customerModel
      .find({ _id: { $in: uniqueIds } })
      .exec();
    const byId = new Map(found.map((c) => [String(c._id), c] as const));

    // Preserve request order so every selected customer is processed
    const ordered: CustomerDocument[] = [];
    for (const id of uniqueIds) {
      const customer = byId.get(id);
      if (customer) ordered.push(customer);
    }
    return ordered;
  }

  async findOne(id: string): Promise<CustomerDocument> {
    const customer = await this.customerModel.findById(id).exec();
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  async update(id: string, dto: UpdateCustomerDto): Promise<CustomerDocument> {
    const payload = { ...dto };
    if (dto.whatsappNumber) {
      payload.whatsappNumber = this.normalizePhone(dto.whatsappNumber);
      const clashes = (await this.findAllByPhone(payload.whatsappNumber)).filter(
        (c) => String(c._id) !== String(id),
      );
      if (clashes.length) {
        throw new BadRequestException(
          `Another customer already uses mobile ${toLocalMobile10(payload.whatsappNumber)}`,
        );
      }
    }
    const customer = await this.customerModel
      .findByIdAndUpdate(id, payload, { new: true })
      .exec();
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    const result = await this.customerModel.findByIdAndDelete(id).exec();
    if (!result) {
      throw new NotFoundException('Customer not found');
    }
    return { deleted: true };
  }

  /** Merge customers that share the same Indian mobile (any storage format). */
  private async dedupeExistingByMobile(): Promise<number> {
    const all = await this.customerModel.find().sort({ createdAt: 1 }).exec();
    const groups = new Map<string, CustomerDocument[]>();

    for (const customer of all) {
      const local = toLocalMobile10(customer.whatsappNumber);
      const key = /^[6-9]\d{9}$/.test(local)
        ? local
        : `raw:${customer.whatsappNumber}`;
      const list = groups.get(key) || [];
      list.push(customer);
      groups.set(key, list);
    }

    let removed = 0;
    for (const [key, list] of groups) {
      if (list.length < 2 || key.startsWith('raw:')) continue;
      const keep = list[0];
      keep.whatsappNumber = normalizeWhatsAppNumber(key);
      await keep.save();
      const extras = list.slice(1).map((c) => c._id);
      await this.customerModel.deleteMany({ _id: { $in: extras } }).exec();
      removed += extras.length;
    }
    return removed;
  }

  async importRows(rows: ImportCustomerRowDto[]) {
    // Clean any already-duplicated mobiles first (e.g. 10-digit vs 91-prefixed)
    let removedDuplicates = await this.dedupeExistingByMobile();

    // Last row wins when the same mobile appears twice in one file
    const byPhone = new Map<
      string,
      {
        name: string;
        whatsappNumber: string;
        outstandingAmount: number;
        dueDay?: string;
        isActive: boolean;
      }
    >();

    for (const row of rows) {
      if (!row.name?.trim() || !isValidIndianMobile10(row.whatsappNumber)) continue;
      const whatsappNumber = normalizeWhatsAppNumber(row.whatsappNumber);
      byPhone.set(whatsappNumber, {
        name: row.name.trim(),
        whatsappNumber,
        outstandingAmount: Number(row.outstandingAmount) || 0,
        dueDay: row.dueDay?.trim() || undefined,
        isActive: true,
      });
    }

    const docs = [...byPhone.values()];
    if (!docs.length) {
      throw new BadRequestException(
        'No valid rows to import. WhatsApp number must be a valid 10-digit mobile number.',
      );
    }

    let created = 0;
    let updated = 0;

    for (const doc of docs) {
      const matches = await this.findAllByPhone(doc.whatsappNumber);

      if (matches.length) {
        const keep = matches[0];
        keep.name = doc.name;
        keep.outstandingAmount = doc.outstandingAmount;
        keep.dueDay = doc.dueDay;
        keep.whatsappNumber = doc.whatsappNumber;
        keep.isActive = true;
        await keep.save();
        updated += 1;

        const extras = matches.slice(1).map((c) => c._id);
        if (extras.length) {
          await this.customerModel.deleteMany({ _id: { $in: extras } }).exec();
          removedDuplicates += extras.length;
        }
      } else {
        await this.customerModel.create(doc);
        created += 1;
      }
    }

    return {
      imported: created + updated,
      created,
      updated,
      removedDuplicates,
    };
  }

  async importFromCsv(buffer: Buffer) {
    const records = parse(buffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    }) as Record<string, string>[];

    const rows: ImportCustomerRowDto[] = records.map((r) => ({
      name: r.name || r.Name || r.customerName || '',
      whatsappNumber:
        r.whatsappNumber ||
        r.whatsapp ||
        r.phone ||
        r.Phone ||
        r.mobile ||
        '',
      outstandingAmount: Number(
        r.outstandingAmount || r.outstanding || r.amount || 0,
      ),
      dueDay: r.dueDay || r.due || r.dueDate || undefined,
    }));

    const valid = rows.filter((r) => r.name && r.whatsappNumber);
    return this.importRows(valid);
  }

  async countAll(): Promise<number> {
    return this.customerModel.countDocuments().exec();
  }

  async totalOutstanding(): Promise<number> {
    const result = await this.customerModel.aggregate([
      { $group: { _id: null, total: { $sum: '$outstandingAmount' } } },
    ]);
    return result[0]?.total || 0;
  }
}
