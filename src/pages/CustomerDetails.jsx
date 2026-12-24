import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { supabase } from "../services/supabase";
import { confirmAndDeleteCustomer } from "../services/customerDeletionService";
import Topbar from "../components/Topbar";
import Sidebar from "../components/Sidebar";
import AddPaymentModal from "../components/AddPaymentModal";

import { useSuccessPopup } from "../context/SuccessPopupContext";
import { toast } from "react-toastify";
import Swal from "sweetalert2";

import "./CustomerDetails.css";

import {
  ArrowLeft,
  UserRound,
  Phone,
  MapPin,
  CalendarDays,
  IndianRupee,
  WalletCards,
  CreditCard,
  ReceiptText,
  Pencil,
  Plus,
  MessageCircle,
  Printer,
  Trash2,
  Map,
  Building2,
  ChevronRight,
  Eye,
  Check,
  Clock3,
  FileText,
  UserCircle,
  Zap,
  Landmark,
  X,
  UserRoundCheck,
  Smartphone,
  Hash,
  Ruler,
  Compass,
  BadgeCheck,
  CalendarClock,
  IndianRupee as RupeeIcon,
  ShieldCheck,
  Save,
  RotateCcw,
} from "lucide-react";

/* ==========================================================
   HELPERS
========================================================== */

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatPlotSize(value) {
  if (!value) return "-";
  return String(value).split(",").map(v => v.trim().replace(/(?:\s*sq\.?\s*yds?\.?)+$/i, "") + " Sq.Yds").join(", ");
}

