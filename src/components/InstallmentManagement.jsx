import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarClock, CalendarDays, IndianRupee, AlertCircle, CheckCircle2,
  Plus, RefreshCw, Search, X, Wallet, MessageCircle, Pencil, Ban, Check,
} from "lucide-react";
import { toast } from "react-toastify";
import { useSuccessPopup } from "../context/SuccessPopupContext";
import AddPaymentModal from "./AddPaymentModal";
import {
  getInstallmentManagement, createInstallmentPlan, rescheduleInstallment,
  cancelInstallmentPlan, getInstallmentCustomer,
} from "../services/installmentService";
import "./InstallmentManagement.css";

const money = value => value == null ? "—" :
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR",
    minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(value));
const paise = value => Math.round(Number(value) * 100);
const day = () => {
  const fields = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const get = type => fields.find(x => x.type === type)?.value;
  return [get("year"), get("month"), get("day")].join("-");
};
const shiftDays = (date, days) => {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0,10);
};
const shiftMonths = (date, months) => {
  const [y,m,d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y,m-1+months,1));
  const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth()+1,0)).getUTCDate();
  next.setUTCDate(Math.min(d,last));
  return next.toISOString().slice(0,10);
};
const displayDate = date => date ? new Date(date + "T00:00:00Z")
  .toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}) : "—";

function Dialog({title, description, onClose, saving, children}) {
  const root = useRef(null);
  useEffect(() => {
    const old = document.body.style.overflow;
    const previous = document.activeElement;
    document.body.style.overflow = "hidden";
    root.current?.querySelector("input,select,button")?.focus();
    return () => { document.body.style.overflow = old; previous?.focus(); };
  }, []);
  useEffect(() => {
    function handle(e) {
      if (e.key === "Escape" && !saving) onClose();
      if (e.key === "Tab" && root.current) {
        const all = [...root.current.querySelectorAll("button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)")];
        if (!all.length) return;
        if (e.shiftKey && document.activeElement === all[0]) { e.preventDefault(); all.at(-1).focus(); }
        if (!e.shiftKey && document.activeElement === all.at(-1)) { e.preventDefault(); all[0].focus(); }
      }
    }
    window.addEventListener("keydown",handle);
    return () => window.removeEventListener("keydown",handle);
  },[onClose,saving]);
  return createPortal(
    <div className="rdim-overlay" onMouseDown={e => {
      if (e.target === e.currentTarget && !saving) onClose();
    }}>
      <section ref={root} className="rdim-dialog" role="dialog" aria-modal="true" aria-labelledby="rdim-dialog-title">
        <header><span className="rdim-modal-icon"><CalendarClock size={24}/></span>
          <div><h2 id="rdim-dialog-title">{title}</h2><p>{description}</p></div>
          <button type="button" className="rdim-icon-btn" disabled={saving} aria-label="Close" onClick={onClose}><X size={20}/></button>
        </header>
        {children}
      </section>
    </div>,document.body);
}

