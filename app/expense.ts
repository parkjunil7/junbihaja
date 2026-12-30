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

function vendorName(name: string) {
  return name.normalize("NFC").replace(/\s+/g, "").toLowerCase();
}

function sameVendor(candidate: Band, item: Expense, onlyPair: boolean) {
  const name = vendorName(candidate.name || candidate.store);
  const expenseName = vendorName(item.name);
  if (!name || !expenseName) return false;
  if (name === expenseName) return true;
  if (candidate.category === "스튜디오") {
    const studio = (s: string) => s.replace(/^스튜디오|스튜디오$/g, "");
    return !!studio(name) && studio(name) === studio(expenseName);
  }
  // 플래너가 양쪽에 한 곳씩일 때만 긴 한글 상호의 마지막 모음 표기 차이를 허용한다.
  if (candidate.category !== "플래너" || !onlyPair || !/^[가-힣]{4,}$/.test(name)) return false;
  const a = name.normalize("NFD"), b = expenseName.normalize("NFD");
  return /[ᅡᅥ]$/.test(a) && /[ᅡᅥ]$/.test(b) && a.slice(0, -1) === b.slice(0, -1);
}

export function matchContracts(candidates: Band[], expenses: Expense[]) {
  const linked = new Map<string, Expense>();
  const standalone: Expense[] = [];
  for (const item of expenses) {
    if (item.candidate_id) linked.set(item.candidate_id, item);
  }
  const manual = expenses.filter(item => !item.candidate_id);
  for (const item of manual) {
    const category = normalizeCategory(item.category);
    const group = candidates.filter(c => c.category === category);
    if (!group.length) {
      if (item.total !== null) standalone.push({...item, category});
      continue;
    }
    const records = manual.filter(e => normalizeCategory(e.category) === category);
    const onlyPair = group.length === 1 && records.length === 1;
    const matches = group.filter(c => sameVendor(c, item, onlyPair));
    if (matches.length !== 1 || linked.has(matches[0].id)) continue;
    const candidate = matches[0];
    if (records.filter(e => sameVendor(candidate, e, onlyPair)).length === 1) {
      linked.set(candidate.id, item);
    }
  }
  return {linked, standalone};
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
