import { useEffect, useMemo, useState } from "react";
import { Building2, IndianRupee, Wallet, Clock3, RefreshCw, Download, AlertTriangle, PieChart } from "lucide-react";
import * as XLSX from "xlsx";
import {
  getVenturePerformanceData, buildVentureReport, initialPeriod,
  indiaDate, ventureName, UNASSIGNED, rupees, formatRupees as money,
} from "../services/venturePerformanceService";
import "./VenturePerformance.css";

const amountLabel = value => money(value);
const monthLabel = month => {
  const d=new Date(month+"-01T00:00:00Z");
  return d.toLocaleDateString("en-IN",{month:"short",year:"numeric",timeZone:"UTC"});
};
const percent = (n,d) => d ? n/d*100 : 0;
const pct = (n,d) => percent(n,d).toFixed(1)+"%";
const STATUS = [["available","Available"],["reserved","Reserved"],["booked","Booked"],["sold","Sold"],["other","Other"]];

function Metric({label, value, icon:Icon, tone}) {
  return <article className={"rdvp-metric "+tone}>
    <span className="rdvp-metric-icon"><Icon size={24}/></span>
    <div><small>{label}</small><strong>{value}</strong></div>
  </article>;
}
function VentureCard({row}) {
  const committed=row.booked+row.sold;
  return <article className="rdvp-venture-card">
    <div className="rdvp-venture-title"><div><h3>{row.label}</h3><small>{row.totalPlots} plots · {row.customers} customer records</small></div>
      {row.id===UNASSIGNED?<span className="rdvp-state caution">Review</span>:row.totalPlots===0?<span className="rdvp-state">No plots</span>:row.available>0?<span className="rdvp-state available">Available</span>:row.sold===row.totalPlots?<span className="rdvp-state sold">Sold out</span>:row.booked+row.sold===row.totalPlots?<span className="rdvp-state booked">Fully allocated</span>:<span className="rdvp-state caution">No available plots</span>}</div>
    <div className="rdvp-count-grid">
      {STATUS.map(([key,label])=>(key!=="other" || row.other>0)&&<div key={key} className={"rdvp-count "+key}><small>{label}</small><strong>{row[key]}</strong></div>)}
    </div>
    <div className="rdvp-progress" role="img" aria-label={STATUS.map(([key,label])=>label+" "+row[key]).join(", ")}>
      {row.totalPlots?STATUS.map(([key])=>row[key]>0&&<span key={key} className={key} style={{width:percent(row[key],row.totalPlots)+"%"}}/>):<span className="other" style={{width:"100%"}}/>}
    </div>
    <div className="rdvp-progress-label"><span>Booked + sold</span><strong>{pct(committed,row.totalPlots)}</strong></div>
    <div className="rdvp-card-finance">
      <div><span>Agreed value</span><b>{money(row.agreed)}</b></div>
      <div><span>Property paid</span><b className="rdvp-positive">{money(row.propertyPaid)}</b></div>
      <div><span>Property balance</span><b className="rdvp-negative">{money(row.balance)}</b></div>
      <div><span>Period collections</span><b>{money(row.collections)}</b></div>
    </div>
    <div className="rdvp-registration"><span>Registration: <b>{row.registrationCompleted}</b> completed</span><span>{row.registrationPending} pending{row.registrationOther>0?" · "+row.registrationOther+" other":""}</span></div>
  </article>;
}
function exportExcel(report, period, selectedLabel) {
  const workbook=XLSX.utils.book_new();
  const rows=report.rows.map(r=>({
    "Venture / Phase":r.label,"Total Plots":r.totalPlots,"Available":r.available,"Reserved":r.reserved,
    "Booked":r.booked,"Sold":r.sold,"Other":r.other,"Booked + Sold %":Number(percent(r.booked+r.sold,r.totalPlots).toFixed(2)),
    "Known Plot Price Total":rupees(r.plotValue),"Missing Plot Prices":r.missingPrices,
    "Customers":r.customers,"Agreed Value":rupees(r.agreed),"Property Paid":rupees(r.propertyPaid),
    "Property Balance":rupees(r.balance),"Registration Completed":r.registrationCompleted,
    "Registration Pending":r.registrationPending,"Registration Other":r.registrationOther,
    "Net Payment Collections (Period)":rupees(r.collections),"Payment Records (Period)":r.payments,
    "New Customer Bookings (Period)":r.newBookings,
    "Financial Records to Review":r.financialIssues,"Undated Payments":r.undatedPayments,
    "Undated Bookings":r.undatedBookings,"Invalid Payment Amounts":r.invalidPayments,"Payment Venture Conflicts":r.paymentConflicts,
  }));
  const sheet=XLSX.utils.json_to_sheet(rows);
  sheet["!cols"]=Object.keys(rows[0]||{}).map((k,i)=>({wch:i===0?36:Math.min(35,Math.max(15,k.length+2))}));
  XLSX.utils.book_append_sheet(workbook,sheet,"Venture Performance");
  XLSX.utils.book_append_sheet(workbook,XLSX.utils.json_to_sheet(report.months.map(r=>({
    Month:r.month,"Net Collections":rupees(r.collections),"New Customer Bookings":r.newBookings,
  }))),"Monthly Activity");
  XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([
    ["R Dream — Report basis"],["Venture",selectedLabel],["From",period.from||"All dates"],["To",period.to||"All dates"],
    ["Snapshot generated",indiaDate()],["Currency","INR"],
    ["Plot and customer figures","Current stored snapshot, not historical as of the period end."],
    ["Net collections","Sum of dated payment ledger entries in period, including registration entries and any reversals."],
    ["Property paid / balance","Stored customer amounts; not recalculated from ledger."],
    ["New customer bookings","Customer booking_date counts, not historic plot-sale events."],
    ["Unassigned","Records that cannot be attributed to a single known venture; not duplicated in individual venture totals."],
  ]),"Report Basis");
  XLSX.writeFile(workbook,"R-Dream-Venture-Performance-"+indiaDate()+".xlsx");
}

