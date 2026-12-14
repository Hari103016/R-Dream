import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {loadModule,saveModule} from "../../services/websiteManagementService";
import {Plus,Search,Layers,Pencil,Eye,Archive,Save,Upload,ArrowLeft} from "lucide-react";
import {supabase} from "../../services/supabase";
import "./VenturesManager.css";
const defaults = [
  {
    id: "thotlaravulapadu",
    name: "Thotaravulapadu – Phase 1",
    location: "Thotaravulapadu, Andhra Pradesh",
    image: "/images/thotaravulapadu.jpg",
    status: "Ongoing",
    category: "Residential Plots",
    description:
      "Explore residential plots and planned venture layouts at Thotaravulapadu.",
    sizes: "View plot sizes",
    availability: "Check availability",
  },
  {
    id: "gudimetla",
    name: "Gudimetla – Phase 1",
    location: "Gudimetla, Andhra Pradesh",
    image: "/images/gudimetla.jpg",
    status: "Sold Out",
    category: "Residential Plots",
    description:
      "Discover residential plots and venture locations at Gudimetla.",
    sizes: "View plot sizes",
    availability: "All plots sold",
  },
  {
    id: "konyapalem",
    name: "Konayapalem – Phase 1",
    location: "Konayapalem, Andhra Pradesh",
    image: "/images/konayapalem.jpg",
    status: "Sold Out",
    category: "Residential Plots",
    description:
      "Explore residential development opportunities at Konayapalem.",
    sizes: "View plot sizes",
    availability: "All plots sold",
  },
];
const layouts={thotlaravulapadu:"/images/thotaravulapadu-layout.pdf",gudimetla:"/images/gudimetla-layout.pdf",konyapalem:"/images/konayapalem-layout.pdf"};
const access=v=>({showPlots:true,showPlotNumbers:true,showLayout:true,allowPlotDetails:v.status==="Ongoing",allowPlotBooking:v.status==="Ongoing",...v});
const initial=defaults.map(v=>({...v,visible:true,phase:"Phase 1",images:[v.image],layout:layouts[v.id],featured:v.id!=="konyapalem"}));
const urlOk=v=>!v||/^https:\/\/[^\s]+$|^\/images\/[^\s]+$/.test(v);
const previewUrl=v=>v?.startsWith("/images/")?`http://localhost:5173${v}`:urlOk(v)?v:undefined;
const statuses=["Ongoing","Sold Out","Upcoming"];
export default function VenturesManager(){
 const [rows,setRows]=useState(initial),[raw,setRaw]=useState({}),[editing,setEditing]=useState(null),[search,setSearch]=useState(""),[filter,setFilter]=useState("All"),[busy,setBusy]=useState(true),[message,setMessage]=useState(""),[ready,setReady]=useState(false);
 useEffect(()=>{let live=true;loadModule("ventures").then(data=>{if(!live)return;setRaw(data);let old={};try{old=JSON.parse(data["Venture display information"]||"{}");}catch{} const items=Array.isArray(data.items)?data.items:initial.map(v=>({...v,...old[v.id]}));setRows(items.map(access));setReady(true);}).catch(e=>{if(live)setMessage(e.message)}).finally(()=>{if(live)setBusy(false)});return()=>{live=false};},[]);
 const change=(id,key,value)=>setRows(prev=>prev.map(v=>v.id===id?{...v,[key]:value}:v));
 const current=rows.find(v=>v.id===editing);
 const persist=async publish=>{if(!ready||busy)return; if(rows.some(v=>!v.name?.trim()||!v.location?.trim()||![v.image,v.layout,v.brochure,v.mapsUrl,v.video,...(v.images||[])].every(urlOk))){setMessage("Enter names, locations and valid HTTPS or /images/ URLs.");return;}setBusy(true);setMessage("");try{await saveModule("ventures",{...raw,items:rows,"Venture display information":JSON.stringify(Object.fromEntries(rows.map(v=>[v.id,v])))},publish);setMessage(publish?"Published successfully.":"Draft saved.");}catch(e){setMessage(e.message)}finally{setBusy(false)}};
 const add=()=>{const id="venture-"+crypto.randomUUID();setRows(p=>[...p,access({id,name:"New Venture",phase:"Phase 1",location:"",description:"",status:"Upcoming",category:"Residential Plots",visible:false,featured:false,images:[]})]);setEditing(id)};
 const upload=async(key,file)=>{if(!file||busy)return;const types=key==="layout"||key==="brochure"?["application/pdf"]:key==="video"?["video/mp4","video/webm"]:["image/jpeg","image/png","image/webp"];if(!types.includes(file.type)||file.size>20*1024*1024){setMessage("Unsupported file or file exceeds 20 MB.");return;}setBusy(true);setMessage("");try{const path=crypto.randomUUID()+"."+file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"");const {error}=await supabase.storage.from("venture-media").upload(path,file,{contentType:file.type});if(error)throw error;const {data}=supabase.storage.from("venture-media").getPublicUrl(path);if(key==="images")setRows(prev=>prev.map(v=>v.id===editing?{...v,images:[...(v.images||[]),data.publicUrl]}:v));else change(editing,key,data.publicUrl);}catch(e){setMessage(e.message);}finally{setBusy(false);}};
 const media=(label,key,accept)=><div className="vm-media"><label>{label}<div className="vm-media-line"><input value={key==="images"?(current.images||[]).join(", "):current[key]||""} onChange={e=>change(editing,key,key==="images"?e.target.value.split(",").map(x=>x.trim()):e.target.value)} placeholder={key==="images"?"Image URLs, comma separated":"Enter URL"}/><label className="vm-upload"><Upload size={15}/> Upload<input type="file" accept={accept} disabled={busy} onChange={e=>{upload(key,e.target.files?.[0]);e.target.value="";}}/></label></div></label></div>;
 const field=(label,key,area=false)=> <label>{label}{area?<textarea value={current[key]||""} onChange={e=>change(editing,key,e.target.value)}/>:<input value={current[key]||""} onChange={e=>change(editing,key,e.target.value)}/>}</label>;
 const toggle=(v,key,label)=><label className="vm-toggle"><input type="checkbox" checked={v[key]!==false && !!v[key]} onChange={e=>change(v.id,key,e.target.checked)}/>{label}</label>;
 return <main className="vm"><Link className="vm-back" to="/website-management">← Website Management</Link><header><div><h1>{current?current.name:"Ventures Manager"}</h1>{!current&&<p>Manage venture content, media and website visibility.</p>}</div><div className="vm-actions"><button disabled={busy||!ready} onClick={()=>persist(false)}><Save size={16}/> Save Draft</button><button className="vm-gold" disabled={busy||!ready} onClick={()=>persist(true)}><Upload size={16}/> Publish</button></div></header>{message&&<p role="status">{message}</p>}{current?<><button onClick={()=>setEditing(null)}><ArrowLeft size={16}/> All Ventures</button><div className="vm-edit vm-clean">
<section><h2>Basic Details</h2><div className="vm-fields vm-four">{field("Venture name","name")}{field("Phase","phase")}{field("Location","location")}{field("Property type","category")}</div>{field("Description","description",true)}</section>
<section><h2>Status & Pricing</h2><div className="vm-fields vm-three"><label>Venture status<select value={current.status} onChange={e=>change(editing,"status",e.target.value)}>{statuses.map(x=><option key={x}>{x}</option>)}</select></label>{field("Plot size","sizes")}{field("Pricing information","pricing")}</div></section>
<section><h2>Media & Documents</h2><div className="vm-fields vm-media-grid">{media("Cover image","image","image/jpeg,image/png,image/webp")}{media("Gallery images","images","image/jpeg,image/png,image/webp")}{media("Video","video","video/mp4,video/webm")}{media("Layout PDF","layout","application/pdf")}{media("Brochure","brochure","application/pdf")}</div></section>
<section><h2>Location & Amenities</h2><div className="vm-fields vm-three">{field("Google Maps URL","mapsUrl",true)}{field("Amenities","amenities",true)}{field("Nearby landmarks","landmarks",true)}</div></section>
<section><h2>Website & Plot Access</h2><div className="vm-access vm-access-clean">{[["visible","Show on website"],["featured","Featured on homepage"],["showPlots","Show plots"],["allowPlotDetails","Allow plot details"],["allowPlotBooking","Allow plot booking"]].map(([key,label])=><div key={key}>{toggle(current,key,label)}</div>)}</div></section>
</div></>:<><div className="vm-stats">{[["Total Ventures",rows.length],...statuses.map(x=>[x,rows.filter(v=>v.status===x).length]),["Featured",rows.filter(v=>v.featured&&v.visible!==false).length]].map(([label,n])=><section key={label}><Layers size={24}/><div><strong>{n}</strong><p>{label}</p></div></section>)}</div><div className="vm-toolbar"><div className="vm-actions">{["All",...statuses].map(x=><button key={x} className={filter===x?"vm-gold":""} onClick={()=>setFilter(x)}>{x}</button>)}</div><label className="vm-search"><Search size={17}/><input placeholder="Search ventures" value={search} onChange={e=>setSearch(e.target.value)}/></label><button className="vm-gold" disabled={!ready} onClick={add}><Plus size={18}/> Add Venture</button></div><div className="vm-table"><table><thead><tr>{["Venture Details","Location","Plot Availability","Status","Featured","Visible","Actions"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rows.filter(v=>(filter==="All"||v.status===filter)&&`${v.name} ${v.location}`.toLowerCase().includes(search.toLowerCase())).map(v=><tr key={v.id}><td><div className="vm-detail">{v.image&&<img src={previewUrl(v.image)} alt=""/>}<div><strong>{v.name}</strong><p>{v.phase}</p></div></div></td><td>{v.location}</td><td><Link to="/plots">View inventory</Link></td><td><span className="vm-status" data-status={v.status}>{v.status}</span></td><td>{toggle(v,"featured","Featured")}</td><td>{toggle(v,"visible","Visible")}</td><td><div className="vm-actions"><button onClick={()=>setEditing(v.id)}><Pencil size={15}/> Edit</button><a href={`http://localhost:5173/ventures/${v.id}`} target="_blank" rel="noreferrer"><Eye size={15}/> Preview</a><button onClick={()=>{if(window.confirm("Hide this venture from the website on next publish?"))change(v.id,"visible",false)}}><Archive size={15}/> Archive</button></div></td></tr>)}</tbody></table></div></>}</main>
}
