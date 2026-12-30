import {db} from "./db";
import {normalizeCategory} from "./categories";
import type {Band} from "./model";

export const stages = ["계약금", "중도금", "잔금", "일시불", "기타"] as const;
export type Payment = {
  kind: typeof stages[number];
  amount: number;
  date: string;
  paid: boolean;
};
export type Expense = {
  id: string;
  version: number;
  candidate_id: string | null;
  category: string;
  name: string;
  total: number | null;
  payments: Payment[];
};

export function won(amount: number) {
  return amount.toLocaleString("ko-KR") + "원";
}

export function contractTotals(candidates: Band[], expenses: Expense[]) {
  const amounts = new Map<string, number | null>();
  const manual = expenses.filter(item => item.candidate_id === null);
  for (const item of expenses) {
    if (item.candidate_id) amounts.set(item.candidate_id, item.total);
  }
  // 직접 입력한 지출은 양쪽에서 항목과 업체명이 유일하게 일치해야 한다.
  for (const row of candidates) {
    const name = (row.name || row.store).trim();
    if (!name || amounts.has(row.id)) continue;
    const matches = manual.filter(item =>
      normalizeCategory(item.category) === row.category && item.name.trim() === name);
    if (matches.length !== 1) continue;
    if (candidates.some(other => other.id !== row.id && other.category === row.category && (other.name || other.store).trim() === name)) continue;
    amounts.set(row.id, matches[0].total);
  }
  return amounts;
}

export function paidAmount(expense: Expense) {
  return expense.payments.reduce((sum, p) => sum + (p.paid ? p.amount : 0), 0);
}

export function totals(expenses: Expense[]) {
  let total = 0, paid = 0, remaining = 0, unknown = 0;
  for (const expense of expenses) {
    const spent = paidAmount(expense);
    paid += spent;
    if (expense.total === null) {
      unknown++;
    } else {
      total += expense.total;
      remaining += expense.total - spent;
    }
  }
  return {total, paid, remaining, unknown};
}

const columns = "id,version,candidate_id,category,name,total,payments";

export async function listExpenses(): Promise<Expense[]> {
  const expenses: Expense[] = [];
  for (let start = 0; ; start += 250) {
    const {data, error} = await db.from("wedding_expenses").select(columns)
      .order("created_at", {ascending: false}).order("id").range(start, start + 249);
    if (error) throw error;
    expenses.push(...data);
    if (data.length < 250) return expenses;
  }
}

export async function saveExpense(expense: Expense, remove: boolean) {
  const {id, version, candidate_id, ...fields} = expense;
  const table = db.from("wedding_expenses");
  const changes = {...fields, version: version + 1};
  const query = remove
    ? table.delete().eq("id", id).eq("version", version)
    : version
      ? table.update(changes).eq("id", id).eq("version", version)
      : table.insert({id, candidate_id, ...changes});
  const {data, error} = await query.select("id").maybeSingle();
  if (error?.code === "23505" || (!error && !data)) {
    throw Error("이미 저장되었거나 다른 창에서 변경한 내역이에요. 창을 닫고 최신 내역을 확인해 주세요.");
  }
  if (error || !data) throw Error("지출 내역을 저장하지 못했어요. 연결을 확인해 주세요.");
}
