import {useEffect, useRef, useState} from "react";
import {Plus, Trash2, X} from "lucide-react";
import {categoryNames} from "./categories";
import {paidAmount, saveExpense, stages, won, type Expense, type Payment} from "./expense";

type Props = {
  initial: Expense;
  today: string;
  onClose: () => void;
  onSaved: () => void;
};

function Amount({label, value, onChange}: {label: string, value: number, onChange: (n: number) => void}) {
  return <label>{label}
    <input inputMode="numeric" placeholder="금액 입력" value={value ? value.toLocaleString("ko-KR") : ""}
      onChange={event => {
        const digits = event.target.value.replace(/,/g, "").trim();
        if (/^\d{0,12}$/.test(digits)) onChange(Number(digits));
      }}/>
  </label>;
}

export default function ExpenseEditor({initial, today, onClose, onSaved}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const paid = paidAmount(draft);
  const allocated = draft.payments.reduce((sum, payment) => sum + payment.amount, 0);
  const unallocated = (draft.total ?? 0) - allocated;

  function changePayment(index: number, changes: Partial<Payment>) {
    const payments = draft.payments.map((p, i) => i === index ? {...p, ...changes} : p);
    setDraft({...draft, payments});
  }

  function addPayment(kind: Payment["kind"]) {
    const amount = kind === "잔금" ? Math.max(0, unallocated) : 0;
    setDraft({...draft, payments: [...draft.payments, {kind, amount, paid: false, date: ""}]});
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    const name = draft.name.trim(), category = draft.category.trim();
    const payments = draft.payments.filter(p => p.amount || p.date || p.paid);
    if (!deleting) {
      if (!name || !category) return setError("항목과 업체·지출명을 입력해 주세요.");
      if (!draft.total && !payments.length) return setError("총 계약액이나 납부 금액을 입력해 주세요.");
      if (payments.some(p => !p.amount)) return setError("납부 내역의 금액을 입력해 주세요.");
      if (payments.some(p => p.paid && p.date > today)) return setError("납부 완료일은 오늘까지 선택할 수 있어요.");
      if (draft.total && unallocated < 0) return setError("납부 금액과 예정 금액의 합이 총 계약액을 넘어요.");
    }
    setSaving(true);
    setError("");
    try {
      await saveExpense({...draft, name, category, payments}, deleting);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "연결을 확인하고 다시 시도해 주세요.");
      setSaving(false);
    }
  }

  return <dialog className="expenseEditor" ref={dialog} aria-labelledby="expense-title"
    onCancel={e => { e.preventDefault(); if (!saving) onClose(); }}>
    <form onSubmit={submit}>
      <div className="dialog-head">
        <h2 id="expense-title">{initial.version ? "지출 수정" : "지출 추가"}</h2>
        <button type="button" className="icon" aria-label="닫기" disabled={saving} onClick={onClose}><X size={20}/></button>
      </div>
      {deleting ? <p className="expenseWarning">‘{initial.name}’의 계약 정보와 납부 내역을 모두 삭제할까요?</p> :
        <>
          <div className="expenseFields">
            <label>항목<input list="expense-categories" maxLength={50} required placeholder="예식장, 플래너 등"
              value={draft.category} onChange={e => setDraft({...draft, category: e.target.value})}/></label>
            <datalist id="expense-categories">{["플래너", ...categoryNames, "기타"].map(c => <option key={c} value={c}/>)}</datalist>
            <label>업체·지출명<input required maxLength={2000} placeholder="업체명 또는 비용 이름"
              value={draft.name} onChange={e => setDraft({...draft, name: e.target.value})}/></label>
          </div>
          <Amount label="총 계약액 (원, 선택)" value={draft.total ?? 0} onChange={total => setDraft({...draft, total: total || null})}/>
          <div className="paymentHeading"><h3>납부 내역</h3><span>납부 완료 {won(paid)}</span></div>
          {draft.payments.map((payment, index) =>
            <fieldset className="paymentFields" key={index}>
              <legend className="sr">{index + 1}번째 납부</legend>
              <label>구분<select value={payment.kind} onChange={e => changePayment(index, {kind: e.target.value as Payment["kind"]})}>
                {stages.map(kind => <option key={kind}>{kind}</option>)}
              </select></label>
              <Amount label="금액 (원)" value={payment.amount} onChange={amount => changePayment(index, {amount})}/>
              <button type="button" className="icon removePayment" aria-label={payment.kind + " 줄 삭제"}
                onClick={() => setDraft({...draft, payments: draft.payments.filter((_, i) => i !== index)})}><X size={16}/></button>
              <label className="paidCheck"><input type="checkbox" checked={payment.paid}
                onChange={e => changePayment(index, {paid: e.target.checked})}/>납부 완료</label>
              <label>{payment.paid ? "납부일" : "납부 예정일"} (선택)<input type="date" value={payment.date}
                max={payment.paid ? today : undefined} onChange={e => changePayment(index, {date: e.target.value})}/></label>
            </fieldset>)}
          <div className="addPayment">
            {(["중도금", "잔금", "기타"] as const).map(kind =>
              <button key={kind} type="button" disabled={draft.payments.length >= 100} onClick={() => addPayment(kind)}>
                <Plus size={14}/>{kind}
              </button>)}
          </div>
          {draft.total !== null && <p className="paymentBalance">남은 금액 <strong>{won(draft.total - paid)}</strong></p>}
        </>}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="formfoot">
        {!!initial.version && !deleting && <button type="button" className="deleteExpense" disabled={saving} onClick={() => {setError("");setDeleting(true);}}>
          <Trash2 size={15}/>삭제</button>}
        <button type="button" className="soft" disabled={saving} onClick={() => deleting ? setDeleting(false) : onClose()}>취소</button>
        <button className="primary" disabled={saving}>{saving ? "처리 중…" : deleting ? "삭제하기" : "지출 저장"}</button>
      </div>
    </form>
  </dialog>;
}