function safeDate(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/* ==========================================================
   CUSTOMER DETAILS
========================================================== */

function CustomerDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const showSuccess = useSuccessPopup();
  const [deletingCustomer, setDeletingCustomer] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tab, setTab] = useState("Overview");
  const [paymentError, setPaymentError] = useState(false);

  const [customer, setCustomer] = useState(null);
  const [linkedPlots, setLinkedPlots] = useState([]);
  const [linkedVentures, setLinkedVentures] = useState([]);
  const [propertyError, setPropertyError] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  async function saveNotes() {
    setSavingNotes(true);
    try {
      const { data, error } = await supabase.from("customers").update({notes: noteDraft.trim()}).eq("id", customer.id).select("*").single();
      if (error) throw error;
      setCustomer(data);
      setEditingNotes(false);
      showSuccess("Customer Notes Saved Successfully!");
    } catch (error) { toast.error(error.message || "Unable to save notes."); }
    finally { setSavingNotes(false); }
  }
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [related, setRelated] = useState({});
  const [relatedVersion, setRelatedVersion] = useState(0);
  const [quickForm, setQuickForm] = useState(null);
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState("");
  const [quickFile, setQuickFile] = useState(null);
  const todayIST = () => new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Kolkata"}).format(new Date());
  function openQuick(kind) {
    setQuickError(""); setQuickFile(null);
    setQuickForm({kind, type:kind === "document" ? "ID Proof" : "Call", date:todayIST(), time:"", notes:""});
  }
  async function saveQuick(e) {
    e.preventDefault(); if(quickBusy || !quickForm || !customer) return;
    setQuickBusy(true); setQuickError("");
    let path = null, committed = false;
    try {
      if(quickForm.kind === "document") {
        if(!quickFile || !quickFile.size) throw new Error("Select a non-empty file.");
        const candidate = `${String(customer.id)}/${crypto.randomUUID()}_${quickFile.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
        const upload = await supabase.storage.from("customer-documents").upload(candidate,quickFile,{upsert:false,contentType:quickFile.type||"application/octet-stream"});
        if(upload.error) throw upload.error;
        path = candidate;
        const result = await supabase.from("documents").insert({customer_id:customer.id,customer_name:customer.name,document_type:quickForm.type,file_name:quickFile.name,storage_path:path,file_size:quickFile.size,mime_type:quickFile.type||null}).select("id").single();
        if(result.error) throw result.error;
      } else {
        if(!quickForm.date || quickForm.date < todayIST()) throw new Error("Choose today or a future date.");
        const result = await supabase.from("follow_ups").insert({customer_id:customer.id,follow_up_name:customer.name,follow_up_date:quickForm.date,follow_up_time:quickForm.time||null,type:quickForm.type,status:"Pending",notes:quickForm.notes.trim()||null}).select("id").single();
        if(result.error) throw result.error;
      }
      committed = true; setQuickForm(null); setRelatedVersion(v=>v+1);
      showSuccess(quickForm.kind === "document" ? "Document uploaded successfully!" : "Follow-up scheduled successfully!");
    } catch(err) {
      let message = err.message || "Unable to save.";
      if(path && !committed) {try {const cleanup = await supabase.storage.from("customer-documents").remove([path]); if(cleanup.error) message += " File cleanup failed.";} catch {message += " File cleanup failed.";}}
      setQuickError(message);
    } finally {setQuickBusy(false);}
  }
  useEffect(() => {
    let active = true;
    setRelated({});
    Promise.all([["Documents","documents","created_at"],["Site Visits","site_visits","visit_date"],["Follow-ups","follow_ups","follow_up_date"]].map(async ([label,table,date]) => {
      try { const {data,error} = await supabase.from(table).select("*").eq("customer_id",id).order(date,{ascending:label==="Follow-ups"}); return [label,{rows:data||[],error:error?.message}]; }
      catch(e){return [label,{rows:[],error:e.message}];}
    })).then(results=>{if(active)setRelated(Object.fromEntries(results));});
    return ()=>{active=false;};
  },[id,loading,relatedVersion]);
  async function openDocument(doc, download=false){
    try {const {data,error}=await supabase.storage.from("customer-documents").createSignedUrl(doc.storage_path,300,download?{download:doc.file_name}:{});if(error)throw error;window.open(data.signedUrl,"_blank","noopener,noreferrer");}catch(e){toast.error(e.message||"Unable to open document");}
  }


  const [allVentures,setAllVentures]=useState([]);
  const [allPlots,setAllPlots]=useState([]);
  const [assignMore,setAssignMore]=useState(false);
  const [plotSearch,setPlotSearch]=useState("");
  const [showEdit, setShowEdit] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const hasField = key => Object.prototype.hasOwnProperty.call(customer || {}, key);
  const [showPayment, setShowPayment] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    mobile: "",
    plot_no: "",
    plot_size: "",
    facing: "",
    status: "Booked",
    registration_status: "Pending",
    total_amount: "",
    booking_date: "",
  });

  /* ========================================================
     FETCH CUSTOMER
  ======================================================== */

  useEffect(() => {
    fetchCustomer();
  }, [id]);

  async function fetchCustomer() {
    setLoading(true);

    try {
      /* ------------------------------------------------------
         CUSTOMER
      ------------------------------------------------------ */

      const {
        data: customerData,
        error: customerError,
      } = await supabase
        .from("customers")
        .select("*")
        .eq("id", id)
        .single();

      if (customerError) {
        throw customerError;
      }

      /* ------------------------------------------------------
         PAYMENT HISTORY
      ------------------------------------------------------ */

      const {
        data: paymentData,
        error: paymentError,
      } = await supabase
        .from("payments")
        .select("*")
        .eq("customer_id", customerData.id)
        .order("payment_date", {
          ascending: false,
        });

      if (paymentError) {
        console.warn(
          "Payment history:",
          paymentError.message
        );
      }

      setPaymentError(Boolean(paymentError));
      setCustomer(customerData);
      setEditingNotes(false);
      setLinkedPlots([]);
      setLinkedVentures([]);
      setPropertyError(false);
      try {
        const {data: plots, error: plotsError} = await supabase.from("plots").select("*").eq("customer_id", customerData.id);
        if (plotsError) throw plotsError;
        setLinkedPlots(plots || []);
        const ids = [...new Set((plots || []).map(p => p.venture_id).filter(v => v != null))];
        if (!ids.length && customerData.venture_id != null) ids.push(customerData.venture_id);
        if (ids.length) {
          const {data: ventures, error: venturesError} = await supabase.from("ventures").select("*").in("id", ids);
          if (venturesError) throw venturesError;
          setLinkedVentures(ventures || []);
        }
      } catch (error) { setPropertyError(true); console.warn("Property details:", error.message); }
      setPayments(paymentData || []);
    } catch (error) {
      console.error(
        "Customer Details Error:",
        error
      );

      toast.error(
        "Customer not found."
      );

      navigate("/customers");
    } finally {
      setLoading(false);
    }
  }

  /* ========================================================
     SORT PAYMENTS
  ======================================================== */

  const sortedPayments = useMemo(() => {
    return [...payments].sort(
      (a, b) =>
        new Date(
          b.payment_date || 0
        ).getTime() -
        new Date(
          a.payment_date || 0
        ).getTime()
    );
  }, [payments]);

  /* ========================================================
     ACTUAL PAYMENT TOTAL
     
     IMPORTANT:
     Payment completion and registration are separate.
  ======================================================== */

  const calculatedPaid = useMemo(() => {
    const paymentTotal = payments.reduce(
      (sum, payment) =>
        sum +
        Number(
          payment?.amount || 0
        ),
      0
    );

    /*
     * If payment records exist, use the real payment total.
     *
     * For older customer records where the payment table
     * may not contain the original advance, retain the
     * existing customer amount_paid as a fallback.
     */
    if (payments.length > 0) {
      return paymentTotal;
    }

    return Number(
      customer?.amount_paid || 0
    );
  }, [payments, customer]);

  /* ========================================================
     OPEN EDIT
  ======================================================== */

  function openEdit(section = "Personal Details") {
    if (!customer) return;
    setAssignMore(false); setPlotSearch("");
    setFormData({
      name: customer.name || "", mobile: String(customer.mobile || ""),
      email: customer.email || "", address: customer.address || "",
      alternate_mobile: customer.alternate_mobile || "", registration_date: String(customer.registration_date || "").slice(0,10), registration_number: customer.registration_number || "", notes: customer.notes || "", total_amount: customer.total_amount ?? "",
      registration_status: customer.registration_status || "Pending",
      booking_date: String(customer.booking_date || "").slice(0, 10),
    });
    setFormData(p=>({...p, venture_id: customer.venture_id || linkedPlots[0]?.venture_id || "", plot_ids: linkedPlots.map(p=>String(p.id)), agreed_rate: customer.agreed_rate ?? linkedPlots[0]?.rate ?? "", status: customer.status || "Booked", discount: customer.discount ?? 0, additional_charges: customer.additional_charges ?? 0, registration_amount: customer.registration_amount ?? "", payment_id:"", payment_amount:""}));
    setAllVentures([]); setAllPlots([]);
    Promise.all([supabase.from("ventures").select("*"),supabase.from("plots").select("*")]).then(([v,p])=>{if(v.error || p.error){toast.error("Unable to load property choices");return;}setAllVentures(v.data||[]);setAllPlots(p.data||[]);});
    setShowEdit(true);
  }

  async function saveCustomer() {
    if (savingEdit || !customer) return;
    if (paymentError) { toast.error("Reload payment history before saving."); return; }
    const total = Number(formData.total_amount);
    if (!formData.name.trim() || !/^\d{10}$/.test(formData.mobile.trim()) || (formData.alternate_mobile && !/^\d{10}$/.test(formData.alternate_mobile.trim()))) { toast.warning("Enter a name and valid 10-digit mobile numbers."); return; }
    if (formData.total_amount === "" || !Number.isFinite(total) || total < calculatedPaid || total < 0) { toast.warning("Total cannot be below payments received."); return; }
    if (assignMore && (!formData.extra_ids?.length || !(Number(formData.extra_total)>0))) { toast.warning("Select additional plots and enter their agreed total."); return; }
    setSavingEdit(true);
    try {
      const {error} = await supabase.rpc("customer360_update_all", {p_id:customer.id,p_data:{...formData,mobile:formData.mobile.trim(),alternate_mobile:formData.alternate_mobile.trim(),assign_more:assignMore}});
      if(error) throw error;
      setShowEdit(false); await fetchCustomer(); showSuccess("Customer Updated Successfully!");
    } catch(error) { toast.error(error.message || "Unable to update customer."); }
    finally { setSavingEdit(false); }
  }

  /* ========================================================
     DELETE CUSTOMER
  ======================================================== */

  async function deleteCustomer() {
    if (!customer || deletingCustomer) return;
    setDeletingCustomer(true);
    try {
      const confirmed = await confirmAndDeleteCustomer(customer);
      if (!confirmed) return;
      showSuccess("Customer Moved to Recycle Bin!");
      navigate("/customers", { replace: true });
    } catch (error) {
      await Swal.fire({ title: "Delete Failed", text: error.message || "Unable to delete customer.", icon: "error" });
    } finally {
      setDeletingCustomer(false);
    }
  }

  /* ========================================================
     WHATSAPP
  ======================================================== */

  function sendWhatsApp() {
    if (!customer?.mobile) {
      toast.error(
        "Customer mobile number not found."
      );
      return;
    }

    const phone =
      String(customer.mobile).replace(
        /\D/g,
        ""
      );

    const total = Number(
      customer.total_amount || 0
    );

    const paid =
      calculatedPaid;

    const balance =
      Math.max(
        0,
        total - paid
      );

    const message = `🏡 *R DREAM INFRA DEVELOPERS*

Hello ${customer.name || "Customer"},

Your Plot Details

📍 Plot No : ${customer.plot_no || "-"}
📐 Plot Size : ${formatPlotSize(customer.plot_size)}
🧭 Facing : ${customer.facing || "-"}

💰 Total Amount : ${money(total)}
💵 Amount Paid : ${money(paid)}
💳 Balance : ${money(balance)}

📋 Registration Status : ${
      customer.registration_status ||
      "Pending"
    }

Thank you for choosing R Dream Infra Developers.

📞 Contact us for any assistance.`;

    window.open(
      `https://wa.me/${phone.length===10?"91"+phone:phone}?text=${encodeURIComponent(
        message
      )}`,
      "_blank"
    );
  }

  /* ========================================================
     PRINT RECEIPT
  ======================================================== */

  function printReceipt() {
    navigate("/receipt", {
      state: {
        customer: {
          ...customer,
          amount_paid:
            calculatedPaid,
          balance:
            Math.max(
              0,
              Number(
                customer.total_amount ||
                  0
              ) -
                calculatedPaid
            ),
        },
        payments:
          sortedPayments,
      },
    });
  }

  /* ========================================================
     LOADING
  ======================================================== */

  if (loading) {
    return (
      <div className="customer-page customer-loading">
        <div className="loading-card">
          <div className="loading-ring" />

          <h2>
            Loading Customer 360°
          </h2>

          <p>
            Please wait...
          </p>
        </div>
      </div>
    );
  }

  if (!customer) {
    return null;
  }

  /* ========================================================
     FINANCIAL CALCULATIONS
  ======================================================== */

  const total = Number(
    customer.total_amount || 0
  );

  const paid =
    calculatedPaid;

  const balance =
    Math.max(
      0,
      total - paid
    );

  const percent =
    total > 0
      ? Math.min(
          100,
          (paid / total) * 100
        )
      : 0;

  /* ========================================================
     STATUS
  ======================================================== */

  const firstLetter =
    customer.name
      ?.trim()
      ?.charAt(0)
      ?.toUpperCase() ||
    "C";

  /*
   * IMPORTANT:
   * Never derive status from payment completion.
   */
  const status =
    customer.status ||
    "Booked";

  /*
   * IMPORTANT:
   * Never derive registration from payment completion.
   */
  const registrationStatus =
    customer.registration_status ||
    "Pending";

  const registrationCompleted =
    String(
      registrationStatus
    ).toLowerCase() ===
    "completed";

  const distinct = values => [...new Set(values.filter(v => v != null && String(v).trim() !== "").map(String))].join(", ");
  const ventureDisplay = distinct(linkedVentures.map(v => v.village || v.venture_name)) || customer.venture_name || "-";
  const phaseDisplay = distinct(linkedVentures.map(v => v.phase_name)) || customer.phase || customer.phase_name || "-";
  const rateDisplay = customer.agreed_rate != null && customer.agreed_rate !== "" ? money(customer.agreed_rate) : distinct(linkedPlots.filter(p => p.rate != null && p.rate !== "").map(p => money(p.rate))) || "-";
  const paymentCompleted =
    total > 0 &&
    paid >= total;

  const timelineEvents = getCustomerTimeline(customer, sortedPayments, related, linkedPlots);
  const timelinePending = ["Documents", "Site Visits", "Follow-ups"].some(label => !related[label]);
  const timelineWarnings = ["Documents", "Site Visits", "Follow-ups"].filter(label => related[label]?.error);
  if (paymentError) timelineWarnings.push("Payments");
  if (propertyError) timelineWarnings.push("Property details");

  /* ========================================================
     RETURN
  ======================================================== */

  return (
    <>
    <Topbar setSidebarOpen={setSidebarOpen} />
    <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
    <div className="customer-page c360-page">{quickForm&&<div className="rd360-quick-overlay"><form className="rd360-quick-form" role="dialog" aria-modal="true" aria-label={quickForm.kind==="document"?"Upload Document":"Schedule Follow-up"} onSubmit={saveQuick}><h3>{quickForm.kind==="document"?"Upload Document":"Schedule Follow-up"}<button type="button" disabled={quickBusy} onClick={()=>setQuickForm(null)} aria-label="Close"><X size={19}/></button></h3><p>{customer.name} · Customer #{customer.id}</p><label>{quickForm.kind==="document"?"Document type":"Follow-up type"}<select value={quickForm.type} onChange={e=>setQuickForm(f=>({...f,type:e.target.value}))}>{(quickForm.kind==="document"?["ID Proof","PAN Card","Booking Form","Sale Agreement","Payment Receipt","Registration Document","Other"]:["Call","WhatsApp","Meeting"]).map(t=><option key={t}>{t}</option>)}</select></label>{quickForm.kind==="document"?<label>Select file<input type="file" required onChange={e=>setQuickFile(e.target.files?.[0]||null)}/></label>:<><label>Date<input type="date" required min={todayIST()} value={quickForm.date} onChange={e=>setQuickForm(f=>({...f,date:e.target.value}))}/></label><label>Time (IST)<input type="time" value={quickForm.time} onChange={e=>setQuickForm(f=>({...f,time:e.target.value}))}/></label><label>Notes<textarea value={quickForm.notes} onChange={e=>setQuickForm(f=>({...f,notes:e.target.value}))}/></label></>}{quickError&&<p role="alert" className="rd360-quick-error">{quickError}</p>}<footer><button type="button" disabled={quickBusy} onClick={()=>setQuickForm(null)}>Cancel</button><button type="submit" disabled={quickBusy}>{quickBusy?"Saving…":quickForm.kind==="document"?"Upload":"Schedule"}</button></footer></form></div>}
      <div className="customer-shell">
        <header className="rd360-title"><button className="c360-back" onClick={()=>navigate("/customers")}><ArrowLeft size={16}/> Back to Customers</button><div><h1><UserRound size={25}/> Customer 360</h1><small>Customer profile, property, payments and activities</small></div><button className="c360-back" onClick={fetchCustomer}><RotateCcw size={15}/> Refresh</button></header>
        <div className="rd360-layout">
          <aside className="rd360-profile rd360-panel">
            <div className="rd360-identity"><div className="rd360-avatar"><UserRound size={30}/></div><div><h2>{customer.name||"Customer"}</h2><span className="rd360-id">Customer #{customer.id}</span><span className="rd360-status">{status}</span></div></div>
            <div className="rd360-contact"><span><Phone size={16}/>{customer.mobile||"—"}</span>{customer.alternate_mobile&&<span><Smartphone size={16}/>{customer.alternate_mobile}</span>}{customer.email&&<span><FileText size={16}/>{customer.email}</span>}{customer.address&&<span><MapPin size={16}/>{customer.address}</span>}</div>
            <div className="rd360-meta"><span>Customer since <b>{safeDate(customer.created_at||customer.booking_date)}</b></span><span>Booking date <b>{safeDate(customer.booking_date)}</b></span><span>Plot <b>{customer.plot_no||"—"}</b></span></div>
            <div className="rd360-actions"><button className="action edit" onClick={()=>openEdit()}><Pencil size={16}/> Edit Customer</button><button className="action payment" onClick={()=>setShowPayment(true)}><Plus size={16}/> Add Payment</button><button className="action whatsapp" onClick={sendWhatsApp}><MessageCircle size={16}/> WhatsApp Receipt</button><button className="action receipt" onClick={printReceipt}><Printer size={16}/> Print Receipt</button><button className="action delete" onClick={deleteCustomer} disabled={deletingCustomer} title="Move customer to Recycle Bin"><Trash2 size={16}/> {deletingCustomer ? "Deleting…" : "Delete Customer"}</button></div>
          </aside>
          <main className="rd360-main">
            <div className="finance-grid"><FinanceCard icon={<Building2 size={22}/>} label="Property Value" value={money(total)} type="total"/><FinanceCard icon={<WalletCards size={22}/>} label="Amount Paid" value={money(paid)} type="paid"/><FinanceCard icon={<IndianRupee size={22}/>} label="Balance Amount" value={money(balance)} type="balance"/><FinanceCard icon={<FileText size={22}/>} label="Registration" value={registrationStatus} type={registrationCompleted?"registration registration-done":"registration"}/></div>
            {paymentError&&<p role="alert">Payment history unavailable. Financial figures may be incomplete.</p>}
            <nav className="c360-tabs" aria-label="Customer sections">{[["Overview",UserRound],["Properties",Map],["Payments",CreditCard],["Documents",FileText],["Site Visits",MapPin],["Follow-ups",CalendarClock],["Registration",ShieldCheck],["Timeline",Clock3]].map(([item,Icon])=><button key={item} type="button" aria-pressed={tab===item} onClick={()=>setTab(item)}><Icon size={16}/>{item}</button>)}</nav>
            {tab==="Overview"&&<>
              <div className="rd360-topgrid"><section className="rd360-panel"><h3><WalletCards size={19}/> Payment Progress</h3><div className="rd360-progress"><div className="rd360-ring" style={{"--paid":`${Math.max(0,percent)}%`}}><div><strong>{Math.max(0,percent).toFixed(2)}%</strong><small>Paid</small></div></div><div className="rd360-meta"><span>Paid amount <b className="rd360-green">{money(paid)}</b></span><span>Outstanding <b className="rd360-red">{money(balance)}</b></span><span>Total value <b>{money(total)}</b></span></div></div></section>
              <section className="rd360-panel"><h3><Map size={19}/> Property / Plot Details <button onClick={()=>openEdit("Property Details")}>Edit</button></h3>{propertyError&&<p role="alert">Property details unavailable.</p>}<div className="rd360-property">{[["Plot No.",customer.plot_no],["Facing",customer.facing],["Venture",ventureDisplay],["Phase",phaseDisplay],["Plot Size",formatPlotSize(customer.plot_size)],["Rate / Sq.Yd",rateDisplay],["Status",status],["Booking Date",safeDate(customer.booking_date)]].map(([k,v])=><div key={k}><small>{k}</small><b>{v||"—"}</b></div>)}</div></section></div>
              <div className="rd360-lower"><section className="rd360-panel rd360-journey-panel"><h3><Landmark size={19}/> Customer Journey</h3><div className="rd360-journey">{[["Customer created",customer.created_at?safeDate(customer.created_at):"Date not recorded",true],["Plot booked",safeDate(customer.booking_date),!!customer.booking_date],["Payment received",money(paid),paid>0],["Payment completed",paymentCompleted?"All dues cleared":"Pending",paymentCompleted],["Registration",registrationStatus,registrationCompleted],["Completed",paymentCompleted&&registrationCompleted?"Complete":"Pending",paymentCompleted&&registrationCompleted]].map(([k,v,done])=><div key={k}><i className={done?"done":""}>{done?<Check size={13}/>:<Clock3 size={13}/>}</i><span>{k}<small>{v}</small></span></div>)}</div></section>
              <section className="rd360-panel rd360-recent-payments"><h3><CreditCard size={18}/> Recent Payments <button onClick={()=>setTab("Payments")}>View all</button></h3>{paymentError?<p>Unable to load payments.</p>:sortedPayments.length?<><div className="rd360-payment-mini rd360-payment-head"><span>Date</span><span>Mode</span><b>Amount</b><span>Receipt</span></div>{sortedPayments.slice(0,3).map(x=><div className="rd360-payment-mini" key={x.id}><span>{safeDate(x.payment_date)}</span><span className="rd360-mode">{x.payment_mode||"—"}</span><b>{money(x.amount)}</b><button title="View customer receipt" aria-label="View customer receipt" onClick={printReceipt}><Eye size={14}/></button></div>)}</>:<p>No payments recorded.</p>}</section><CustomerActivityTimeline compact events={timelineEvents} pending={timelinePending} warnings={timelineWarnings} onViewAll={()=>setTab("Timeline")}/>
              <section className="rd360-panel"><h3><FileText size={18}/> Documents <button onClick={()=>openQuick("document")}>Upload</button><button onClick={()=>setTab("Documents")}>View all</button></h3>{!related.Documents?<p>Loading…</p>:related.Documents.error?<p>Unable to load documents.</p>:related.Documents.rows.length?related.Documents.rows.slice(0,3).map(x=><div className="rd360-row" key={x.id}><span>{x.file_name}</span><button aria-label="View document" onClick={()=>openDocument(x)}><Eye size={15}/></button></div>):<div className="rd360-empty"><FileText size={22}/><span>No linked documents</span></div>}</section><section className="rd360-panel"><h3><CalendarClock size={18}/> Next Follow-up <button onClick={()=>openQuick("followup")}>Schedule</button><button onClick={()=>setTab("Follow-ups")}>View all</button></h3>{!related["Follow-ups"]?<p>Loading…</p>:related["Follow-ups"].error?<p>Unable to load follow-ups.</p>:(()=>{const next=related["Follow-ups"].rows.find(x=>x.status==="Pending"&&x.follow_up_date>=todayIST());return next?<div className="rd360-row">{safeDate(next.follow_up_date)} · {next.follow_up_time||""}</div>:<div className="rd360-empty"><CalendarClock size={22}/><span>No upcoming follow-up</span></div>;})()}</section></div>
            </>}
            {tab==="Properties"&&<InfoCard tone="green" icon={<MapPin size={19}/>} title="Property Details" onEdit={()=>openEdit("Property Details")} rows={[["Venture",ventureDisplay],["Phase",phaseDisplay],["Plot Number",customer.plot_no||"—"],["Plot Size",formatPlotSize(customer.plot_size)],["Facing",customer.facing||"—"],["Rate",rateDisplay],["Total",money(total)]]}/>}
            {tab==="Registration"&&<section className="rd360-panel"><h3><ShieldCheck size={19}/> Registration <button onClick={()=>openEdit("Registration")}>Edit registration</button></h3><div className="rd360-meta"><span>Status <b>{registrationStatus}</b></span><span>Date <b>{safeDate(customer.registration_date)}</b></span><span>Number <b>{customer.registration_number||"—"}</b></span></div></section>}
            {["Documents","Site Visits","Follow-ups"].includes(tab)&&<section className="rd360-panel"><h3>{tab}{tab==="Documents"&&<button onClick={()=>openQuick("document")}>Upload Document</button>}{tab==="Follow-ups"&&<button onClick={()=>openQuick("followup")}>Schedule Follow-up</button>}</h3>{!related[tab]?<p>Loading…</p>:related[tab].error?<p role="alert">Unable to load {tab}: {related[tab].error}</p>:related[tab].rows.length?related[tab].rows.map(x=><div className="rd360-row" key={x.id}><span>{x.file_name||x.type||x.visitor_name||tab}<small>{safeDate(x.created_at||x.visit_date||x.follow_up_date)} · {x.status||x.document_type||""}</small></span>{tab==="Documents"&&<><button onClick={()=>openDocument(x)}>View</button><button onClick={()=>openDocument(x,true)}>Download</button></>}</div>):<p>No linked records.</p>}</section>}
            {tab==="Timeline"&&<CustomerActivityTimeline events={timelineEvents} pending={timelinePending} warnings={timelineWarnings} onRefresh={()=>{setRelatedVersion(v=>v+1);fetchCustomer();}}/>}
            {tab==="Overview"&&<section className="rd360-panel rd360-notes"><h3><FileText size={18}/> Customer Notes {hasField("notes")&&<button onClick={()=>{setNoteDraft(customer.notes||"");setEditingNotes(true);}}>Edit notes</button>}</h3>{editingNotes?<div className="c360-note-form"><textarea value={noteDraft} onChange={e=>setNoteDraft(e.target.value)} maxLength={4000}/><div><button disabled={savingNotes} onClick={saveNotes}>Save</button><button disabled={savingNotes} onClick={()=>setEditingNotes(false)}>Cancel</button></div></div>:<p>{customer.notes||"No customer notes recorded."}</p>}</section>}
        <section className="data-section payment-history" hidden={tab !== "Payments"}>
          {paymentError && <p role="alert">Payment history could not be loaded. Financial figures may be incomplete.</p>}

          <div className="data-section-header">

            <div className="heading-left">

              <span className="heading-icon blue">
                <ReceiptText
                  size={19}
                />
              </span>

              <div>

                <h2>
                  Payment History
                </h2>

                <small className="section-subtitle">
                  All payments received
                  from this customer
                </small>

              </div>

            </div>

            <div className="payment-total-badge">

              <span>
                Total Paid
              </span>

              <strong>
                {money(paid)}
              </strong>

            </div>

          </div>

          <div className="payment-summary">

            <div className="payment-summary-card">

              <span className="payment-summary-icon blue">
                <ReceiptText
                  size={17}
                />
              </span>

              <div>

                <small>
                  Total Payments
                </small>

                <strong>
                  {payments.length}
                </strong>

              </div>

            </div>

            <div className="payment-summary-card">

              <span className="payment-summary-icon green">
                <IndianRupee
                  size={17}
                />
              </span>

              <div>

                <small>
                  Amount Received
                </small>

                <strong>
                  {money(paid)}
                </strong>

              </div>

            </div>

            <div className="payment-summary-card">

              <span className="payment-summary-icon orange">
                <Clock3
                  size={17}
                />
              </span>

              <div>

                <small>
                  Latest Payment
                </small>

                <strong>
                  {sortedPayments.length
                    ? safeDate(
                        sortedPayments[0]
                          .payment_date
                      )
                    : "-"}
                </strong>

              </div>

            </div>

          </div>

          <div className="payment-list">

            {sortedPayments.length ===
            0 ? (
              <div className="payment-empty">

                <ReceiptText
                  size={28}
                />

                <strong>
                  No payments found
                </strong>

                <span>
                  Payment records will
                  appear here after a
                  payment is added.
                </span>

              </div>
            ) : (
              <>
                <div className="payment-list-head">

                  <span>
                    Date
                  </span>

                  <span>
                    Receipt
                  </span>

                  <span>
                    Amount
                  </span>

                  <span>
                    Mode
                  </span>

                  <span>
                    Transaction ID
                  </span>

                  <span>
                    Remarks
                  </span>

                  <span />

                </div>

                {sortedPayments.map(
                  (
                    payment,
                    index
                  ) => (
                    <div
                      className="payment-row"
                      key={
                        payment.id ||
                        `${payment.payment_date}-${index}`
                      }
                    >

                      <div className="payment-date">

                        <span className="date-icon">

                          <CalendarDays
                            size={15}
                          />

                        </span>

                        <div>

                          <strong>
                            {safeDate(
                              payment.payment_date
                            )}
                          </strong>

                          <small>
                            Payment{" "}
                            {sortedPayments.length -
                              index}
                          </small>

                        </div>

                      </div>

                      <span className="receipt-code">

                        {payment.receipt_no || "—"}`

                      </span>

                      <strong className="payment-amount">

                        {money(
                          payment.amount
                        )}

                      </strong>

                      <span className="mode-chip">

                        {payment.payment_mode ||
                          "-"}

                      </span>

                      <span className="transaction-id">

                        {payment.transaction_id ||
                          "—"}

                      </span>

                      <span className="payment-remarks">

                        {payment.remarks ||
                          "—"}

                      </span>

                      <button
                        className="view-payment"
                        type="button"
                        onClick={() =>
                          navigate(
                            "/receipt",
                            {
                              state: {
                                customer: {
                                  ...customer,
                                  amount_paid:
                                    paid,
                                  balance,
                                },
                                payments:
                                  sortedPayments,
                              },
                            }
                          )
                        }
                        title="View receipt"
                      >

                        <Eye
                          size={16}
                        />

                      </button>

                    </div>
                  )
                )}
              </>
            )}

          </div>

        </section>

          </main>
        </div>
      </div>

      {/* ====================================================
          EDIT CUSTOMER MODAL
      ==================================================== */}

      {showEdit && (
        <div className="edit-modal-backdrop c360-edit-overlay" onClick={e => {if(e.target === e.currentTarget && !savingEdit) setShowEdit(false);}}>
          <section className="edit-modal-card c360-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="c360-edit-title" onKeyDown={e => {if(e.key === "Escape" && !savingEdit) setShowEdit(false);}}>
            <header className="c360-edit-heading"><Pencil size={24}/><h2 id="c360-edit-title">Edit Customer – Complete Details</h2><button type="button" aria-label="Close" disabled={savingEdit} onClick={()=>setShowEdit(false)}><X size={22}/></button></header>
            <form className="c360-edit-form" onSubmit={e=>{e.preventDefault();saveCustomer();}}>
<div className="c360-edit-fields c360-single-grid c360-compact-editor">
                <div className="c360-compact-columns">
                  <div className="c360-compact-column">
                    <section className="c360-single-panel c360-personal-panel"><h3><UserRound size={19}/> Personal Details</h3><div className="c360-single-fields">
                  <label>Customer Name *<input autoFocus required value={formData.name} onChange={e=>setFormData(p=>({...p,name:e.target.value}))}/></label>
                  <label>Mobile Number *<input required type="tel" value={formData.mobile} onChange={e=>setFormData(p=>({...p,mobile:e.target.value}))}/></label>
                  <label>Email<input type="email" disabled={!hasField("email")} placeholder="Enter email" value={formData.email} onChange={e=>setFormData(p=>({...p,email:e.target.value}))}/></label>
                  <label>Alternate Mobile<input type="tel" disabled={!hasField("alternate_mobile")} value={formData.alternate_mobile} onChange={e=>setFormData(p=>({...p,alternate_mobile:e.target.value}))}/></label>
                  
                  <label className="wide">Address<textarea disabled={!hasField("address")} placeholder="Enter address" value={formData.address} onChange={e=>setFormData(p=>({...p,address:e.target.value}))}/></label>
                  {(!hasField("email") || !hasField("address")) && <small className="wide">Unavailable fields require database columns.</small>}
                </div></section>
                    <section className="c360-single-panel c360-booking-panel"><h3><CalendarDays size={19}/> Booking Details</h3><div className="c360-single-fields">
                  <label>Booking Date<input type="date" required value={formData.booking_date} onChange={e=>setFormData(p=>({...p,booking_date:e.target.value}))}/></label>
                  <label>Booking Status<select className={formData.status === "Sold" ? "c360-status-sold" : "c360-status-booked"} value={formData.status||"Booked"} onChange={e=>setFormData(p=>({...p,status:e.target.value}))}><option>Booked</option><option>Sold</option></select></label>
                </div></section>
                    <section className="c360-single-panel c360-registration-panel"><h3><BadgeCheck size={19}/> Registration Details</h3><div className="c360-single-fields">
                  <label>Registration Status<select className={formData.registration_status === "Completed" ? "c360-status-done" : "c360-status-pending"} value={formData.registration_status} onChange={e=>setFormData(p=>({...p,registration_status:e.target.value}))}><option>Pending</option><option>Completed</option></select></label>
                  <label>Registration Date<input type="date" disabled={!hasField("registration_date")} value={formData.registration_date} onChange={e=>setFormData(p=>({...p,registration_date:e.target.value}))}/></label>
                  
                </div></section>
                  </div>
                  <div className="c360-compact-column">
                    <section className="c360-single-panel c360-property-panel"><h3><MapPin size={19}/> Property Details</h3><div className="c360-single-fields">
                  <div className="wide c360-property-section">
                    <h3>Booked Plots · {linkedPlots.length}</h3>
                    {linkedPlots.length === 0 && <small>No verified linked plots. Check the existing booking before assigning more.</small>}
                    {linkedPlots.length > 0 && (() => {
                      const rows = linkedPlots.map(plot => {
                        const venture = allVentures.find(
                          item => String(item.id) === String(plot.venture_id)
                        );
                        return {
                          plot,
                          ventureLabel: venture
                            ? `${venture.village} — ${venture.phase_name}`
                            : ventureDisplay + " — " + phaseDisplay,
                        };
                      });
                      const sameVenture = rows.every(
                        row => String(row.plot.venture_id) === String(rows[0].plot.venture_id) && row.ventureLabel === rows[0].ventureLabel
                      );
                      return (
                        <>
                          {sameVenture && (
                            <div className="c360-compact-venture">
                              <span>Venture / Phase</span>
                              <strong>{rows[0].ventureLabel}</strong>
                            </div>
                          )}
                          <div
                            className="c360-compact-plot-scroll"
                            role="region"
                            aria-label="Booked plot details"
                            tabIndex={0}
                          >
                            <table className="c360-compact-plot-table">
                              <thead>
                                <tr>
                                  {!sameVenture && <th scope="col">Venture / Phase</th>}
                                  <th scope="col">Plot No.</th>
                                  <th scope="col">Size</th>
                                  <th scope="col">Facing</th>
                                  <th scope="col">Road Width</th>
                                </tr>
                              </thead>
                              <tbody>
                                {rows.map(({ plot, ventureLabel }) => (
                                  <tr key={plot.id}>
                                    {!sameVenture && <td>{ventureLabel}</td>}
                                    <td>{plot.plot_no ?? "—"}</td>
                                    <td>{formatPlotSize(plot.plot_size)}</td>
                                    <td>{plot.facing || "—"}</td>
                                    <td>{plot.road_width == null || plot.road_width === "" ? "—" : plot.road_width}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      );
                    })()}
                    <label>Agreed Rate per Sq.Yd<input disabled={!hasField("agreed_rate")} type="number" min="0" step="0.01" value={formData.agreed_rate??""} onChange={e=>setFormData(p=>({...p,agreed_rate:e.target.value}))}/></label>
                    
                  </div>
                  <div className="wide c360-property-section">
                    <div className="c360-assign-heading"><button type="button" className="edit-save-btn" title="Additional plots require an existing booked customer with pending registration" disabled={savingEdit || !linkedPlots.length || customer.registration_status === "Completed" || customer.status !== "Booked"} onClick={()=>{setAssignMore(!assignMore);setPlotSearch("");setFormData(p=>({...p,extra_ids:[],extra_total:""}));}}>{assignMore?"Cancel assignment":"+ Assign More Plots"}</button></div>
                    {assignMore && <>
                      <label>Search available plots<input list="c360-available-numbers" value={plotSearch} onChange={e=>setPlotSearch(e.target.value)} placeholder="Choose or type plot number"/><datalist id="c360-available-numbers">{allPlots.filter(p=>String(p.venture_id)===String(formData.venture_id)&&p.customer_id==null&&String(p.status).toLowerCase()==="available").map(p=><option key={p.id} value={String(p.plot_no)}/>)}</datalist></label>
                      <div className="c360-plot-options">{allPlots.filter(p=>String(p.venture_id)===String(formData.venture_id)&&p.customer_id==null&&String(p.status).toLowerCase()==="available"&&String(p.plot_no).includes(plotSearch.trim())).sort((a,b)=>String(a.plot_no).localeCompare(String(b.plot_no),undefined,{numeric:true})).map(p=><label key={p.id}><input type="checkbox" checked={(formData.extra_ids||[]).includes(String(p.id))} onChange={e=>setFormData(f=>({...f,extra_ids:e.target.checked?[...(f.extra_ids||[]),String(p.id)]:(f.extra_ids||[]).filter(x=>x!==String(p.id))}))}/>Plot {p.plot_no} — {formatPlotSize(p.plot_size)} — {p.facing}<span className="c360-available-label">Available</span></label>)}</div>
                      <small>{(formData.extra_ids||[]).length} additional plots selected</small>
                      <label>Additional agreed total (₹)<input type="number" required min="0.01" step="0.01" value={formData.extra_total??""} onChange={e=>setFormData(p=>({...p,extra_total:e.target.value}))}/></label>
                      <small>New total: {money(Number(formData.total_amount||0)+Number(formData.extra_total||0))}. Existing payments remain unchanged.</small>
                    </>}
                  </div>
                </div></section>
                  </div>
                </div>
                <section className="c360-single-panel c360-financial-panel"><h3><WalletCards size={19}/> Financial Details</h3><div className="c360-single-fields"><label>Agreed Total (₹)<input type="number" min={calculatedPaid} step="0.01" required value={formData.total_amount} onChange={e=>setFormData(p=>({...p,total_amount:e.target.value}))}/></label><label>Registration Charges (₹)<input type="number" min="0" step="0.01" disabled={!hasField("registration_amount")} value={formData.registration_amount??""} onChange={e=>setFormData(p=>({...p,registration_amount:e.target.value}))}/></label><label>Discount (₹)<input type="number" min="0" step="0.01" disabled={!hasField("discount")} value={formData.discount??0} onChange={e=>setFormData(p=>({...p,discount:e.target.value}))}/></label><label>Additional Charges (₹)<input type="number" min="0" step="0.01" disabled={!hasField("additional_charges")} value={formData.additional_charges??0} onChange={e=>setFormData(p=>({...p,additional_charges:e.target.value}))}/></label><label>Amount Paid<input className="c360-paid" readOnly value={money(calculatedPaid)}/></label><label>Pending Balance<input className="c360-balance" readOnly value={money(Number(formData.total_amount||0)+(assignMore?Number(formData.extra_total||0):0)-calculatedPaid)}/></label><small className="wide c360-finance-hint">Agreed total includes charges and discounts.</small></div></section>
                <section className="c360-single-panel c360-notes-panel"><h3><FileText size={19}/> Customer Notes</h3><div className="c360-single-fields"><label className="wide">Notes and remarks<textarea rows={3} maxLength={4000} disabled={!hasField("notes")} value={formData.notes} onChange={e=>setFormData(p=>({...p,notes:e.target.value}))}/></label></div></section>
              </div>
              <footer className="c360-edit-footer"><button type="button" className="edit-cancel-btn" disabled={savingEdit} onClick={()=>setShowEdit(false)}>Cancel</button><button type="submit" className="edit-save-btn" disabled={savingEdit || paymentError}><Check size={17}/>{savingEdit?"Updating...":"Update Customer"}</button></footer>
            </form>
          </section>
        </div>
      )}

      {/* ====================================================
          ADD PAYMENT
      ==================================================== */}

      {showPayment && (
        <AddPaymentModal
          customer={customer}
          onClose={() => {
            setShowPayment(false);
            fetchCustomer();
          }}
        />
      )}

    </div>
    </>
  );
}

/* ==========================================================
   FINANCE CARD
========================================================== */

function FinanceCard({
  icon,
  label,
  value,
  type,
}) {
  return (
    <div
      className={`finance-card ${type}`}
    >
      <span className="finance-icon">
        {icon}
      </span>

      <div>
        <small>
          {label}
        </small>

        <strong>
          {value}
        </strong>
      </div>
    </div>
  );
}

/* ==========================================================
   INFORMATION CARD
========================================================== */

function InfoCard({
  tone,
  icon,
  title,
  rows,
  onEdit,
}) {
  return (
    <div
      className={`info-card ${tone}`}
    >
      <div className="info-card-title">

        <span className="info-card-icon">
          {icon}
        </span>

        <strong>
          {title}
        </strong>

        {onEdit && <button type="button" className="c360-panel-edit" onClick={onEdit}><Pencil size={13}/> Edit</button>}

      </div>

      <div className="info-card-body">

        {rows.map(
          ([label, value], index) => (
            <div
              className="info-line"
              key={`${label}-${index}`}
            >
              <span>
                {label}
              </span>

              <strong>
                {value}
              </strong>
            </div>
          )
        )}

      </div>
    </div>
  );
}

/* ==========================================================
   TIMELINE STEP
========================================================== */

function TimelineStep({
  icon,
  title,
  value,
  active,
  complete,
  last,
}) {
  return (
    <div
      className={`timeline-step ${
        active
          ? "active"
          : ""
      } ${
        complete
          ? "complete"
          : ""
      } ${
        last
          ? "last"
          : ""
      }`}
    >
      <div className="timeline-marker">
        {icon}
      </div>

      <div className="timeline-copy">

        <strong>
          {title}
        </strong>

        <span>
          {value}
        </span>

      </div>
    </div>
  );
}

/* ==========================================================
   EDIT FIELD
========================================================== */

function EditField({
  icon,
  label,
  children,
}) {
  return (
    <label className="edit-field">

      <span className="edit-field-label">

        <i>
          {icon}
        </i>

        {label}

      </span>

      {children}

    </label>
  );
}

/* ==========================================================
   EDIT MONEY FIELD
========================================================== */

function EditMoneyField({
  label,
  value,
  icon,
  tone,
  onChange,
}) {
  return (
    <label
      className={`edit-money-field ${tone}`}
    >
      <span>
        {label}
      </span>

      <div className="money-input-wrap">

        <i>
          {icon}
        </i>

        <input
          type="number"
          value={value}
          onChange={onChange}
          min="0"
          placeholder="0"
        />

      </div>
    </label>
  );
}

/* ==========================================================
   CUSTOMER ACTIVITY TIMELINE
   Existing source records only: no invented history.
========================================================== */
const RD_TIMELINE_TYPES = {
  Customer: { Icon: UserRound, color: "blue" },
  Booking: { Icon: MapPin, color: "gold" },
  Payment: { Icon: WalletCards, color: "green" },
  "Follow-up": { Icon: Phone, color: "purple" },
  "Site Visit": { Icon: CalendarDays, color: "cyan" },
  Registration: { Icon: BadgeCheck, color: "green" },
  Document: { Icon: FileText, color: "blue" },
};

function rdTimelineDate(value) {
  if (!value) return null;
  const raw = String(value).trim();
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const ts = new Date(dateOnly ? raw + "T00:00:00+05:30" : raw);
  if (!Number.isFinite(ts.getTime())) return null;
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(ts);
  const label = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata"
  }).format(ts);
  const time = dateOnly ? "" : new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata"
  }).format(ts);
  return { ts: ts.getTime(), day, label, time };
}

