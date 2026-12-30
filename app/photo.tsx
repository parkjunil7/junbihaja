import {useState,useEffect} from "react";
import {db} from "./db";
import type {Band} from "./model";
import {Aperture,Brush,Camera,Church,ClipboardList,Flower2,Gift,Lamp,Layers,Mail,Mic,Plane,Ribbon,Shirt,Smartphone,Video,type LucideIcon} from "lucide-react";

const categoryIcons=new Map<string,LucideIcon>([
  ["예식장",Church],["스튜디오",Aperture],["드레스",Ribbon],["헤어·메이크업",Brush],
  ["스드메 패키지",Layers],["본식 촬영·영상",Video],["예복·한복",Shirt],["부케·꽃장식",Flower2],
  ["청첩장",Mail],["답례품",Gift],["신혼여행",Plane],["혼수·가전",Lamp],
  ["본식스냅",Camera],["본식DVD",Video],["아이폰스냅",Smartphone],["혼주메이크업",Brush],["예복",Shirt],["한복",Shirt],
  ["플래너",ClipboardList],["헤어변형",Brush],["사회자",Mic],["본식 사회자",Mic]
]);
export function usePhoto(row:Band|null) {
  const id=row?.hasPhoto?row.id:"",version=row?.version;
  const [image,setImage]=useState({key:"",src:""});
  const key=id+":"+version;
  useEffect(()=>{if(!id)return;let active=true;
    void db.from("wedding_candidates").select("photo").eq("id",id).maybeSingle()
      .then(({data})=>{if(active)setImage({key,src:data?.photo??""});});
    return ()=>{active=false;};
  },[id,key]);
  return image.key===key?image.src:"";
}
export function CandidatePhoto({row,alt}:{row:Band,alt:string}) {
  const src=usePhoto(row);
  if(src)return <img src={src} alt={alt}/>;
  return <CategoryIcon category={row.category}/>;
}
export function CategoryIcon({category}:{category:string}) {
  const Icon=categoryIcons.get(category);
  return <span className="noPhoto categoryIcon" aria-hidden="true">
    {Icon?<Icon size={27} strokeWidth={1.6}/>:<span className="rings"><i/><i/></span>}
  </span>;
}