function PlanDialog({ customers, onClose, onSaved }) {
  const showSuccess = useSuccessPopup();
  const [customerId,setCustomerId] = useState("");
  const [firstDate,setFirstDate] = useState(day);
  const [count,setCount] = useState("3");
  const [entries,setEntries] = useState([]);
  const [saving,setSaving] = useState(false);
  const customer = customers.find(c => String(c.id)===customerId);
  const balance = Number(customer?.balance || 0);
  const target = paise(balance);
  const sum = entries.reduce((n,r) => n+paise(r.amount),0);
  const valid = !!customer && entries.length>0 && sum===target &&
    entries.every((r,i) => /^\d{4}-\d{2}-\d{2}$/.test(r.due_date) &&
      r.due_date>=day() && (i===0 || r.due_date>entries[i-1].due_date) &&
      Number(r.amount)>0 && /^\d+(\.\d{1,2})?$/.test(String(r.amount)));

  function generate(c=customer,n=Number(count),date=firstDate) {
    const cents=paise(c?.balance || 0);
    if (!c || !Number.isInteger(n) || n<1 || n>60 || cents<n || !date || date<day()) {
      setEntries([]);
      return;
    }
    const base=Math.floor(cents/n);
    const extra=cents%n;
    setEntries(Array.from({length:n},(_,i) => ({
      due_date:shiftMonths(date,i), amount:((base+(i<extra?1:0))/100).toFixed(2),
    })));
  }

  function changeEntry(index,key,value) {
    setEntries(prev => prev.map((r,i) => i===index ? {...r,[key]:value} : r));
  }
  async function submit(e) {
    e.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    try {
      await createInstallmentPlan(customer.id,target/100,entries.map(x=>({...x,amount:Number(x.amount)})));
      onClose();
      showSuccess("Installment Plan Created Successfully!", "add");
      onSaved();
    } catch (error) {
      toast.error(error.message || "Unable to create installment plan");
    } finally { setSaving(false); }
  }
  return <Dialog title="Create Installment Plan" description="Split the remaining plot balance into scheduled payments." onClose={onClose} saving={saving}>
    <form onSubmit={submit}>
      <div className="rdim-modal-body">
        <fieldset disabled={saving} className="rdim-fields">
          <label className="rdim-wide">Select Customer
            <select required value={customerId} onChange={e => {
              const id=e.target.value; setCustomerId(id);
              generate(customers.find(c=>String(c.id)===id));
            }}>
              <option value="">Choose a customer</option>
              {customers.map(c => <option key={c.id} value={c.id}>{c.name} — Plot {c.plot_no || "—"} — {money(c.balance)}</option>)}
            </select>
          </label>
          <label>Number of installments<input type="number" min="1" max="60" required value={count}
            onChange={e=>{setCount(e.target.value);generate(customer,Number(e.target.value));}}/></label>
          <label>First due date<input type="date" min={day()} required value={firstDate}
            onChange={e=>{setFirstDate(e.target.value);generate(customer,Number(count),e.target.value);}}/></label>
        </fieldset>
        {customer && <div className="rdim-plan-summary"><div><small>Remaining balance</small><strong>{money(balance)}</strong></div>
          <div><small>Scheduled total</small><strong className={sum===target?"rdim-green":"rdim-red"}>{money(sum/100)}</strong></div></div>}
        {entries.length>0 && <>
          <div className="rdim-schedule-heading"><strong>Installment schedule</strong>
            <button type="button" className="rdim-secondary" disabled={saving} onClick={()=>generate()}><RefreshCw size={15}/> Reset equal split</button></div>
          <div className="rdim-edit-schedule">
            <div className="rdim-edit-row rdim-edit-head"><span>No.</span><span>Due date</span><span>Amount (₹)</span></div>
            {entries.map((r,i)=><div className="rdim-edit-row" key={i}>
              <span>{String(i+1).padStart(2,"0")}</span>
              <input aria-label={"Due date for installment "+(i+1)} type="date" min={i?shiftDays(entries[i-1].due_date || day(),1):day()} required disabled={saving} value={r.due_date} onChange={e=>changeEntry(i,"due_date",e.target.value)}/>
              <input aria-label={"Amount for installment "+(i+1)} type="number" min="0.01" step="0.01" required disabled={saving} value={r.amount} onChange={e=>changeEntry(i,"amount",e.target.value)}/>
            </div>)}
          </div>
          {sum!==target && <p className="rdim-red">Scheduled payments must equal {money(balance)}.</p>}
        </>}
        {customer && !entries.length && <p className="rdim-note">Enter a valid date and installment count. Each installment must be at least one paise.</p>}
        <p className="rdim-note">Payments recorded through your existing payment form are applied to the oldest installments first.</p>
      </div>
      <footer><button type="button" className="rdim-secondary" onClick={onClose} disabled={saving}>Cancel</button><button className="rdim-primary" disabled={!valid||saving}><Check size={18}/>{saving?"Saving…":"Create Plan"}</button></footer>
    </form>
  </Dialog>;
}

function ActionDialog({action,onClose,onSaved}) {
  const showSuccess=useSuccessPopup();
  const [date,setDate]=useState(() => action.row.due_date<day()?day():action.row.due_date);
  const [saving,setSaving]=useState(false);
  const cancel=action.type==="cancel";
  async function submit(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      if (cancel) await cancelInstallmentPlan(action.row.plan_id);
      else await rescheduleInstallment(action.row.id,date);
      onClose();
      showSuccess(cancel?"Installment Plan Cancelled Successfully!":"Installment Rescheduled Successfully!","update");
      onSaved();
    } catch(error) { toast.error(error.message || "Unable to update plan"); }
    finally { setSaving(false); }
  }
  return <Dialog title={cancel?"Cancel Installment Plan":"Reschedule Installment"} description={action.row.name+" • Plot "+(action.row.plot_no||"—")} onClose={onClose} saving={saving}>
    <form onSubmit={submit}>
      <div className="rdim-modal-body">{cancel ?
        <p>This stops tracking the entire current schedule. Your recorded payments and customer balance will not be changed. You can create a new schedule for the remaining balance.</p> :
        <label>New due date<input type="date" required min={day()} disabled={saving} value={date} onChange={e=>setDate(e.target.value)}/></label>}
      </div>
      <footer><button type="button" className="rdim-secondary" onClick={onClose} disabled={saving}>Back</button>
        <button type="submit" className={cancel?"rdim-danger":"rdim-primary"} disabled={saving}>{saving?"Saving…":cancel?"Cancel Plan":"Save Due Date"}</button></footer>
    </form>
  </Dialog>;
}

