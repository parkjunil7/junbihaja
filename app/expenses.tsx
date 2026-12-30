import {useEffect, useRef, useState} from "react";
import {CalendarDays, CircleCheck, CircleDashed, Pencil, Plus, RefreshCw} from "lucide-react";
import {bandName, type Band} from "./model";
import {listExpenses, paidAmount, totals, won, type Expense} from "./expense";
import ExpenseEditor from "./expense-editor";
import "./expenses.css";

function ExpenseSummary({items}: {items: Expense[]}) {
  const {total, paid, remaining, unknown} = totals(items);
  const incomplete = unknown > 0;
  const known = incomplete && !total ? "미정" : won(total);
  return <section className="expenseSummary" aria-label="전체 결혼 비용">
    <div className="expenseNumbers">
      <div><span>{incomplete ? "확인된 계약액" : "총 계약액"}</span><strong>{known}</strong></div>
      <div className="paidTotal"><span>납부 완료</span><strong>{won(paid)}</strong></div>
      <div><span>{incomplete ? "확인된 잔액" : "남은 금액"}</span><strong>{incomplete && !total ? "미정" : won(remaining)}</strong></div>
    </div>
    {incomplete && <p>계약액 미정 {unknown}건은 납부 완료 금액만 합산했어요.</p>}
    {!incomplete && total > 0 && <progress max={total} value={paid} aria-label="전체 납부율"/>}
  </section>;
}

function ExpenseEntry({item, edit}: {item: Expense, edit: () => void}) {
  const paid = paidAmount(item);
  return <article className="expenseEntry">
    <header>
      <div><small>{item.category}</small><h3>{item.name}</h3></div>
      <div className="contractAmount">
        <strong>{item.total === null ? "계약액 미정" : won(item.total)}</strong>
        <small>{item.total === null ? "납부 " + won(paid) : item.total === paid ? "완납" : "남은 금액 " + won(item.total - paid)}</small>
      </div>
      <button className="icon" aria-label={item.name + " 지출 수정"} onClick={edit}><Pencil size={16}/></button>
    </header>
    {item.payments.length > 0 && <ul>{item.payments.map((payment, index) =>
      <li key={index} className={payment.paid ? "settled" : ""}>
        <span>{payment.paid ? <CircleCheck size={16}/> : <CircleDashed size={16}/>}{payment.kind}</span>
        <span>{payment.paid ? "완료" : "예정"}</span>
        <span>{payment.date || "날짜 미정"}</span>
        <strong>{won(payment.amount)}</strong>
      </li>)}</ul>}
  </article>;
}

export function useExpenses(view: string | null) {
  const [items, setItems] = useState<Expense[]>();
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  async function load() {
    const serial = ++request.current;
    try {
      const data = await listExpenses();
      if (serial === request.current) {setItems(data);setFailed(false);}
    } catch {
      if (serial === request.current) setFailed(true);
    }
  }
  useEffect(() => {
    if (!view) return;
    void load();
    window.addEventListener("focus", load);
    return () => {request.current++;window.removeEventListener("focus", load);};
  }, [view]);
  return {items, failed, load, refreshAfterSave: () => {setItems(undefined);void load();}};
}

type ExpensesProps = {candidates: Band[], today: string, expenses: ReturnType<typeof useExpenses>};
export default function Expenses({candidates, today, expenses}: ExpensesProps) {
  const {items, failed, load, refreshAfterSave} = expenses;
  const [editing, setEditing] = useState<Expense>();
  function add(category = "", candidate?: Band) {
    setEditing({
      id: crypto.randomUUID(), version: 0, candidate_id: candidate?.id ?? null,
      category, name: candidate ? bandName(candidate) : category,
      total: Number(candidate?.price) || null,
      payments: [{kind: "계약금", amount: 0, date: "", paid: false}]
    });
  }
  const available = candidates.filter(c => !items?.some(item => item.candidate_id === c.id));
  const venues = available.filter(c => c.category === "예식장");
  const due = (items ?? []).flatMap(item => item.payments.filter(p => !p.paid && p.date)
    .map(payment => ({item, payment}))).sort((a, b) => a.payment.date.localeCompare(b.payment.date));
  return <section className="expenses">
    <header className="expenseHeading">
      <h1>지출 내역</h1>
      <button className="primary" disabled={!items || failed} onClick={() => add()}><Plus size={17}/>지출 추가</button>
    </header>
    {failed ? <p role="alert" className="statebox">지출 내역을 불러오지 못했어요. <button className="linkbtn" onClick={load}>다시 시도</button></p> :
      !items ? <p role="status">지출 내역을 불러오는 중이에요.</p> :
      <>
        <ExpenseSummary items={items}/>
        <div className="tourGrid">
          <section>
            <div className="sectionhead"><h2>항목별 지출 <span>{items.length}</span></h2>
              <button className="icon" aria-label="지출 새로고침" onClick={load}><RefreshCw size={16}/></button>
            </div>
            {items.map(item => <ExpenseEntry key={item.id} item={item} edit={() => setEditing(item)}/>)}
            {!items.length && <div className="firstExpense">
              <h3>이미 낸 계약금부터 기록해 보세요.</h3>
              <p>계약 총액이나 다음 납부일은 나중에 입력해도 돼요.</p>
              <div><button className="soft" onClick={() => add("플래너")}><Plus size={15}/>플래너</button>
                <button className="soft" onClick={() => add("예식장", venues.length === 1 ? venues[0] : undefined)}><Plus size={15}/>예식장</button></div>
            </div>}
          </section>
          <aside>
            <section className="expenseSchedule">
              <h2><CalendarDays size={18}/>납부 예정</h2>
              {due.length === 0 && <p>날짜가 정해진 납부 일정이 없어요.</p>}
              {due.map(({item, payment}, index) =>
                <button key={index} onClick={() => setEditing(item)}>
                  <span><small>{payment.date}{payment.date < today ? " · 기한 지남" : payment.date === today ? " · 오늘" : ""}</small>
                    {item.name} · {payment.kind}</span><strong>{won(payment.amount)}</strong>
                </button>)}
            </section>
            {available.length > 0 && <section className="expenseSources">
              <h2>확정 내역에서 불러오기</h2>
              {available.map(candidate => <button key={candidate.id} onClick={() => add(candidate.category, candidate)}>
                <span><small>{candidate.category}</small>{bandName(candidate)}</span><Plus size={16}/>
              </button>)}
            </section>}
          </aside>
        </div>
      </>}
    {editing && <ExpenseEditor initial={editing} today={today}
      onClose={() => {setEditing(undefined);void load();}}
      onSaved={() => {setEditing(undefined);refreshAfterSave();}}/>}
  </section>;
}
