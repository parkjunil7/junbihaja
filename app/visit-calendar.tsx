import {useState} from "react";
import {CalendarDays,ChevronLeft,ChevronRight} from "lucide-react";
import {bandName,compareVisits,type Band} from "./model";

type Props={rows:Band[],today:string,busy:boolean,onOpen:(row:Band)=>void,onAdd:(date:string)=>void};

export default function VisitCalendar({rows,today,busy,onOpen,onAdd}:Props) {
  const visits=rows.filter(row=>row.visitDate).sort(compareVisits);
  const anchor=visits.find(row=>row.visitDate>=today)?.visitDate??visits.at(-1)?.visitDate??today;
  const [pickedMonth,setPickedMonth]=useState<string|null>(null);
  const [selectedDate,setSelectedDate]=useState<string|null>(null);
  const month=pickedMonth??anchor.slice(0,7);
  const monthVisits=visits.filter(row=>row.visitDate.startsWith(month+"-"));
  const agenda=selectedDate?monthVisits.filter(row=>row.visitDate===selectedDate):monthVisits;
  const dates=new Set(monthVisits.map(row=>row.visitDate));
  const first=new Date(month+"-01T00:00:00Z");
  const year=first.getUTCFullYear(),index=first.getUTCMonth();
  const dayCount=new Date(Date.UTC(year,index+1,0)).getUTCDate();
  function move(step:number){
    setPickedMonth(new Date(Date.UTC(year,index+step,1)).toISOString().slice(0,7));
    setSelectedDate(null);
  }
  function selectDay(date:string){
    setPickedMonth(month);
    setSelectedDate(current=>current===date?null:date);
  }

  return <aside className="visitCalendar" aria-label="방문 일정">
    <div className="monthHeading"><h2 aria-live="polite">{year}년 {index+1}월</h2>
      <button className="icon" aria-label="이전 달" onClick={()=>move(-1)}><ChevronLeft size={18}/></button>
      <button className="icon" aria-label="다음 달" onClick={()=>move(1)}><ChevronRight size={18}/></button></div>
    <div className="monthDays">
      {Array.from("일월화수목금토",label=><span className="weekday" key={label}>{label}</span>)}
      {Array.from({length:dayCount},(_,i)=>{
        const date=month+"-"+String(i+1).padStart(2,"0"),visited=dates.has(date);
        return <button key={date} type="button" onClick={()=>selectDay(date)} aria-pressed={selectedDate===date}
          aria-label={date+(visited?" 방문 일정 있음":"")} aria-current={date===today?"date":undefined}
          className={visited?"hasVisit":undefined} style={i===0?{gridColumnStart:first.getUTCDay()+1}:undefined}>{i+1}</button>;
      })}
    </div>
    <div className="calendarFoot"><CalendarDays size={17} aria-hidden="true"/><h3 aria-live="polite">{selectedDate&&Number(selectedDate.slice(8))+"일 "}방문 일정 <span>{agenda.length}건</span></h3>
      <button className="linkbtn" onClick={()=>onAdd(selectedDate??"")}>일정 추가</button></div>
    {agenda.length?<ul className="calendarAgenda">{agenda.map(row=><li key={row.id}>
      <button disabled={busy} onClick={()=>onOpen(row)}>
        <time dateTime={row.visitDate}>{row.visitDate.slice(5).replace("-",".")}</time>
        {row.visitTime?<time dateTime={row.visitTime}>{row.visitTime}</time>:<small>시간 미정</small>}
        <span>{bandName(row)}</span>
      </button>
    </li>)}</ul>:<p className="calendarEmpty">{selectedDate?"이날은 방문 일정이 없어요.":"이달에 등록된 방문 일정이 없어요."}</p>}
  </aside>;
}
