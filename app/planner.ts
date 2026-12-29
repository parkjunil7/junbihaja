import {categoryProfile, readCriteria} from "./categories";
import {blank, priceLabel, type Details} from "./model";

function clean(line:string) {
  return line.replace(/\\([~<>\[\]*_])/g,"$1").replace(/\\$/,"")
    .replace(/<\/?aside>|&#x20;|&nbsp;|\*\*/gi,"").trim();
}

function link(line:string) {
  const match=line.match(/\]\((https?:\/\/[^)\s]+)\)/i)??line.match(/^<?((?:https?:\/\/|www\.)[^\s>]+)>?$/i);
  if(!match)return "";
  return /^www\./i.test(match[1])?"https://"+match[1]:match[1];
}

const field=/^([^:：]{1,80})\s*[:：]\s*(.*)$/;
const bullet=/^[-*•·]\s*/;
const benefit=/^(?:#{1,6}\s*)?(?:.{0,30}\s+)?제휴\s*혜택\s*[:：]?$/;
const compact=(value:string)=>value.replace(/\s/g,"").toLowerCase();

type Point={lat:number,lng:number};
type MapInfo={
  venue:Point&{name:string,url:string};
  shops:(Point&{address:string,source:string,estimated?:boolean})[];
};

function validPoint(point:Point){
  return Number.isFinite(point?.lat)&&Number.isFinite(point?.lng)&&Math.abs(point.lat)<=90&&Math.abs(point.lng)<=180;
}

// Only show routes for addresses that still match the saved map information.
export function shopLocation(row:Details,address:string|undefined) {
  if(!row.routeInfo||!address)return;
  try{
    const {venue,shops}:MapInfo=JSON.parse(row.routeInfo);
    const shop=shops.find(s=>s.address===address);
    if(shop&&validPoint(shop)&&validPoint(venue)&&typeof venue.name==="string"&&
       /^https:\/\//i.test(venue.url)&&/^https:\/\//i.test(shop.source))return {...shop,venue};
  }catch{return;}
}

export function routeToVenue(row:Details,address:string|undefined) {
  const shop=shopLocation(row,address);
  if(!shop)return;
  const {venue}=shop;
  const rad=Math.PI/180;
  const h=Math.sin((shop.lat-venue.lat)*rad/2)**2+
    Math.cos(shop.lat*rad)*Math.cos(venue.lat*rad)*Math.sin((shop.lng-venue.lng)*rad/2)**2;
  const km=2*6371*Math.asin(Math.sqrt(h));
  const start=[encodeURIComponent(row.name),shop.lat,shop.lng].join(",");
  const end=[encodeURIComponent(venue.name),venue.lat,venue.lng].join(",");
  return {km,venue,estimated:shop.estimated,href:shop.estimated?undefined:"https://map.kakao.com/link/by/car/"+start+"/"+end};
}

export function parsePlanner(text:string,category:string):Details[] {
  const lines=text.split(/\r?\n/).map(clean).filter(s=>s&&!/^[-=_─]{3,}$/.test(s));
  const items:Details[]=[];
  const notes:string[]=[];
  const labels=categoryProfile(category).criteria;
  let current:Details|undefined;
  let values=new Map<string,string>();
  let section="";
  function add(key:string,value:string) {
    if(current&&key.trim()==="방문 예약"&&/^\d{4}-\d{2}-\d{2} \d\d:\d\d$/.test(value)){
      [current.visitDate,current.visitTime]=value.split(" ");
      return;
    }
    if(category==="한복"&&benefit.test(key.trim()))return;
    if(category==="한복"&&key.trim()==="주소")key="위치";
    const label=labels.find(l=>compact(l)===compact(key))??key.trim();
    values.set(label,[values.get(label),value].filter(Boolean).join("\n"));
  }
  function finish() {
    if(!current)return;
    if(notes.length)add("공통 안내",notes.join("\n"));
    current.criteria=JSON.stringify(Array.from(values,([label,value])=>({label,value})));
    items.push(current);
  }
  for(const [i,line] of lines.entries()){
    const url=link(line);
    if(url&&current){
      if(!current.url)current.url=url;
      else add("관련 링크",url);
      continue;
    }
    if(benefit.test(line)&&current){section="제휴 혜택";continue;}
    const heading=line.match(/^###\s+(.+)$/);
    const next=lines[i+1]??"";
    const plainName=!/^[#>💡]/u.test(line)&&!bullet.test(line)&&!url&&!field.test(line)
      &&(link(next)||(!current&&field.test(next.replace(bullet,"")))||(!section&&bullet.test(next)&&!values.size));
    if(heading||plainName){
      finish();
      current={...blank,category,name:(heading?.[1]??line).trim()};
      values=new Map();
      section="";
      continue;
    }
    if(!current){
      if(!/^#|^plan\s*é\s*ta/i.test(line))notes.push(line.replace(/^>\s*/,""));
      continue;
    }
    if(/^####\s+/.test(line)){section=line.slice(4).trim();continue;}
    const content=line.replace(bullet,"").trim();
    const parts=content.match(field);
    if(section)add(section,content);
    else if(parts)add(parts[1],parts[2].trim());
    else if(content)add("기타",content);
  }
  finish();
  return items;
}

export function vendorKey(row:Details) {
  return compact(row.name||row.store||row.url);
}

export function comparisonValues(row:Details) {
  const values=new Map(readCriteria(row.criteria).map(c=>[c.label,c.value]));
  if(row.category==="한복"){
    for(const key of values.keys())if(benefit.test(key))values.delete(key);
    if(!values.get("위치"))values.set("위치",values.get("주소")||"");
    if(values.get("위치")===values.get("주소"))values.delete("주소");
  }
  const profile=categoryProfile(row.category);
  for(const [label,text] of [
    ["예상 견적",row.price?priceLabel(row.price):""],[profile.material,row.material],
    [profile.delivery,row.delivery],[profile.care,row.care],["추가금·포함 사항",row.extras]
  ])if(text)values.set(label,[values.get(label),text].filter(Boolean).join("\n"));
  return values;
}

// Only the first quoted amount counts. Counts, percentages and unpriced offers stay last.
export function firstAmount(value:string) {
  const match=value.replace(/[,\s]/g,"").match(/(\d+(?:\.\d+)?)(?:[~～-]\d+(?:\.\d+)?)?(만(?:(\d+)천)?원?|천원|원)/);
  if(!match)return Infinity;
  const unit=match[2];
  return Number(match[1])*(unit.startsWith("만")?10000:unit==="천원"?1000:1)+Number(match[3]||0)*1000;
}
