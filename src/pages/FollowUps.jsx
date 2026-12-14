import { useEffect, useMemo, useState } from "react";
import Topbar from "../components/Topbar";
import Sidebar from "../components/Sidebar";
import {
  Eye, Pencil, CalendarClock, RotateCcw, AlertCircle, BellRing, CalendarDays, CheckCircle2, Clock3, MessageCircle,
  Phone, Plus, Search, RefreshCw, Trash2, UserRound, Users, X
} from "lucide-react";
import { supabase } from "../services/supabase";
import "./FollowUps.css";

const EMPTY_FORM = {
  follow_up_name: "",
  customer_id: "",
  follow_up_date: "",
  follow_up_time: "",
  type: "Call",
  status: "Pending",
  notes: "",
};

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0,10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-GB", {day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"});
}
function formatTime(value) {
  if (!value) return "—";
  const [h,m] = value.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? `${String(h%12 || 12).padStart(2,"0")}:${String(m).padStart(2,"0")} ${h>=12?"PM":"AM"}` : value;
}
function istNow() {
  const d = new Date(Date.now()+330*60000).toISOString();
  return {date:d.slice(0,10), time:d.slice(11,16)};
}
function FollowUps() {
  const [editId,setEditId]=useState(null);
  const [mode,setMode]=useState("add");
  const [detail,setDetail]=useState(null);
  const [from,setFrom]=useState("");
  const [to,setTo]=useState("");
  const [now,setNow]=useState(istNow);
  useEffect(()=>{const t=setInterval(()=>setNow(istNow()),15000);return ()=>clearInterval(t);},[]);
  const overdue=x=>x.status==="Pending" && (x.follow_up_date<now.date || (x.follow_up_date===now.date && x.follow_up_time && x.follow_up_time.slice(0,5)<now.time));

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState({ open:false, type:"success", title:"", message:"" });
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const [c, f] = await Promise.all([
      supabase.from("customers").select("id,name,mobile,plot_no").order("name"),
      supabase.from("follow_ups").select("*, customers(name,mobile,plot_no)")
        .order("follow_up_date", { ascending:true })
        .order("follow_up_time", { ascending:true }),
    ]);

    if (c.error) console.error("Customers:", c.error);
    if (f.error) {
      console.error("Follow-ups:", f.error);
      setNotice({ open:true, type:"error", title:"Unable to load follow-ups", message:f.error.message });
    }
    setCustomers(c.data || []);
    setItems(f.data || []);
    setLoading(false);
  }

  function openForm() {
    setEditId(null); setMode("add"); setForm({...EMPTY_FORM,follow_up_date:istNow().date});
    setShowForm(true);
  }

  function edit(x, reschedule=false) {
    setEditId(x.id); setMode(reschedule?"reschedule":"edit");
    setForm({follow_up_name:x.follow_up_name||x.customers?.name||"",customer_id:x.customer_id||"",follow_up_date:x.follow_up_date||istNow().date,follow_up_time:x.follow_up_time?.slice(0,5)||"",type:x.type||"Call",status:reschedule?"Pending":x.status||"Pending",notes:x.notes||""});
    setShowForm(true);
  }
  function closeForm() {
    if (saving) return;
    setShowForm(false);
    setForm(EMPTY_FORM);
  }

  async function save(e) {
    e.preventDefault();
    if (!form.follow_up_name.trim()) {
      setNotice({
        open:true,
        type:"warning",
        title:"Follow-up Name Required",
        message:"Please enter the follow-up person's name before saving.",
      });
      return;
    }
    if (!form.follow_up_date) {
      setNotice({ open:true, type:"warning", title:"Date Required", message:"Please select a follow-up date." });
      return;
    }

    setSaving(true);
    const payload = {
      follow_up_name: form.follow_up_name.trim(),
      customer_id: form.customer_id || null,
      follow_up_date: form.follow_up_date,
      follow_up_time: form.follow_up_time || null,
      type: form.type,
      status: form.status,
      notes: form.notes.trim() || null,
    };
    const query = editId===null ? supabase.from("follow_ups").insert(payload) : supabase.from("follow_ups").update(mode==="reschedule"?{follow_up_date:payload.follow_up_date,follow_up_time:payload.follow_up_time,status:"Pending"}:payload).eq("id",editId);
    const {error}=await query.select("id").single();
    setSaving(false);

    if (error) {
      setNotice({ open:true, type:"error", title:"Unable to Save Follow-up", message:error.message });
      return;
    }

    closeForm();
    await load();
    setNotice({
      open:true,
      type:"success",
      title:editId===null?"Follow-up Saved":"Follow-up Updated",
      message:`${form.follow_up_name.trim()}'s follow-up has been saved successfully.`,
    });
  }

  function remove(id) {
    const item = items.find(x => String(x.id) === String(id));
    const name = item?.follow_up_name || item?.customers?.name || "this follow-up";
    setDeleteTarget({ id, name });
    setNotice({
      open:true, type:"confirm-delete", title:"Delete Follow-up?",
      message:`Are you sure you want to delete ${name}'s follow-up? This action cannot be undone.`,
    });
  }

  async function confirmDelete() {
    if (!deleteTarget?.id) return;
    const target = { ...deleteTarget };
    setNotice(x => ({ ...x, open:false }));

    const { error } = await supabase.from("follow_ups").delete().eq("id", target.id).select("id").single();
    if (error) {
      setDeleteTarget(null);
      setNotice({ open:true, type:"error", title:"Delete Failed", message:error.message });
      return;
    }

    setDeleteTarget(null);
    await load();
    setNotice({
      open:true, type:"success", title:"Follow-up Deleted",
      message:`${target.name}'s follow-up has been deleted successfully.`,
    });
  }

  async function complete(id, status="Completed") {
    if(saving)return; setSaving(true);
    const item = items.find(x => String(x.id) === String(id));
    const { error } = await supabase.from("follow_ups").update({ status }).eq("id", id).select("id").single();
    setSaving(false);
    if (error) {
      setNotice({ open:true, type:"error", title:"Update Failed", message:error.message });
      return;
    }
    await load();
    setNotice({
      open:true, type:"success", title:"Follow-up Updated",
      message:`${item?.follow_up_name || item?.customers?.name || "The customer"}'s follow-up is now ${status.toLowerCase()}.`,
    });
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(x => (!from || x.follow_up_date>=from) && (!to || x.follow_up_date<=to) && (statusFilter === "All" || x.status === statusFilter) && (typeFilter === "All" || x.type === typeFilter) && (!q || [
      x.follow_up_name, x.customers?.name, x.customers?.mobile, x.customers?.plot_no,
      x.type, x.status, x.notes
    ].filter(Boolean).some(v => String(v).toLowerCase().includes(q))));
  }, [items, search, statusFilter, typeFilter, from, to]);
  useEffect(() => setPage(1), [search, statusFilter, typeFilter, from, to]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 5));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * 5, currentPage * 5);

  const stats = useMemo(() => {
    const today = now.date;
    return {
      total:items.length,
      pending:items.filter(x=>x.status==="Pending").length,
      completed:items.filter(x=>x.status==="Completed").length,
      today:items.filter(x=>x.follow_up_date===today).length,
      overdue:items.filter(overdue).length,
      upcoming:items.filter(x=>x.status==="Pending" && x.follow_up_date>today).length,
    };
  }, [items,now]);

  function typeIcon(type) {
    if (type === "WhatsApp") return <MessageCircle size={15}/>;
    if (type === "Meeting") return <Users size={15}/>;
    return <Phone size={15}/>;
  }

  return (
    <>
    <Topbar setSidebarOpen={setSidebarOpen}/>
    <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen}/>
    <div className="main-content"><div className="rdv3-followups-page rdv3-fu-reference" data-followups-version="reference-v3">
      <section className="rdv3-followups-hero">
        <div className="rdv3-fu-heading"><div className="rdv3-fu-heading-icon"><CalendarDays size={30}/></div><div>
          <h1>Follow-ups</h1>
          <p>Schedule, track and manage customer follow-ups.</p>
        </div></div>
        <button className="rdv3-followups-primary" type="button" onClick={openForm}><Plus size={18}/> Add Follow-up</button>
      </section>

      <section className="rdv3-followups-stats">
        {[
          ["blue", <Users size={26}/>, "Total Follow-ups", stats.total],
          ["orange", <Clock3 size={26}/>, "Pending", stats.pending],
          ["green", <CheckCircle2 size={26}/>, "Completed", stats.completed],
          ["purple", <CalendarDays size={26}/>, "Today", stats.today],
          ["red", <AlertCircle size={26}/>, "Overdue", stats.overdue],
          ["teal", <CalendarClock size={26}/>, "Upcoming", stats.upcoming],
        ].map(([color,icon,label,value]) => (
          <div className="rdv3-followup-stat" key={label}>
            <div className={`rdv3-followup-stat-icon ${color}`}>{icon}</div>
            <div><span>{label}</span><strong>{value}</strong></div>
          </div>
        ))}
      </section>

      <section className="rdv3-followups-panel">
        <div className="rdv3-followups-toolbar">
          <div className="rdv3-followups-search">
            <Search size={19}/>
            <input placeholder="Search customer, mobile, plot or status..." value={search}
              onChange={e=>setSearch(e.target.value)}/>
            {search && <button type="button" onClick={()=>setSearch("")}><X size={15}/></button>}
          </div>
          <select aria-label="Status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>{["All","Pending","Completed","Missed"].map(v=><option key={v} value={v}>{v === "All" ? "All Status" : v}</option>)}</select>
          <select aria-label="Type" value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}>{["All","Call","WhatsApp","Meeting"].map(v=><option key={v} value={v}>{v === "All" ? "All Types" : v}</option>)}</select>
          <label className="fu-date-filter">From<input aria-label="From date" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="fu-date-filter">To<input aria-label="To date" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><button className="rdv3-followups-secondary" onClick={()=>{setFrom("");setTo("");setSearch("");setStatusFilter("All");setTypeFilter("All");setPage(1);}}><RefreshCw size={16}/> Reset</button>
        </div>

        {loading ? (
          <div className="rdv3-followups-empty"><BellRing size={34}/><h3>Loading follow-ups...</h3></div>
        ) : filtered.length === 0 ? (
          <div className="rdv3-followups-empty">
            <div className="rdv3-followups-empty-icon"><BellRing size={28}/></div>
            <h3>{search ? "No matching follow-ups" : "No follow-ups yet"}</h3>
            <p>{search ? "Try another customer, plot or status." : "Add your first customer follow-up to get started."}</p>
            {!search && <button className="rdv3-followups-primary" type="button" onClick={openForm}><Plus size={17}/> Add Follow-up</button>}
          </div>
        ) : (
          <div className="rdv3-followups-table-wrap">
            <table className="rdv3-followups-table">
              <thead><tr>
                <th>#</th><th>Customer</th><th>Plot</th><th>Date</th><th>Time</th>
                <th>Type</th><th>Status</th><th>Notes</th><th>Action</th>
              </tr></thead>
              <tbody>
                {visible.map(x => (
                  <tr key={x.id}><td className="rdv3-fu-index">{filtered.indexOf(x)+1}</td>
                    <td><div className="rdv3-followup-customer">
                      <div className="rdv3-followup-avatar" style={{background: ["#1262bd", "#7041b4", "#078c5c", "#b57b08"][filtered.indexOf(x)%4]}}>{(x.follow_up_name || x.customers?.name || "Unknown").trim().split(/\s+/).slice(0,2).map(n=>n[0]).join("").toUpperCase()}</div>
                      <div><strong>{x.follow_up_name || x.customers?.name || "Unknown"}</strong><small>{x.customers?.mobile || "Manual follow-up"}</small></div>
                    </div></td>
                    <td data-label="Plot"><span className="rdv3-followup-plot">{x.customers?.plot_no ? `#${x.customers.plot_no}` : "—"}</span></td>
                    <td data-label="Date"><span className="rdv3-followup-date"><CalendarDays size={15}/>{formatDate(x.follow_up_date)}</span></td>
                    <td data-label="Time"><span className="rdv3-followup-time"><Clock3 size={15}/>{formatTime(x.follow_up_time)}</span></td>
                    <td data-label="Type"><span className={`rdv3-followup-type ${String(x.type).toLowerCase()}`}>{typeIcon(x.type)}{x.type}</span></td>
                    <td data-label="Status"><span className={`rdv3-followup-status ${String(x.status).toLowerCase()}`}>{x.status}</span>{overdue(x)&&<small className="fu-overdue">Overdue</small>}</td>
                    <td data-label="Notes"><span className="rdv3-followup-notes">{x.notes || "—"}</span></td>
                    <td><div className="rdv3-followup-actions">
                      <button className="fu-view" title="View details" aria-label="View details" onClick={()=>setDetail(x)}><Eye size={16}/><span>View</span></button>
                      <button className="fu-edit" title="Edit" aria-label="Edit" onClick={()=>edit(x)}><Pencil size={16}/><span>Edit</span></button>
                      <button className="fu-reschedule" title="Reschedule" aria-label="Reschedule" onClick={()=>edit(x,true)}><CalendarClock size={16}/><span>Reschedule</span></button>
                      {x.status!=="Completed" && <button disabled={saving} className="rdv3-followup-complete" title="Complete" onClick={()=>complete(x.id)}><CheckCircle2 size={16}/><span>Complete</span></button>}
                      {x.status!=="Pending" && <button disabled={saving} className="rdv3-followup-complete" title="Reopen" onClick={()=>complete(x.id,"Pending")}><RotateCcw size={16}/><span>Reopen</span></button>}
                      {x.status!=="Missed" && <button disabled={saving} className="fu-missed" title="Mark missed" onClick={()=>complete(x.id,"Missed")}><AlertCircle size={16}/><span>Missed</span></button>}
                      <button className="rdv3-followup-delete" title="Delete" onClick={()=>remove(x.id)}><Trash2 size={16}/><span>Delete</span></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filtered.length > 0 && <div className="rdv3-fu-pagination"><small>Showing {(currentPage-1)*5+1}–{Math.min(currentPage*5,filtered.length)} of {filtered.length} follow-ups</small><div><button disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>‹</button><span>{currentPage} / {pageCount}</span><button disabled={currentPage===pageCount} onClick={()=>setPage(currentPage+1)}>›</button></div></div>}
      </section>

      {showForm && (
        <div className="rdv3-followups-modal-overlay" onMouseDown={closeForm}>
          <div className="rdv3-followups-modal fu-royal-modal" role="dialog" aria-modal="true" aria-label="Follow-up form" onMouseDown={e=>e.stopPropagation()}>
            <div className="rdv3-followups-modal-header">
              <h2>{mode==="add"?<Plus size={24}/>:mode==="reschedule"?<CalendarClock size={24}/>:<Pencil size={24}/>} {mode==="add"?"Add Follow-up":mode==="reschedule"?"Reschedule Follow-up":"Edit Follow-up"}</h2>
              <button className="rdv3-followups-close" type="button" onClick={closeForm}><X size={19}/></button>
            </div>
            <form className="rdv3-followups-form" onSubmit={save}>
              
              <div className="rdv3-followups-form-grid">
                <label className="rdv3-followups-field full"><span>Follow-up Name <b>*</b></span>
                  <div className="rdv3-followups-input-icon">
                    <UserRound size={16}/>
                    <input
                      type="text"
                      placeholder="Enter follow-up person's name manually"
                      disabled={mode==="reschedule"} value={form.follow_up_name}
                      onChange={e=>setForm({...form,follow_up_name:e.target.value})}
                      autoFocus
                    />
                  </div>
                </label>

                <label className="rdv3-followups-field full"><span>Existing Customer (Optional)</span>
                  <select disabled={mode==="reschedule"} value={form.customer_id} onChange={e=>setForm({...form,customer_id:e.target.value})}>
                    <option value="">Select existing customer</option>
                    {customers.map(c=><option key={c.id} value={c.id}>{c.name} — Plot {c.plot_no} — {c.mobile}</option>)}
                  </select>
                  
                </label>
                <label className="rdv3-followups-field"><span>Date <b>*</b></span>
                  <div className="rdv3-followups-input-icon"><CalendarDays size={16}/><input type="date" value={form.follow_up_date} onChange={e=>setForm({...form,follow_up_date:e.target.value})}/></div>
                </label>
                <label className="rdv3-followups-field"><span>Time</span>
                  <div className="rdv3-followups-input-icon"><Clock3 size={16}/><input type="time" value={form.follow_up_time} onChange={e=>setForm({...form,follow_up_time:e.target.value})}/></div>
                </label>
                <label className="rdv3-followups-field"><span>Type</span>
                  <select disabled={mode==="reschedule"} value={form.type} onChange={e=>setForm({...form,type:e.target.value})}><option>Call</option><option>WhatsApp</option><option>Meeting</option></select>
                </label>
                <label className="rdv3-followups-field"><span>Status</span>
                  <select disabled={mode==="reschedule"} value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option>Pending</option><option>Completed</option><option>Missed</option></select>
                </label>
                <label className="rdv3-followups-field full"><span>Notes</span>
                  <textarea placeholder="Add discussion points, requirements or next steps..." disabled={mode==="reschedule"} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/>
                </label>
              </div>
              <div className="rdv3-followups-modal-footer">
                <button className="rdv3-followups-secondary" type="button" onClick={closeForm} disabled={saving}>Cancel</button>
                <button className="rdv3-followups-primary" type="submit" disabled={saving}><CheckCircle2 size={18}/>{saving ? "Saving..." : mode==="add"?"Save Follow-up":"Update Follow-up"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detail && (
        <div className="rdv3-followups-modal-overlay" onMouseDown={()=>setDetail(null)}>
          <div className="rdv3-followups-modal fu-royal-modal fu-royal-view" role="dialog" aria-modal="true" aria-label="View Follow-up" onMouseDown={e=>e.stopPropagation()}>
            <div className="rdv3-followups-modal-header"><h2><Eye size={24}/> View Follow-up</h2><button type="button" aria-label="Close" className="rdv3-followups-close" onClick={()=>setDetail(null)}><X size={19}/></button></div>
            <div className="fu-view-body">
              <div className="fu-view-person"><div className="fu-view-avatar">{String(detail.follow_up_name || detail.customers?.name || "Unknown").trim().split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase()}</div><div className="fu-view-name"><strong>{detail.follow_up_name || detail.customers?.name || "Unknown"}</strong><small><UserRound size={14}/> {detail.customer_id ? "Linked customer" : "Manual follow-up"}</small></div><span className={`rdv3-followup-status ${String(detail.status).toLowerCase()}`}>{detail.status==="Completed"?<CheckCircle2 size={14}/>:detail.status==="Missed"?<AlertCircle size={14}/>:<Clock3 size={14}/>} {detail.status}</span></div>
              <div className="fu-view-grid">{[[Phone,"Mobile",detail.customers?.mobile],[Users,"Customer",detail.customers?.name],[UserRound,"Plot",detail.customers?.plot_no],[CalendarDays,"Follow-up Date",formatDate(detail.follow_up_date)],[Clock3,"Time",formatTime(detail.follow_up_time)],[Phone,"Type",detail.type]].map(([Icon,label,value])=><div className="fu-view-field" key={label}><span className="fu-view-icon"><Icon size={19}/></span><div><small>{label}</small><p>{value || "—"}</p></div></div>)}</div>
              <div className="fu-view-notes"><small>Notes</small><p>{detail.notes || "—"}</p></div>
            </div>
            <div className="rdv3-followups-modal-footer"><button type="button" className="rdv3-followups-primary" onClick={()=>{edit(detail);setDetail(null);}}><Pencil size={17}/> Edit Follow-up</button></div>
          </div>
        </div>
      )}
      {notice.open && (
        <div className="rdv3-follow-notice-overlay" onMouseDown={()=>{setDeleteTarget(null);setNotice(x=>({...x,open:false}))}}>
          <div className={`rdv3-follow-notice-modal ${notice.type}`} onMouseDown={e=>e.stopPropagation()}>
            <div className="rdv3-follow-notice-glow"/>
            <div className="rdv3-follow-notice-icon">
              {notice.type==="success" && <CheckCircle2 size={28}/>}
              {notice.type==="warning" && <Clock3 size={28}/>}
              {notice.type==="error" && <X size={28}/>}
              {notice.type==="confirm-delete" && <Trash2 size={28}/>}
            </div>
            <div className="rdv3-follow-notice-content">
              <div className="rdv3-follow-notice-label">
                {notice.type==="success" ? "R DREAM CRM" : notice.type==="confirm-delete" ? "CONFIRM ACTION" : notice.type==="warning" ? "ACTION REQUIRED" : "SYSTEM ERROR"}
              </div>
              <h3>{notice.title}</h3><p>{notice.message}</p>
              {notice.type==="confirm-delete" ? (
                <div className="rdv3-follow-notice-actions">
                  <button className="rdv3-follow-notice-cancel" type="button" onClick={()=>{setDeleteTarget(null);setNotice(x=>({...x,open:false}))}}>Cancel</button>
                  <button className="rdv3-follow-notice-delete" type="button" onClick={confirmDelete}><Trash2 size={16}/> Delete Follow-up</button>
                </div>
              ) : (
                <button className="rdv3-follow-notice-ok" type="button" onClick={()=>setNotice(x=>({...x,open:false}))}><CheckCircle2 size={17}/> Continue</button>
              )}
            </div>
            <button className="rdv3-follow-notice-close" type="button" onClick={()=>{setDeleteTarget(null);setNotice(x=>({...x,open:false}))}}><X size={17}/></button>
          </div>
        </div>
      )}
    </div></div></>
  );
}

export default FollowUps;
