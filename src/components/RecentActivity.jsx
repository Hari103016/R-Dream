import {useEffect,useState} from 'react';
import {Activity,Bell,RefreshCw} from 'lucide-react';
import {getNotifications} from '../services/notificationService';
export default function RecentActivities(){
 const [items,setItems]=useState([]),[error,setError]=useState(false),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0);
 useEffect(()=>{let active=true;async function load(){try{const data=await getNotifications();if(active){setItems((data||[]).slice().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,4));setError(false);}}catch(e){if(active)setError(true);}finally{if(active)setLoading(false);}}load();return()=>{active=false;};},[refresh]);
 return <section className="rd-panel rd-activities"><h2><Activity/> Recent Activities <button aria-label="Refresh activities" onClick={()=>{setLoading(true);setRefresh(v=>v+1)}}><RefreshCw size={15}/></button></h2>{loading?<p>Loading activities…</p>:error?<p>Unable to load activities.</p>:!items.length?<p>No recent notifications.</p>:items.map(item=><article key={item.id}><div className="rd-activity-icon"><Bell size={18}/></div><div><strong>{item.title}</strong><p>{item.message}</p><small>{item.created_at?new Date(item.created_at).toLocaleString('en-IN'):''}</small></div></article>)}</section>;
}
