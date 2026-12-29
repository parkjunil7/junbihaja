import {useEffect,useRef,useState} from "react";
import {ArrowDownWideNarrow,Check,ClipboardPaste,ExternalLink,MapPin,Pencil,Plus,X,CalendarCheck,ChevronRight} from "lucide-react";
import {categoryProfile,finalStage,partnerCategories} from "./categories";
import {bandName,validate,type Band,type Details} from "./model";
import {comparisonValues,firstAmount,parsePlanner,routeToVenue,shopLocation,vendorKey} from "./planner";
import "./partners.css";

type Props={
  rows:Band[];
  onAdd?:(category:string)=>void;
  onEdit?:(row:Band)=>void;
  onImport:(items:Details[])=>Promise<void>;
  local?:boolean;
  sources?:Record<string,string>;
};

export default function Partners(props:Props) {
  const [category,setCategory]=useState("본식스냅");
  const [importing,setImporting]=useState(false);
  const candidates=props.rows.filter(r=>r.category===category)
    .sort((a,b)=>Number(a.partnerOrder||0)-Number(b.partnerOrder||0));
  const [message,setMessage]=useState("");
  return <section className="partners">
    <header className="partnerTitle">
      <div><p>PLAN É TA</p><h1>제휴 업체 비교</h1></div>
      <div className="partnerActions">
        {props.onAdd&&<button className="soft" onClick={()=>props.onAdd?.(category)}><Plus size={16}/>직접 추가</button>}
        <button className="primary" onClick={()=>setImporting(true)}><ClipboardPaste size={16}/>목록 붙여넣기</button>
      </div>
    </header>
    <div className="partnerTabs" role="group" aria-label="비교 항목">
      {partnerCategories.map(name=><button key={name} aria-pressed={category===name}
        onClick={()=>{setCategory(name);setMessage("");}}>{name}<span>{props.rows.filter(r=>r.category===name).length}</span></button>)}
    </div>
    {message&&<p role="status" className="partnerMessage">{message}</p>}
    {candidates.length?<Comparison key={"comparison-"+category} category={category} rows={candidates} onEdit={props.onEdit}/>:
      <div className="statebox">
        <h2>{category} 업체를 추가해 주세요</h2>
        <p>플래너가 보내준 {category} 목록을 붙여 넣으면 업체별 조건을 표로 정리해요.</p>
        <p>{categoryProfile(category).criteria.join("  ·  ")}</p>
        <button className="soft" onClick={()=>setImporting(true)}><ClipboardPaste size={16}/>목록 붙여넣기</button>
      </div>}
    {props.sources?.[category]&&<details className="partnerExport" key={"export-"+category}><summary>준비하자에 붙여넣을 {category} 목록 보기</summary>
      <textarea aria-label={category+" 목록"} readOnly value={props.sources[category]} onFocus={e=>e.target.select()}/>
    </details>}
    {importing&&<PlannerImport category={category} rows={candidates} local={props.local} close={()=>setImporting(false)}
      onImport={async items=>{
        await props.onImport(items);
        setMessage(category+" 업체 "+items.length+"곳을 추가했어요.");
        setImporting(false);
      }}/>}
  </section>;
}

const detailPrefix="상세 · ";
function VendorDetails({row,close}:{row:Band,close:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ref.current?.showModal();},[]);
  return <dialog ref={ref} className="vendorDetails" aria-labelledby="detailTitle" onCancel={close}>
    <header className="dialog-head"><h2 id="detailTitle">{bandName(row)}</h2>
      <button className="icon" onClick={close} aria-label="닫기"><X/></button></header>
    {Array.from(comparisonValues(row),([key,value])=>key.startsWith(detailPrefix)&&
      <section key={key}><h3>{key.slice(detailPrefix.length)}</h3>
        <ul>{value.split("\n").map((line,i)=><li key={i}>{line}</li>)}</ul>
      </section>)}
  </dialog>;
}

