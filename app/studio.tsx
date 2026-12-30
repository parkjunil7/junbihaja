import {toggleCandidateConfirmation,listCandidates,memberReviewField,importCandidates} from "./db";
import Partners from "./partners";
import {CandidatePhoto,CategoryIcon} from "./photo";
import {useEffect,useRef,useState} from "react";
import {Plus, CircleCheck, CircleDashed, RefreshCw, LogOut, Pencil} from "lucide-react";
import VisitCalendar from "./visit-calendar";
import Expenses,{useExpenses} from "./expenses";
import {matchContracts,won,type Expense} from "./expense";
import Editor from "./editor";
import {bandName,compareVisits,priceLabel,type ReviewField,type Band} from "./model";
import {categoryNames,checklistCategories,finalStage,hiddenUndecidedCategories,stageNames} from "./categories";

type View = "list" | "confirmed" | "expenses" | "partners";
function currentView():View {
  const tab=window.location.hash.slice(1);
  return tab==="confirmed"||tab==="expenses"||tab==="partners"?tab:"list";
}
type ConfirmedGroupProps={
  title:string,items:Band[],linkLabel:string,onNavigate:()=>void,
  contracts:ReadonlyMap<string,Expense>,standalone:Expense[],
  busy:boolean,onCancel:(row:Band)=>void,showCategory?:boolean
};
function ContractAmount({item}:{item?:Expense}) {
  if(!item)return null;
  if(item.total===null)return <small>계약액 미정</small>;
  return <strong title={item.name+" · 지출 내역의 총 계약액"}><span className="sr">총 계약액 </span>{won(item.total)}</strong>;
}
function ConfirmedGroup({title,items,contracts,standalone,linkLabel,onNavigate,busy,onCancel,showCategory}:ConfirmedGroupProps) {
  return <section className="confirmedModels" aria-label={title}>
    <div className="sectionhead"><h2><CircleCheck size={16} aria-hidden="true"/>{title}</h2>
      <button className="linkbtn" onClick={onNavigate}>{linkLabel}</button></div>
    {items.length===0&&standalone.length===0&&<p className="confirmedEmpty">아직 확정한 후보가 없어요.</p>}
    {items.map(row=><article key={row.id} className="confirmedModel">
      <CandidatePhoto row={row} alt={bandName(row)+" 사진"}/>
      <div>{showCategory&&<small>{row.category}</small>}<h3>{bandName(row)}</h3></div>
      <div className="confirmedValue"><ContractAmount item={contracts.get(row.id)}/>
        <button className="cancelConfirmation" disabled={busy} onClick={()=>onCancel(row)}>확정 취소</button></div>
    </article>)}
    {standalone.map(item=><article key={item.id} className="confirmedModel">
      <CategoryIcon category={item.category}/>
      <div>{showCategory&&<small>{item.category}</small>}<h3>{item.name}</h3></div>
      <div className="confirmedValue"><ContractAmount item={item}/></div>
    </article>)}
  </section>;
}
function DateChip({date,time}:{date:string,time:string}) {
  if(!date)return <span className="dateChip undated">미정</span>;
  return <time className="dateChip" dateTime={time?date+"T"+time:date} title={date}>
    {Number(date.slice(5,7))}.{date.slice(8)}{time&&<small>{time}</small>}
  </time>;
}
export default function Studio({memberId,onLogout}:{memberId:string,onLogout:()=>Promise<void>}) {
  const [category,setCategory]=useState(""),[status,setStatus]=useState("전체");
  const [rows,setRows]=useState<Band[]>([]),[view,setView]=useState<View>(currentView);
  const [edit,setEdit]=useState<{row:Band|null,initialDate?:string,category?:string}>(),[pending,setPending]=useState(true),[failed,setFailed]=useState(false),[notice,setNotice]=useState("");
  const [confirming,setConfirming]=useState<string|null>(null);
  const busy=confirming!==null;
  const [reviewField,setReviewField]=useState<ReviewField|null>(null);
  const sequence=useRef(0),writing=useRef(false);
  async function load(){
    if(writing.current)return;
    const serial=++sequence.current;
    try{
      const [data,field]=await Promise.all([listCandidates(),memberReviewField(memberId)]);
      if(serial===sequence.current){setRows(data);setReviewField(field);setFailed(false);}
    }catch{if(serial===sequence.current)setFailed(true);}finally{if(serial===sequence.current)setPending(false);}
  }
  useEffect(()=>{void load();window.addEventListener("focus",load);return()=>{sequence.current++;window.removeEventListener("focus",load);};},[memberId]);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(""),3500);return()=>clearTimeout(timer);},[notice]);
  useEffect(()=>{
    function syncView(){
      if(window.location.hash==="#compare")window.history.replaceState(null,"","#list");
      setView(currentView());window.scrollTo(0,0);
    }
    syncView();
    window.addEventListener("hashchange",syncView);
    return ()=>window.removeEventListener("hashchange",syncView);
  },[]);
  function nav(next:View){
    if(currentView()!==next)window.location.hash=next;
    setView(next);window.scrollTo(0,0);
  }
  function selectCategory(name:string){setCategory(name);setStatus("전체");}
  function addCandidate(initialDate=""){setEdit({row:null,initialDate});}
  function editCandidate(row:Band){setEdit({row});}
  async function toggleConfirmation(row:Band){
    if(writing.current||failed)return;
    writing.current=true;
    ++sequence.current;
    setConfirming(row.id);
    let refresh=false;
    try{
      const updated=await toggleCandidateConfirmation(row);
      setRows(list=>list.map(b=>b.id===updated.id?updated:b));
      setNotice(updated.stage===finalStage?"최종 후보로 확정했어요.":"확정을 취소했어요.");
    }catch(e){
      setNotice(e instanceof Error?e.message:"최종 후보를 저장하지 못했어요.");
      refresh=true;
    }finally{
      writing.current=false;
      setConfirming(null);
      if(refresh)void load();
    }
  }
  function saved(row:Band){
    ++sequence.current;setPending(false);setFailed(false);
    setRows(list=>list.some(b=>b.id===row.id)?list.map(b=>b.id===row.id?row:b):[row,...list]);
    if(category&&category!==row.category)selectCategory(row.category);
    if(status!=="전체"&&status!==row.stage)setStatus("전체");
    setEdit(undefined);setNotice("후보를 저장했어요.");if(!reviewField)void load();
  }
  const confirmed=rows.filter(row=>row.stage===finalStage);
  const expenses=useExpenses(view==="partners"?null:view);
  const loadingConfirmations=pending||(!expenses.items&&!expenses.failed);
  const {linked,standalone}=matchContracts(confirmed,expenses.failed?[]:expenses.items??[]);
  const categories=[...new Set([...categoryNames,...rows.map(b=>b.category),...standalone.map(item=>item.category)])];
  const tourRows=rows.filter(row=>!row.comparisonOnly||row.visitDate||row.stage===finalStage);
  const categoryRows=category?tourRows.filter(b=>b.category===category):tourRows;
  const visibleConfirmed=category?confirmed.filter(row=>row.category===category):confirmed;
  const visibleStandalone=category?standalone.filter(item=>item.category===category):standalone;
  const confirmedCategories=new Set([...confirmed,...standalone].map(item=>item.category));
  const contractError=expenses.failed&&
    <p className="statebox" role="alert">총 계약액을 불러오지 못했어요. <button className="linkbtn" onClick={expenses.load}>다시 시도</button></p>;
  const checklist=new Set([...checklistCategories,...rows.filter(row=>row.stage!=="제외").map(row=>row.category)]);
  const undecided=categories.filter(name=>checklist.has(name)&&!confirmedCategories.has(name)&&!hiddenUndecidedCategories.has(name));
  const stages=category?stageNames(category):["관심 있음","검토 중","착용해 봄",finalStage,"제외"];
  const filtered=categoryRows.filter(b=>status==="전체"||b.stage===status);
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"}).format(new Date());
  const groups=[{name:"예정된 방문",items:filtered.filter(b=>b.visitDate>=today).sort(compareVisits)},{name:"일정 미정",items:filtered.filter(b=>!b.visitDate)},{name:"지난 방문",items:filtered.filter(b=>b.visitDate&&b.visitDate<today).sort((a,b)=>compareVisits(a,b,true))}];
  return <><header className="top"><div className="bar"><a className="brand" href="./" aria-label="준비하자 홈"><span className="rings" aria-hidden="true"><i/><i/></span>준비하자</a><nav aria-label="웨딩 준비 메뉴">
    <button aria-current={view==="list"?"page":undefined} onClick={()=>nav("list")}>웨딩 투어</button>
    <button aria-current={view==="partners"?"page":undefined} onClick={()=>nav("partners")}>업체 비교</button>
    <button aria-current={view==="confirmed"?"page":undefined} onClick={()=>nav("confirmed")}>확정</button>
    <button aria-current={view==="expenses"?"page":undefined} onClick={()=>nav("expenses")}>지출 내역</button>
    <button className="logout" disabled={busy} aria-label="로그아웃" title="로그아웃" onClick={()=>onLogout().catch(()=>setNotice("로그아웃하지 못했어요. 다시 시도해 주세요."))}><LogOut size={16}/><span>로그아웃</span></button>
  </nav></div></header><main className="wrap">
  {view==="list"?<div className="tourGrid"><section className="tourStops"><h1>웨딩 투어</h1>
  {contractError}
  {!loadingConfirmations&&!failed&&(category||confirmedCategories.size>0)&&<ConfirmedGroup title={category?category+" 확정":"확정"} items={visibleConfirmed} contracts={linked} standalone={visibleStandalone}
    showCategory={!category} linkLabel="전체 확정 보기" onNavigate={()=>nav("confirmed")} busy={busy} onCancel={toggleConfirmation}/>}
  <div className="journalTools"><h2>방문 일지 <span>{filtered.length}</span></h2>
    <div className="tourFilters"><select aria-label="준비 항목" value={category} onChange={e=>selectCategory(e.target.value)}><option value="">모든 항목</option>{categories.map(c=><option key={c}>{c}</option>)}</select>
      <select aria-label="후보 상태" value={status} onChange={e=>setStatus(e.target.value)}><option value="전체">전체 상태</option>{stages.map(s=><option key={s}>{s}</option>)}</select>
      <button className="icon" aria-label="후보 새로고침" title="후보 새로고침" onClick={load}><RefreshCw size={15}/></button></div>
    <button className="primary" onClick={()=>addCandidate()}><Plus size={16}/>후보 추가</button></div>
  {pending?<p className="statebox">후보를 불러오는 중이에요.</p>:failed?<div className="statebox" role="alert">후보를 불러오지 못했어요. <button className="linkbtn" onClick={load}>다시 시도</button></div>:filtered.length?groups.filter(g=>g.items.length).map(g=><section className="visitGroup" key={g.name}><h3>{g.name}</h3>{g.items.map(b=><article key={b.id} className="stopTicket">
    <button disabled={busy} className="stopBody" onClick={()=>editCandidate(b)}><DateChip date={b.visitDate} time={b.visitTime}/>
    <CandidatePhoto row={b} alt={bandName(b)+" 사진"}/>
    <span className="stopText"><strong>{bandName(b)}</strong><span>{priceLabel(b.price)}</span><small>{b.category} · {b.stage}</small></span></button>
    <div className="stopControls">
      <button className="finalAction" disabled={busy} onClick={()=>void toggleConfirmation(b)}>{confirming===b.id?"저장 중…":b.stage===finalStage?"확정 취소":"확정"}</button>
      <button disabled={confirming===b.id} aria-label={bandName(b)+" 기록 수정"} title="기록 수정" onClick={()=>editCandidate(b)}><Pencil size={15}/></button></div></article>)}</section>):
    <div className="statebox"><h3>{categoryRows.length?"이 상태의 후보가 없어요":"첫 방문 후보를 담아보세요"}</h3><p>{categoryRows.length?"다른 상태를 골라보세요.":"사진이나 링크만으로 시작하고, 방문일과 견적은 나중에 채워도 돼요."}</p><button className="soft" onClick={()=>categoryRows.length?setStatus("전체"):addCandidate()}>{categoryRows.length?"전체 상태 보기":"후보 추가"}</button></div>}
  </section>
    <VisitCalendar rows={tourRows} today={today} busy={busy||pending||failed} onOpen={editCandidate} onAdd={addCandidate}/></div>:
    view==="partners"?(pending?<p className="statebox" role="status">업체를 불러오는 중이에요.</p>:
      failed?<p className="statebox" role="alert">업체를 불러오지 못했어요. <button className="linkbtn" onClick={load}>다시 시도</button></p>:
      <Partners rows={rows} onAdd={category=>setEdit({row:null,category})} onEdit={editCandidate}
        onImport={async items=>{
          const added=await importCandidates(items);
          ++sequence.current;
          setRows(list=>[...added,...list.filter(row=>!added.some(item=>item.id===row.id))]);
        }}/>):
    view==="expenses"?<Expenses available={confirmed.filter(c=>!linked.has(c.id))} today={today} expenses={expenses}/>:
    <section className="confirmedPage"><h1>확정 {!loadingConfirmations&&!failed&&<span>{confirmedCategories.size}개</span>}</h1>
      {loadingConfirmations?<p className="statebox" role="status">확정 내역을 불러오는 중이에요.</p>:
        failed?<div className="statebox" role="alert">확정 내역을 불러오지 못했어요. <button className="linkbtn" onClick={load}>다시 시도</button></div>:
        <>
        {contractError}
        {confirmedCategories.size===0?<div className="statebox"><h2>아직 확정한 항목이 없어요.</h2><p>후보를 확정하거나 지출 내역에 총 계약액을 입력하면 여기에 모여요.</p><button className="soft" onClick={()=>nav("list")}>웨딩 투어 보기</button></div>:
          <div className="confirmedGroups">{categories.filter(name=>confirmedCategories.has(name)).map(name=>{
            const items=confirmed.filter(row=>row.category===name);
            return <ConfirmedGroup key={name} title={name} items={items} contracts={linked}
              standalone={standalone.filter(item=>item.category===name)} busy={busy} onCancel={toggleConfirmation}
              linkLabel={items.length?"후보 보기":"지출 보기"} onNavigate={()=>{
                if(items.length){selectCategory(name);nav("list");}else nav("expenses");
              }}/>;
          })}</div>}
        <h2 className="undecidedTitle">미확정 <span>{undecided.length}개</span></h2>
        {undecided.length>0&&<div className="confirmedGroups undecidedGroups">
          {undecided.map(name=><section key={name} className="confirmedModels">
            <div className="sectionhead"><h3><CircleDashed size={16} aria-hidden="true"/>{name==="본식DVD"&&!checklist.has("DVD")?"DVD":name}</h3></div>
            <div className="confirmedModel"><CategoryIcon category={name}/></div>
          </section>)}
        </div>}
        </>}
    </section>}
  </main>{edit&&<Editor reviewField={reviewField} row={edit.row} initialDate={edit.initialDate} initialCategory={edit.category??category} categories={categories} peers={rows} close={()=>setEdit(undefined)} saved={saved}/>}
  <div className={notice?"toast":"sr"} role="status">{notice}</div></>;
}