export default function InstallmentManagement() {
  const [data,setData]=useState({customers:[],rows:[]});
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [search,setSearch]=useState("");
  const [status,setStatus]=useState("All");
  const [create,setCreate]=useState(false);
  const [action,setAction]=useState(null);
  const [paymentCustomer,setPaymentCustomer]=useState(null);
  const [openingPayment,setOpeningPayment]=useState(false);
  const request=useRef(0);
  const mounted=useRef(true);

  const load=useCallback(async(showLoading=true)=>{
    const current=++request.current;
    if(showLoading)setLoading(true);
    try {
      const result=await getInstallmentManagement();
      if(mounted.current && current===request.current) {setData(result||{customers:[],rows:[]});setError("");}
    } catch(e) {
      if(mounted.current && current===request.current) setError(e.message||"Unable to load installments");
    } finally {if(mounted.current && current===request.current)setLoading(false);}
  },[]);
  useEffect(()=>{
    mounted.current=true;
    load();
    const refresh=()=>load(false);
    const timer=window.setInterval(refresh,30000);
    window.addEventListener("focus",refresh);
    return ()=>{mounted.current=false;request.current++;window.clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[load]);

  const rows=data.rows||[];
  const due30=shiftDays(day(),30);
  const stats=useMemo(()=>{
    const active=rows.filter(r=>!r.cancelled_at && r.status!=="Paid");
    const sum=predicate=>active.filter(predicate).reduce((n,r)=>n+paise(r.outstanding||0),0)/100;
    return {
      plans:new Set(active.map(r=>r.plan_id)).size,
      today:sum(r=>r.status==="Due Today"),
      overdue:sum(r=>r.status==="Overdue"),
      upcoming:sum(r=>r.status==="Upcoming" && r.due_date<=due30),
      review:new Set(active.filter(r=>r.needs_review).map(r=>r.plan_id)).size,
    };
  },[rows,due30]);
  const filtered=useMemo(()=>{
    const q=search.trim().toLowerCase();
    return rows.filter(r=>
      (status==="All"?r.status!=="Cancelled":status==="Partial"?Number(r.allocated)>0&&Number(r.outstanding)>0:r.status===status) &&
      [r.name,r.mobile,r.plot_no,r.customer_id].some(x=>String(x??"").toLowerCase().includes(q)));
  },[rows,search,status]);

  async function record(row) {
    if(openingPayment)return;
    setOpeningPayment(true);
    try {
      const c=await getInstallmentCustomer(row.customer_id);
      if(Number(c.balance)<=0) {toast.info("This customer has no remaining property balance.");load();return;}
      if(mounted.current)setPaymentCustomer(c);
    }catch(e){toast.error(e.message||"Unable to open payment form");}
    finally{if(mounted.current)setOpeningPayment(false);}
  }
  function remind(row) {
    const raw=String(row.mobile||"").replace(/[\s()+-]/g,"");
    const number=/^[6-9]\d{9}$/.test(raw)?"91"+raw:/^91[6-9]\d{9}$/.test(raw)?raw:null;
    if(!number){toast.warning("A valid Indian mobile number is required.");return;}
    const message="Hello "+row.name+", this is a reminder from R Dream Infra Developers. Your scheduled plot installment balance is "+money(row.outstanding)+", due on "+displayDate(row.due_date)+". Please contact our office for payment details. If already paid, kindly disregard this reminder.";
    window.open("https://wa.me/"+number+"?text="+encodeURIComponent(message),"_blank","noopener,noreferrer");
  }

  return <section className="rdim-page">
    <div className="rdim-heading"><div><h2><CalendarClock size={24}/> Installment Management</h2><p>Manage payment schedules and upcoming collections.</p></div>
      <div className="rdim-actions"><button className="rdim-secondary" type="button" onClick={()=>load()} disabled={loading}><RefreshCw size={17}/> Refresh</button>
        <button className="rdim-primary" type="button" onClick={()=>setCreate(true)} disabled={loading||!!error||!data.customers?.length}><Plus size={20}/> Create Plan</button></div></div>
    <div className="rdim-metrics">
      {[["Active Plans",stats.plans,CalendarDays,"blue"],["Due Today",money(stats.today),CalendarClock,"gold"],["Overdue Amount",money(stats.overdue),AlertCircle,"red"],["Upcoming • 30 Days",money(stats.upcoming),IndianRupee,"green"]].map(([label,value,Icon,tone])=>
        <article key={label} className={"rdim-metric "+tone}><span><Icon size={23}/></span><div><small>{label}</small><strong>{loading||error?"—":value}</strong></div></article>)}
    </div>
    {!loading&&!error&&stats.review>0&&<div className="rdim-warning"><AlertCircle size={18}/> {stats.review} plan(s) need review because customer totals changed or no longer reconcile. Cancel and recreate the plan after checking the customer records.</div>}
    <div className="rdim-panel">
      <div className="rdim-toolbar">
        <label className="rdim-search"><Search size={19}/><input aria-label="Search installments" placeholder="Search customer, mobile or plot..." value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <select aria-label="Filter installments by status" value={status} onChange={e=>setStatus(e.target.value)}>
          {["All","Upcoming","Due Today","Overdue","Partial","Paid","Needs Review","Cancelled"].map(s=><option key={s} value={s}>{s==="All"?"All active statuses":s}</option>)}
        </select>
        <button className="rdim-secondary" type="button" onClick={()=>{setSearch("");setStatus("All");}}>Reset</button>
      </div>
      <div className="rdim-table-title"><h3><Wallet size={18}/> Installment Schedule</h3><span>{!loading&&!error?filtered.length+" records":""}</span></div>
      {loading?<div className="rdim-empty">Loading installments…</div>:error?<div role="alert" className="rdim-empty rdim-red">{error}<br/>Check the Phase 3 SQL migration and admin access, then refresh.</div>:
        !filtered.length?<div className="rdim-empty"><CalendarClock size={35}/><strong>{rows.length?"No matching installments":"No installment plans yet"}</strong><p>{rows.length?"Change your search or status filter.":data.customers?.length?"Create a plan for a customer with an outstanding balance.":"No eligible customers with an outstanding balance."}</p></div>:
        <div className="rdim-table-wrap"><table><thead><tr>{["Customer / Plot","Installment","Due Date","Amount","Received","Balance","Status","Actions"].map(v=><th key={v}>{v}</th>)}</tr></thead>
          <tbody>{filtered.map(r=>{
            const actionable=!r.cancelled_at&&!r.needs_review&&Number(r.outstanding)>0;
            return <tr key={r.id}><td><strong>{r.name}</strong><small>Plot {r.plot_no||"—"} · {r.mobile||"—"}</small></td>
              <td>#{r.installment_no}</td><td>{displayDate(r.due_date)}</td><td>{money(r.amount)}</td>
              <td className="rdim-green">{money(r.allocated)}</td><td className={Number(r.outstanding)>0?"rdim-red":""}>{money(r.outstanding)}</td>
              <td><span className={"rdim-status "+r.status.toLowerCase().replaceAll(" ","-")}>{r.status}</span>{Number(r.allocated)>0&&Number(r.outstanding)>0&&<small>Partially paid</small>}</td>
              <td><div className="rdim-row-actions">
                {actionable&&<><button type="button" className="rdim-pay" disabled={openingPayment} onClick={()=>record(r)} title="Record customer payment"><IndianRupee size={15}/> Pay</button>
                  <button type="button" className="rdim-whatsapp" onClick={()=>remind(r)} aria-label="Open WhatsApp reminder" title="Open WhatsApp reminder"><MessageCircle size={16}/></button>
                  {Number(r.allocated)===0&&<button type="button" className="rdim-icon-btn" onClick={()=>setAction({type:"reschedule",row:r})} aria-label="Reschedule installment" title="Reschedule"><Pencil size={15}/></button>}</>}
                {!r.cancelled_at&&<button type="button" className="rdim-cancel-icon" onClick={()=>setAction({type:"cancel",row:r})} aria-label="Cancel entire plan" title="Cancel entire plan"><Ban size={16}/></button>}
                {r.status==="Paid"&&<CheckCircle2 size={17} className="rdim-green"/>}
              </div></td></tr>;
          })}</tbody></table></div>}
    </div>
    <p className="rdim-note">Received amounts are allocated from changes in the customer’s recorded balance, oldest installment first. WhatsApp opens a draft; review it before sending.</p>
    {create&&<PlanDialog customers={data.customers||[]} onClose={()=>setCreate(false)} onSaved={load}/>}
    {action&&<ActionDialog action={action} onClose={()=>setAction(null)} onSaved={load}/>}
    {paymentCustomer&&<AddPaymentModal customer={paymentCustomer} onClose={()=>{setPaymentCustomer(null);load();}}/>}
  </section>;
}