export function Comparison({category,rows,onEdit}:{category:string,rows:Band[],onEdit?:Props["onEdit"]}) {
  const [details,setDetails]=useState<Band>();
  const [picked,setPicked]=useState<string[]>([]);
  const [onlyPicked,setOnlyPicked]=useState(false);
  const [sort,setSort]=useState("");
  const selected=rows.filter(row=>picked.includes(row.id));
  const limited=onlyPicked&&selected.length>0;
  const items=(limited?selected:rows).map(row=>{
    const values=comparisonValues(row);
    const addresses=values.get("위치")?.split("\n").filter(Boolean)??[];
    const routes=addresses.map(address=>routeToVenue(row,address));
    return {row,values,addresses,routes,km:Math.min(...routes.map(r=>r?.km??Infinity))};
  });
  const venue=items.flatMap(i=>i.routes).find(route=>route)?.venue;
  const hasDistance=!!venue;
  const hasAppointments=items.some(i=>i.row.visitDate);
  const nearest=hasDistance&&sort==="venue-distance";
  const labels=[...new Set(["예상 견적",...categoryProfile(category).criteria,...items.flatMap(i=>[...i.values.keys()])])]
    .filter(key=>key!=="공통 안내"&&key!=="위치"&&!key.startsWith(detailPrefix)&&items.some(i=>i.values.get(key)));
  const hasLocation=items.some(i=>i.values.get("위치"));
  const notes=[...new Set(items.map(i=>i.values.get("공통 안내")).filter(Boolean))];
  const prices=labels.filter(key=>key!=="제휴 혜택"&&items.some(i=>isFinite(firstAmount(i.values.get(key)||""))));
  const order=prices.includes(sort)?sort:"";
  if(nearest){
    items.sort((a,b)=>a.km-b.km);
  }else if(order){
    items.sort((a,b)=>firstAmount(a.values.get(order)||"")-firstAmount(b.values.get(order)||""));
    labels.splice(labels.indexOf(order),1);
    labels.unshift(order);
  }
  const scroller=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(scroller.current)scroller.current.scrollLeft=0;},[order,nearest]);
  return <>
    <div className="partnerTools">
      <h2>{category} <span>{items.length}곳</span></h2>
      <button className="pickToggle" aria-pressed={limited} disabled={!selected.length}
        onClick={()=>setOnlyPicked(!limited)}>{limited?"전체 보기":"선택만 보기"+(selected.length?" ("+selected.length+")":"")}</button>
      {selected.length>0&&<button className="clearPicks" onClick={()=>{setPicked([]);setOnlyPicked(false);}}>선택 해제</button>}
      {(hasDistance||prices.length>0)&&<label><ArrowDownWideNarrow size={16}/><select aria-label="업체 정렬" value={nearest?sort:order} onChange={e=>setSort(e.target.value)}>
        <option value="">기본 순서</option>
        {venue&&<option value="venue-distance">{venue.name} 가까운 순</option>}
        {prices.map(key=><option key={key} value={key}>{key} 낮은 순</option>)}
      </select></label>}
    </div>
    {venue&&<p className="partnerLegend"><a href={venue.url} target="_blank" rel="noopener noreferrer">{venue.name}</a>까지의 직선거리예요. 거리 링크를 누르면 매장 출발 차량 경로를 볼 수 있어요.
      {items.some(i=>i.addresses.length>1)&&" 지점은 주소 순서대로 표시하고 가장 가까운 지점으로 정렬해요."}
      {items.some(i=>i.routes.some(r=>r?.estimated))&&" * 표시는 인근 건물 기준 추정치예요."}</p>}
    {details&&<VendorDetails row={details} close={()=>setDetails(undefined)}/>}
    <div ref={scroller} className="vendorScroll" role="region" aria-label={category+" 업체 비교표"} tabIndex={0}>
      <table className={category==="혼주메이크업"?"makeupTable":undefined}>
        <thead><tr><th scope="col">업체명</th>
          {hasAppointments&&<th scope="col">방문 예약</th>}
          {hasLocation&&<th className="addressColumn" scope="col">위치</th>}
          {venue&&<th className="distanceColumn" scope="col" aria-sort={nearest?"ascending":undefined}>{venue.name}까지</th>}
          {labels.map(key=><th key={key} scope="col" className={key===order?"ordered":""}>{key}</th>)}</tr></thead>
        <tbody>{items.map(({row,values,addresses,routes,km})=>{
          const checked=picked.includes(row.id);
          const name=bandName(row);
          const location=addresses.length>0&&addresses.map((address,i)=><span key={i} className="addressEntry"><Address row={row} address={address}/></span>);
          const distance=isFinite(km)&&routes.map((route,i)=>{
            const branch=routes.length>1?(addresses[i].split(", ")[1]||String(i+1))+" ":"";
            if(!route)return <span key={i}>—</span>;
            if(!route.href)return <span className="venueEstimate" key={i}>{branch}약 {route.km.toFixed(1)} km*</span>;
            return <a key={i} className="venueDistance" href={route.href} target="_blank" rel="noopener noreferrer"
              aria-label={name+" "+branch+"에서 "+route.venue.name+"까지 직선 약 "+route.km.toFixed(2)+"km, 카카오맵 자동차 길찾기"}>
              {branch}약 {route.km.toFixed(2)} km <ExternalLink size={12}/>
            </a>;
          });
          return <tr key={row.id} className={checked?"isPicked":""}>
            <th scope="row">
              <label><input type="checkbox" checked={checked} aria-label={name+" 선택"} onChange={()=>{
                if(checked&&selected.length===1)setOnlyPicked(false);
                setPicked(checked?picked.filter(id=>id!==row.id):[...picked,row.id]);
              }}/>{name}</label>
              {location&&<span className="mobileAddress">{distance}{location}</span>}
              {row.stage===finalStage&&<small><Check size={13}/>확정</small>}
              {row.stage==="제외"&&<small>제외</small>}
              <div>
                {[...values.keys()].some(k=>k.startsWith(detailPrefix))&&<button className="showDetails" onClick={()=>setDetails(row)}>상품 상세<ChevronRight size={13}/></button>}
                {/^https?:\/\//i.test(row.url)&&<a href={row.url} target="_blank" rel="noopener noreferrer" aria-label={name+" 링크 열기"}>
                  {new URL(row.url).hostname.endsWith("instagram.com")?"인스타그램":"링크"}<ExternalLink size={12}/></a>}
                {onEdit&&<button aria-label={name+(row.comparisonOnly?" 후보에 담기":" 수정")} onClick={()=>onEdit(row)}>
                  {row.comparisonOnly?<><Plus size={14}/>후보에 담기</>:<><Pencil size={14}/>수정</>}</button>}
              </div>
            </th>
            {hasAppointments&&<td>{row.visitDate?<time className="appointment" dateTime={row.visitDate+(row.visitTime?"T"+row.visitTime:"")}>
              <CalendarCheck size={16}/>{new Intl.DateTimeFormat("ko-KR",{year:"numeric",month:"numeric",day:"numeric",weekday:"short"}).format(new Date(row.visitDate+"T12:00:00"))}
              {row.visitTime&&<strong>{row.visitTime}</strong>}</time>:"—"}</td>}
            {hasLocation&&<td className="addressColumn">{location||<span className="unlisted">—</span>}</td>}
            {hasDistance&&<td className={nearest?"distanceColumn ordered":"distanceColumn"}>{distance||<span className="unlisted">—</span>}</td>}
            {labels.map(key=><td key={key} className={key===order?"ordered":""}>
              {values.get(key)?<Cell value={values.get(key)!} benefit={key==="제휴 혜택"}/>:<span className="unlisted" aria-label="안내 없음">—</span>}
            </td>)}
          </tr>;
        })}</tbody>
      </table>
    </div>
    <p className="partnerLegend">— 안내 없음　{order?"각 칸에 처음 적힌 금액순이에요. 금액이 없는 곳은 아래에 표시해요.":"업체명을 체크하면 선택한 곳만 모아 볼 수 있어요."}</p>
    {notes.map(note=><aside className="partnerNotes" key={note}>{note}</aside>)}
  </>;
}

