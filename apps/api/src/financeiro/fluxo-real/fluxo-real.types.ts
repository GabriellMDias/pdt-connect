import { ApiProperty } from "@nestjs/swagger";

// O contrato usa centavos inteiros, inclusive nos saldos negativos.
const cents = { type: "integer", description: "Valor em centavos." } as const;
const date = { type: String, format: "date" } as const;

export class FluxoFilters {
  @ApiProperty({ type: [Number] }) storeIds: number[];
  @ApiProperty(date) initialDate: string;
  @ApiProperty(date) finalDate: string;
}

export class FlowStore {
  @ApiProperty({ type: "integer" }) id: number;
  @ApiProperty() name: string;
}

export class OpeningAccount {
  @ApiProperty() id: string;
  @ApiProperty({ type: "integer" }) storeId: number;
  @ApiProperty() bank: string;
  @ApiProperty({ ...date, nullable: true }) date: string | null;
  @ApiProperty() finalized: boolean;
  @ApiProperty({ ...cents, nullable: true }) balance: number | null;
}

class Movement {
  @ApiProperty() id: string;
  @ApiProperty(date) date: string;
  @ApiProperty({ type: "integer" }) storeId: number;
  @ApiProperty() document: string;
  @ApiProperty() method: string;
  @ApiProperty(cents) net: number;
  @ApiProperty() description: string;
}

export class Payment extends Movement {
  @ApiProperty({ enum: ["supplier", "advance"] }) type: "supplier" | "advance";
  @ApiProperty() supplier: string;
  @ApiProperty(cents) amount: number;
  @ApiProperty(cents) increase: number;
  @ApiProperty(cents) deductions: number;
  @ApiProperty(cents) applied: number;
  @ApiProperty(cents) unused: number;
  @ApiProperty(cents) remaining: number;
}

export class Receipt extends Movement {
  @ApiProperty() source: string;
  @ApiProperty(cents) vrAmount: number;
  @ApiProperty(cents) viaCash: number;
  @ApiProperty(cents) offset: number;
  @ApiProperty(cents) fees: number;
  @ApiProperty() review: boolean;
}

export class FlowTotals {
  @ApiProperty({ ...cents, nullable: true }) initial: number | null;
  @ApiProperty(cents) receipts: number;
  @ApiProperty(cents) suppliers: number;
  @ApiProperty(cents) advances: number;
  @ApiProperty(cents) paid: number;
  @ApiProperty(cents) change: number;
  @ApiProperty({ ...cents, nullable: true }) closing: number | null;
}

export class DailyFlow extends FlowTotals {
  @ApiProperty(date) date: string;
}

export class FluxoRealResponse {
  @ApiProperty() filters: FluxoFilters;
  @ApiProperty({ type: [FlowStore] }) stores: FlowStore[];
  @ApiProperty({ format: "date-time" }) queriedAt: string;
  @ApiProperty({ type: [OpeningAccount] }) accounts: OpeningAccount[];
  @ApiProperty({ type: [Payment] }) payments: Payment[];
  @ApiProperty({ type: [Receipt] }) receipts: Receipt[];
  @ApiProperty({ type: [DailyFlow] }) daily: DailyFlow[];
  @ApiProperty() totals: FlowTotals;
  @ApiProperty({ type: [String] }) warnings: string[];
}
