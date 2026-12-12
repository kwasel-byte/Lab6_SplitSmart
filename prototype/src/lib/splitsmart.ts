export type Member = { id: number; name: string };
export type Share = { memberId: number; amountCents: number };
export type Expense = {
  id: number;
  description: string;
  amountCents: number;
  payerId: number;
  createdAt: string;
  shares: Share[];
};
export type Group = { id: number; name: string; members: Member[]; expenses: Expense[] };

export function parseAmount(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;

  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 && cents <= 2_147_483_647 ? cents : null;
}

export function splitEqually(amountCents: number, participantIds: number[]): Share[] {
  const base = Math.floor(amountCents / participantIds.length);
  const remainder = amountCents % participantIds.length;
  return [...participantIds].sort((a, b) => a - b).map((memberId, index) => ({
    memberId,
    amountCents: base + (index < remainder ? 1 : 0),
  }));
}

export function calculateBalances(group: Group) {
  const balances = new Map(group.members.map(({ id }) => [id, 0]));
  for (const expense of group.expenses) {
    balances.set(expense.payerId, (balances.get(expense.payerId) ?? 0) + expense.amountCents);
    for (const share of expense.shares) {
      balances.set(share.memberId, (balances.get(share.memberId) ?? 0) - share.amountCents);
    }
  }
  return balances;
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const formatMoney = (cents: number) => dollars.format(cents / 100);