function getCustomerTimeline(customer, payments, related, linkedPlots) {
  if (!customer) return [];
  const result = [];
  function add(id, type, title, description, when, status = "") {
    const date = rdTimelineDate(when);
    if (!date) return;
    result.push({ id: String(id), type, title, description, status, ...date });
  }
  add("customer-created", "Customer", "Customer Added", "Customer record created.", customer.created_at);
  if (customer.updated_at && customer.created_at &&
      Number(new Date(customer.updated_at)) > Number(new Date(customer.created_at))) {
    add("customer-updated", "Customer", "Latest Customer Update",
      "Latest recorded modification to this customer.", customer.updated_at);
  }
  if (customer.booking_date) {
    add("booking", "Booking", "Plot Booking", customer.plot_no ? "Plot #" + customer.plot_no : "Booking date recorded.", customer.booking_date);
  }
  (linkedPlots || []).forEach((plot, i) => {
    // Plot.updated_at alone does not prove an assignment occurred on that date.
    const when = plot.assigned_at || plot.booked_at;
    if (when) add("plot-" + (plot.id ?? i), "Booking", "Plot Assignment",
      "Plot #" + (plot.plot_no || "—"), when);
  });
  (payments || []).forEach((payment, i) => {
    add("payment-" + (payment.id ?? i), "Payment", "Payment Received — " + money(payment.amount),
      [payment.payment_mode, payment.receipt_no ? "Receipt #" + payment.receipt_no : "", payment.remarks].filter(Boolean).join(" · ") || "Payment recorded.",
      payment.payment_date || payment.created_at);
  });
  (related["Follow-ups"]?.rows || []).forEach((row, i) => {
    const done = String(row.status || "").toLowerCase() === "completed";
    const date = done && row.completed_at ? row.completed_at : row.follow_up_date || row.created_at;
    const detail = [row.type, row.follow_up_time ? "Scheduled time: " + row.follow_up_time : "", row.notes].filter(Boolean).join(" · ");
    add("followup-" + (row.id ?? i), "Follow-up", done && row.completed_at ? "Follow-up Completed" : "Follow-up", detail || "Follow-up record.", date, row.status || "");
  });
  (related["Site Visits"]?.rows || []).forEach((row, i) => {
    add("visit-" + (row.id ?? i), "Site Visit", "Site Visit",
      [row.visit_time || row.time, row.venture_name, row.notes].filter(Boolean).join(" · ") || "Site visit recorded.",
      row.visit_date || row.created_at, row.status || "");
  });
  (related.Documents?.rows || []).forEach((row, i) => {
    add("document-" + (row.id ?? i), "Document", "Document Uploaded",
      [row.document_type, row.file_name].filter(Boolean).join(" · ") || "Document record.", row.created_at);
  });
  if (String(customer.registration_status || "").toLowerCase() === "completed" && customer.registration_date) {
    add("registration", "Registration", "Registration Completed",
      customer.registration_number ? "Registration #" + customer.registration_number : "Registration completed.", customer.registration_date);
  }
  return result.sort((a,b) => b.ts-a.ts || a.id.localeCompare(b.id));
}