export default function VenturePerformance() {
  const [data,setData]=useState(null);
  const [period,setPeriod]=useState(initialPeriod);
  const [venture,setVenture]=useState("all");
  const [refresh,setRefresh]=useState(0);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [updated,setUpdated]=useState(null);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");
    getVenturePerformanceData().then(result=>{
      if(active){setData(result);setUpdated(new Date());setVenture(current=>current==="all"||current===UNASSIGNED||result.ventures.some(v=>String(v.id)===current)?current:"all");}
    }).catch(e=>{if(active)setError(e.message||"Unable to load venture performance.");})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false};
  },[refresh]);
  const invalidDate=!!(period.from&&period.to&&period.from>period.to);
  const report=useMemo(()=>data&&!invalidDate?buildVentureReport(data,{ventureId:venture,...period}):null,[data,venture,period,invalidDate]);
  const allReport=useMemo(()=>data?buildVentureReport(data,period):null,[data,period]);
  const t=report?.totals;
  const selectedLabel=venture==="all"?"All Ventures":venture===UNASSIGNED?"Unassigned / needs review":ventureName(data?.ventures.find(v=>String(v.id)===venture));
  const issues=t?t.missingPrices+t.financialIssues+t.undatedPayments+t.undatedBookings+t.invalidPayments+t.paymentConflicts:0;
  const ready=!!report&&!loading&&!error;
  const maxCollection=Math.max(1,...(report?.months||[]).map(m=>Math.abs(m.collections)));
  return <section className="rdvp">
    <div className="rdvp-heading">
      <div><h2><PieChart size={25}/> Venture Performance</h2><p>Monitor plot inventory, property balances and payment collections.</p></div>
      <div className="rdvp-actions">
        <button className="rdvp-button" type="button" onClick={()=>setRefresh(n=>n+1)} disabled={loading}><RefreshCw size={17} className={loading?"rdvp-spin":""}/> Refresh</button>
        <button className="rdvp-button rdvp-primary" type="button" disabled={!ready||!report.rows.length} onClick={()=>exportExcel(report,period,selectedLabel)}><Download size={18}/> Export Excel</button>
      </div>
    </div>
    <div className="rdvp-filters">
      <label>Venture / Phase<select value={venture} onChange={e=>setVenture(e.target.value)} disabled={loading}><option value="all">All Ventures</option>
        {data?.ventures.map(v=><option key={v.id} value={String(v.id)}>{ventureName(v)}</option>)}
        {!!allReport?.unassigned&&<option value={UNASSIGNED}>Unassigned / needs review</option>}
      </select></label>
      <label>Activity From<input type="date" value={period.from} onChange={e=>setPeriod(p=>({...p,from:e.target.value}))}/></label>
      <label>Activity To<input type="date" value={period.to} onChange={e=>setPeriod(p=>({...p,to:e.target.value}))}/></label>
      <button type="button" className="rdvp-button" onClick={()=>{setPeriod(initialPeriod());setVenture("all");}}>Reset</button>
      <button type="button" className="rdvp-button" onClick={()=>setPeriod({from:"",to:""})}>All Dates</button>
    </div>
    <p className="rdvp-hint">Date filters apply to payments and new customer bookings. Inventory, property balances and registrations show current records.</p>
    {loading?<div className="rdvp-empty">Loading venture performance…</div>:error?<div className="rdvp-alert" role="alert"><AlertTriangle size={19}/><div><strong>Unable to load performance report</strong><p>{error}</p></div></div>:invalidDate?<div className="rdvp-alert" role="alert">The start date must be on or before the end date.</div>:
      !report?.rows.length?<div className="rdvp-empty">No venture records are available.</div>:<>
      <div className="rdvp-metrics">
        <Metric label="Ventures / Phases" icon={Building2} value={report.ventureCount} tone="blue"/>
        <Metric label="Known Plot Value" icon={IndianRupee} value={money(t.plotValue)} tone="gold"/>
        <Metric label="Net Collections · Period" icon={Wallet} value={money(t.collections)} tone="green"/>
        <Metric label="Current Property Balance" icon={Clock3} value={money(t.balance)} tone="red"/>
      </div>
      {updated&&<p className="rdvp-updated">Last refreshed: {updated.toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit"})} IST</p>}
      {(issues>0||(venture==="all"||venture===UNASSIGNED)&&!!report.unassigned)&&<div className="rdvp-alert"><AlertTriangle size={20}/><div>
        <strong>Data review {issues? "· "+issues+" issue(s)":""}</strong>
        <p>{t.missingPrices>0&&t.missingPrices+" plot price(s) missing or invalid. "}{t.financialIssues>0&&t.financialIssues+" customer balance record(s) need review. "}
          {t.undatedPayments>0&&t.undatedPayments+" payment(s) without valid dates excluded from period totals. "}
          {t.undatedBookings>0&&t.undatedBookings+" customer record(s) without booking dates. "}
          {t.invalidPayments>0&&t.invalidPayments+" invalid payment amount(s) excluded. "}
          {t.paymentConflicts>0&&t.paymentConflicts+" payment(s) have conflicting customer and payment venture IDs; recorded payment venture used. "}
          {(venture==="all"||venture===UNASSIGNED)&&!!report.unassigned&&"Unassigned records are identified separately instead of being counted in several ventures."}</p>
      </div></div>}
      <div className="rdvp-venture-grid">{report.rows.map(row=><VentureCard key={row.id} row={row}/>)}</div>
      <section className="rdvp-panel">
        <header><h3>Venture Comparison</h3><span>{report.rows.length} groups</span></header>
        <div className="rdvp-table-scroll"><table>
          <thead><tr>{["Venture / Phase","Total Plots","Available","Reserved","Booked","Sold","Other","Booked + Sold","Agreed Value","Property Paid","Balance","Period Collections","Registration Pending"].map(s=><th key={s}>{s}</th>)}</tr></thead>
          <tbody>{report.rows.map(r=><tr key={r.id}><td><strong>{r.label}</strong></td><td>{r.totalPlots}</td><td className="rdvp-positive">{r.available}</td><td>{r.reserved}</td><td>{r.booked}</td><td>{r.sold}</td><td>{r.other}</td><td>{pct(r.booked+r.sold,r.totalPlots)}</td><td>{money(r.agreed)}</td><td className="rdvp-positive">{money(r.propertyPaid)}</td><td className="rdvp-negative">{money(r.balance)}</td><td>{money(r.collections)}</td><td>{r.registrationPending}</td></tr>)}</tbody>
          <tfoot><tr><td>Total</td><td>{t.totalPlots}</td><td>{t.available}</td><td>{t.reserved}</td><td>{t.booked}</td><td>{t.sold}</td><td>{t.other}</td><td>{pct(t.booked+t.sold,t.totalPlots)}</td><td>{money(t.agreed)}</td><td>{money(t.propertyPaid)}</td><td>{money(t.balance)}</td><td>{money(t.collections)}</td><td>{t.registrationPending}</td></tr></tfoot>
        </table></div>
      </section>
      <section className="rdvp-panel">
        <header><h3>Monthly Collection & Booking Activity</h3><span>{period.from||"All dates"} — {period.to||"All dates"}</span></header>
        <p className="rdvp-month-note">Net collections include recorded registration payments and reversals. Bookings count new customer records with a booking date.</p>
        {!report.months.length?<div className="rdvp-empty">No dated payments or new customer bookings in the selected period.</div>:<div className="rdvp-months">
          <div className="rdvp-month-head"><span>Month</span><span>Net collections</span><span>New bookings</span></div>
          {report.months.map(m=><div className="rdvp-month-row" key={m.month}>
            <strong>{monthLabel(m.month)}</strong><div className="rdvp-month-amount"><b>{amountLabel(m.collections)}</b><div className="rdvp-month-track"><span className={m.collections<0?"negative":""} style={{width:Math.abs(m.collections)/maxCollection*100+"%"}}/></div></div><span>{m.newBookings}</span>
          </div>)}
        </div>}
      </section>
      <p className="rdvp-hint">Current agreement balances use the customer table; collections use the payment ledger. They are different measures and may not match, for example when separate registration charges are recorded.</p>
    </>}
  </section>;
}
