import { GENERATED_INVOICES as invoiceData } from "./financeData.generated";

export interface InvoiceItem {
  itemCode: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface InvoiceRecord {
  invoiceId: string;
  patientId: string;
  patientName: string;
  siteId: string;
  items: InvoiceItem[];
  totalAmount: number;
  insurancePaid: number;
  selfPaid: number;
  status: "PAID" | "UNPAID" | "REFUNDED";
  issuedAt: string;
  paidAt?: string;
}

export const GENERATED_INVOICES: InvoiceRecord[] = invoiceData;