function Address({row,address}:{row:Band,address:string}){
  const known=shopLocation(row,address);
  const source=known?.address===address?known.source:undefined;
  const query=source?address.split(",")[0]:address;
  return <>
    <a className="shopAddress" href={"https://map.naver.com/p/search/"+encodeURIComponent(query)}
      aria-label={bandName(row)+" 네이버 지도 열기 · "+address} title="네이버 지도에서 보기" target="_blank" rel="noopener noreferrer">
      <MapPin size={15} aria-hidden="true"/><span>{address}</span>
    </a>
    {source&&<a className="addressSource" href={source} target="_blank" rel="noopener noreferrer">주소 출처<ExternalLink size={11}/></a>}
  </>;
}

function Cell({value,benefit}:{value:string,benefit:boolean}){
  if(value.includes("\n"))return <span className="multiLine">{value}</span>;
  if(benefit)return <div className="benefits">{value.split("\n").map((line,i)=><div key={i}>{line}</div>)}</div>;
  const match=value.match(/^(.+?)\s*(\(.+\)|\s\/\s.+)$/);
  return <>{match?<>{match[1]}<span className="detailLine">{match[2].replace(/^\s*\/\s*|^\(|\)$/g,"")}</span></>:value}</>;
}

function PlannerImport({category,rows,onImport,close,local}:{
  category:string,rows:Band[],onImport:Props["onImport"],close:()=>void,local?:boolean
}){
  const ref=useRef<HTMLDialogElement>(null);
  const [text,setText]=useState("");
  const [skip,setSkip]=useState<number[]>([]);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{ref.current?.showModal();},[]);
  const known=new Set(rows.map(vendorKey));
  const preview=parsePlanner(text,category).map((item,index)=>{
    const duplicate=known.has(vendorKey(item));
    const issue=validate(item,false);
    const checked=!skip.includes(index)&&!issue&&!duplicate;
    if(checked)known.add(vendorKey(item));
    return {item,checked,reason:issue||(duplicate?"같은 이름의 업체가 있어요.":"")};
  });
  const chosen=preview.filter(p=>p.checked).map(p=>p.item);
  async function save(){
    if(saving||!chosen.length)return;
    setSaving(true);setError("");
    try{await onImport(chosen);}
    catch(e){setError(e instanceof Error?e.message:"저장하지 못했어요.");setSaving(false);}
  }
  return <dialog className="plannerImport" ref={ref} aria-labelledby="importTitle" onCancel={e=>{e.preventDefault();if(!saving)close();}}>
    <div className="dialog-head"><h2 id="importTitle">{category} 목록 붙여넣기</h2>
      <button className="icon" aria-label="닫기" disabled={saving} onClick={close}><X/></button></div>
    <p className="hint">한 번에 한 항목씩 넣어 주세요. 업체명 앞에 ###을 붙이거나 업체명 바로 아래에 링크를 넣으면 구분돼요.</p>
    <textarea aria-label="플래너 안내문" disabled={saving} autoFocus value={text}
      placeholder={"### 업체명\nhttps://www.instagram.com/…\n- 위치 : 도로명주소\n- "+(category==="한복"?"대여":categoryProfile(category).criteria[0])+" : 금액 또는 조건"}
      onChange={e=>{setText(e.target.value);setError("");setSkip([]);}}/>
    {text.trim()&&!preview.length&&<p role="alert" className="error">업체명을 찾지 못했어요. 업체명 앞에 ###과 공백을 넣어 주세요.</p>}
    {preview.map(({item,checked,reason},i)=><div className="importRow" key={i}>
      <label><input type="checkbox" disabled={saving||!!reason} checked={checked}
        onChange={()=>setSkip(checked?[...skip,i]:skip.filter(n=>n!==i))}/>{item.name}</label>
      {reason?<p>{reason}</p>:<>
        {item.visitDate&&<p><b>방문 예약</b> {item.visitDate} {item.visitTime}</p>}
        {item.url&&<p>{item.url}</p>}
        {Array.from(comparisonValues(item),([label,value])=><p key={label}><b>{label}</b> {value}</p>)}
      </>}
    </div>)}
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="importFoot"><p>{local?"이 브라우저에만 저장돼요.":"두 사람의 웨딩 투어 후보에도 추가돼요."}</p>
      <button className="primary" disabled={!chosen.length||saving} onClick={save}>{saving?"저장 중…":chosen.length+"곳 추가"}</button></div>
  </dialog>;
}