function CustomerActivityTimeline({ events, pending, warnings, onRefresh, onViewAll, compact = false }) {
  const [kind, setKind] = useState("All");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState(30);
  const visible = events.filter(e => (kind === "All" || e.type === kind) && (!from || e.day >= from) && (!to || e.day <= to));
  const shown = compact ? events.slice(0, 4) : visible.slice(0, limit);
  return (
    <section className={compact ? "rd360-panel rd360-activity rdct-panel" : "rd360-panel rdct-panel"}>
      <header className="rdct-heading">
        <h3><Clock3 size={19}/> {compact ? "Recent Activities" : "Customer Timeline"}</h3>
        {compact ? <button type="button" onClick={onViewAll}>View all</button> : <button type="button" onClick={onRefresh}><RotateCcw size={15}/> Refresh</button>}
      </header>
      {!compact && <div className="rdct-controls">
        <label>Activity type<select value={kind} onChange={e=>{setKind(e.target.value);setLimit(30);}}><option value="All">All Activities</option>{Object.keys(RD_TIMELINE_TYPES).map(k=><option key={k}>{k}</option>)}</select></label>
        <label>From<input type="date" value={from} max={to || undefined} onChange={e=>{setFrom(e.target.value);setLimit(30);}}/></label>
        <label>To<input type="date" value={to} min={from || undefined} onChange={e=>{setTo(e.target.value);setLimit(30);}}/></label>
        <button type="button" onClick={()=>{setKind("All");setFrom("");setTo("");setLimit(30);}}>Reset</button>
      </div>}
      {pending && <p className="rdct-message" role="status">Loading related activities…</p>}
      {warnings.length > 0 && <p className="rdct-warning" role="alert">Some history is unavailable: {warnings.join(", ")}.</p>}
      {!shown.length && !pending && <div className="rdct-empty"><Clock3 size={26}/><span>No recorded activities match these filters.</span></div>}
      <ol className="rdct-list">
        {shown.map(event => {
          const {Icon, color} = RD_TIMELINE_TYPES[event.type];
          return <li className="rdct-event" key={event.id}>
            <div className="rdct-date"><strong>{event.label}</strong>{event.time && <small>{event.time}</small>}</div>
            <span className={"rdct-icon rdct-"+color}><Icon size={17}/></span>
            <div className="rdct-description"><strong>{event.title}</strong><p>{event.description}</p>{event.status && <small>{event.status}</small>}</div>
            {!compact && <span className={"rdct-badge rdct-"+color}>{event.type}</span>}
          </li>;
        })}
      </ol>
      {!compact && visible.length > shown.length && <button type="button" className="rdct-more" onClick={()=>setLimit(v=>v+30)}>Load more activities</button>}
      {!compact && <p className="rdct-source">History uses available customer, booking, payment and related records. Older changes without a recorded date are not reconstructed.</p>}
    </section>
  );
}

export default CustomerDetails;