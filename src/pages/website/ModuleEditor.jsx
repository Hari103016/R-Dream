import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {loadModule,saveModule} from "../../services/websiteManagementService";
import "./WebsiteManagement.css";
export default function ModuleEditor({moduleKey,title,fields}){
 const [data,setData]=useState({}),[busy,setBusy]=useState(true),[ready,setReady]=useState(false),[message,setMessage]=useState(""),[preview,setPreview]=useState(false);
 useEffect(()=>{let active=true;loadModule(moduleKey).then(v=>{if(active){setData(v);setReady(true);}}).catch(e=>{if(active)setMessage(e.message);}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[moduleKey]);
 async function save(publish){setBusy(true);setMessage("");try{await saveModule(moduleKey,data,publish);setMessage(publish?"Published to CMS database.":"Draft saved.");}catch(e){setMessage(e.message);}finally{setBusy(false);}}
 return <main className="wm-page"><Link className="wm-back" to="/website-management">← Website Management</Link><header className="wm-heading"><div><h1>{title}</h1><p>Edit website content and save or publish your changes.</p></div></header><form onSubmit={e=>{e.preventDefault();save(false);}}><fieldset disabled={busy||!ready} className="wm-fields">{fields.map(label=><label key={label}>{label}<textarea rows={2} value={data[label]??""} onChange={e=>setData(old=>({...old,[label]:e.target.value}))}/></label>)}</fieldset><div className="wm-actions"><button type="button" onClick={()=>setPreview(v=>!v)}>Preview data</button><button disabled={busy||!ready} type="submit">Save Draft</button><button disabled={busy||!ready} type="button" onClick={()=>save(true)}>Publish</button></div></form>{message&&<p role="status">{message}</p>}{preview&&<section className="wm-preview">{fields.map(f=><p key={f}><strong>{f}: </strong>{data[f]||"—"}</p>)}</section>}</main>;
}
