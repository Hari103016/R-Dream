import { settings } from "./website/siteVisitConfig";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pencil, RefreshCw, Globe, ClipboardList, MessageCircle, ShieldCheck,
  CalendarDays,
  Clock3,
  MapPin,
  Plus,
  Search,
  Trash2,
  CheckCircle2,
  UserRound,
  Phone,
  X,
  UserPlus,
} from "lucide-react";
import Topbar from "../components/Topbar";
import Sidebar from "../components/Sidebar";
import { supabase } from "../services/supabase";
import { useSuccessPopup } from "../context/SuccessPopupContext";
import { getDuplicateRecords, isActiveVisit, visitMatches, confirmPossibleDuplicates } from "../services/duplicateService";
import "./SiteVisits.css";
import "./SiteVisitRequestPopup.css";
import { getSiteVisitRequests, reviewSiteVisitRequest, editConfirmedSiteVisit } from "../services/siteVisitRequestService";

import { whatsappLink, openWhatsAppWithMessage } from "../services/whatsappService";

const EMPTY_FORM = {
  pickup_required: false, pickup_point: "", pickup_address: "",
  mobile:"", alternate_mobile:"", email:"", venture_name:"", visitors:1,
  visitor_name: "",
  customer_id: "",
  visit_date: "",
  visit_time: "",
  status: "Scheduled",
  assigned_to: "",
  notes: "",
};

function SiteVisits() {
  const showSuccess = useSuccessPopup();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [linkedRequest, setLinkedRequest] = useState(false);
  const [pickupOptions, setPickupOptions] = useState([]);
  const [pickupError, setPickupError] = useState("");
  const [pickupLoading, setPickupLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    async function loadPickups() {
      try {
        const {data,error} = await supabase.from("rd_website_published").select("content").eq("module","site-visits").maybeSingle();
        if (error) throw error;
        const configured = data?.content?.config?.pickups;
        const points = Array.isArray(configured) ? configured.filter(x => x.enabled === true || x.enabled === "true").map(x => x.value).filter(x => typeof x === "string" && x.trim()) : ["Vijayawada Bus Stand - Opposite E Three", "Varadhi", "R Dream Office"];
        if (!cancelled) setPickupOptions([...new Set(points)]);
      } catch (e) { if (!cancelled) setPickupError(e.message || "Unable to load pickup points."); }
      finally { if (!cancelled) setPickupLoading(false); }
    }
    loadPickups();
    return () => { cancelled = true; };
  }, []);
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [tab, setTab] = useState("visits");
  const [requests, setRequests] = useState([]);
  const [requestError, setRequestError] = useState("");
  const [requestLoading, setRequestLoading] = useState(false);
  const requestSequence = useRef(0);
  const duplicateSaveRef = useRef(false);
  const duplicateReviewRef = useRef(false);
  const [requestSearch, setRequestSearch] = useState("");
  const [requestVenture, setRequestVenture] = useState("");
  const [requestStatus, setRequestStatus] = useState("");
  const [confirmation,setConfirmation]=useState(null);
  const [message,setMessage]=useState("");
  async function notifyVisit(v) {
    setConfirmation(v);
    setMessage(`Dear ${v.visitor_name},\nYour site visit with R Dream Infra Developers is ${v.status === "Cancelled" ? "cancelled" : v.status === "Completed" ? "completed" : "confirmed"}.\nVenture: ${v.venture_name || "—"}\nDate: ${formatDate(v.visit_date)}\nTime: ${formatTime(v.visit_time)}\nVisitors: ${v.visitors || 1}\nPickup: ${v.pickup_point || "Self travel"}\nThank you.`);
    if (!["Cancelled","Completed"].includes(v.status)) {try {const {data,error}=await supabase.from("rd_website_published").select("content").eq("module","site-visits").maybeSingle();if(error)throw error;const template=settings(data?.content||{}).message;const values={name:v.visitor_name,venture:v.venture_name,date:formatDate(v.visit_date),time:formatTime(v.visit_time),pickup:v.pickup_point || "Self travel",visitors:v.visitors||1};setMessage(template.replace(/\{(name|venture|date|time|pickup|visitors)\}/g,(_,k)=>String(values[k]||"—")));}catch(e){console.warn(e.message);}}
  }
  const [selected, setSelected] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [staff, setStaff] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const [rescheduling, setRescheduling] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const filteredRequests = requests.filter(r =>
    (!requestVenture || r.venture === requestVenture) &&
    (!requestStatus || r.status === requestStatus) &&
    [r.full_name,r.mobile,r.email,r.venture].some(v => String(v || "").toLowerCase().includes(requestSearch.trim().toLowerCase()))
  );
  function openRequest(r) {
    setSelected(r); setRemarks(r.admin_remarks || ""); setStaff("");
    setNewDate(r.visit_date || ""); setNewTime(r.visit_time?.slice(0,5) || "");
    setRescheduling(false); setReviewError("");
  }
  async function review(action) {
    if (reviewBusy || duplicateReviewRef.current || !selected || selected.status !== "pending") return;
    duplicateReviewRef.current = true;
    setReviewBusy(true);
    setReviewError("");
    try {
      const isReject = action === "reject";
      if (!isReject) {
        const proposed = {...selected,visit_date:action === "reschedule" ? newDate : selected.visit_date,visit_time:action === "reschedule" ? newTime : selected.visit_time};
        const [freshVisits, freshRequests] = await Promise.all([getDuplicateRecords("site_visits"),getSiteVisitRequests()]);
        const similar = [
          ...visitMatches(proposed,freshVisits,{excludeRequestId:selected.id}).map(r=>({...r,_duplicateSource:"Scheduled visit"})),
          ...visitMatches(proposed,freshRequests,{excludeId:selected.id}).map(r=>({...r,_duplicateSource:"Website request"})),
        ];
        if (!await confirmPossibleDuplicates(similar,{message:"A visit for this contact, venture, date and time already exists. Check before confirming another visit.",continueLabel:"Continue Anyway"})) return;
      }
      const reviewRemarks = remarks.trim() ||
        (isReject ? "Rejected by administrator." : "");
      const id = await reviewSiteVisitRequest({
        requestId: selected.id,
        action,
        remarks: reviewRemarks,
        assignedTo: staff,
        visitDate: newDate,
        visitTime: newTime,
      });

      if (isReject) {
        // The review RPC may return null for rejection. Verify the actual status.
        const { data: updated, error } = await supabase
          .from("site_visit_requests")
          .select("status")
          .eq("id", selected.id)
          .maybeSingle();

        if (error) throw error;
        if (updated?.status !== "rejected") {
          throw new Error("The request was not marked as rejected. Refresh and try again.");
        }

        // Reuse the existing app-wide reject animation and styling.
        showSuccess("Site Visit Request Rejected!", "reject");
      } else if (id) {
        notifyVisit({
          id,
          request_id: selected.id,
          visitor_name: selected.full_name,
          pickup_point: selected.pickup_point,
          mobile: selected.mobile,
          alternate_mobile: selected.alternate_mobile,
          email: selected.email,
          venture_name: selected.venture,
          visitors: selected.visitors,
          visit_date: action === "reschedule" ? newDate : selected.visit_date,
          visit_time: action === "reschedule" ? newTime : selected.visit_time,
          status: action === "reschedule" ? "Rescheduled" : "Scheduled",
          assigned_to: staff,
          notes: reviewRemarks,
        });
      }
      setSelected(null);
      window.dispatchEvent(new Event("rd-site-visits-changed"));
      await Promise.all([loadRequests(), load()]);
    } catch (e) {
      setReviewError(e.message || "Unable to review request.");
    } finally {
      duplicateReviewRef.current = false;
      setReviewBusy(false);
    }
  }
  const formatDate = v => v ? new Date(v + "T00:00:00").toLocaleDateString("en-IN", {day:"numeric",month:"short",year:"numeric"}) : "—";
  const formatTime = v => { if (!v) return "—"; const [h,m] = v.split(":"); return `${Number(h)%12 || 12}:${m} ${Number(h)<12?"AM":"PM"}`; };
  const statusLabel = v => ({pending:"Pending",confirmed:"Confirmed",rejected:"Rejected",completed:"Completed",cancelled:"Cancelled"}[v] || v);
  const todayIST = () => new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Kolkata", year:"numeric", month:"2-digit", day:"2-digit"}).format(new Date());
  const loadRequests = useCallback(async ({ silent = false } = {}) => {
    const sequence = ++requestSequence.current;
    if (!silent) {
      setRequestLoading(true);
      setRequestError("");
    }
    try {
      const rows = await getSiteVisitRequests();
      if (sequence !== requestSequence.current) return;
      setRequests(rows);
      setRequestError("");
    } catch (error) {
      if (sequence !== requestSequence.current) return;
      if (!silent) {
        setRequestError(error.message || "Unable to load website requests.");
        setRequests([]);
      }
    } finally {
      if (sequence === requestSequence.current) setRequestLoading(false);
    }
  }, []);

  useEffect(() => {
    function refresh() {
      if (document.visibilityState === "visible") {
        void loadRequests({ silent: true });
      }
    }
    void loadRequests();

    // Existing notification INSERT events refresh new site visit requests.
    // The timer also covers missed events and reviews made on another device.
    const channel = supabase
      .channel("rd-site-visits-page-" + crypto.randomUUID())
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: "type=eq.site_visit",
      }, refresh)
      .subscribe();

    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      ++requestSequence.current;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      void supabase.removeChannel(channel);
    };
  }, [loadRequests]);

  function editVisit(visit) {
    setEditId(visit.id);
    setLinkedRequest(Boolean(visit.request_id));
    setForm({pickup_required:Boolean(visit.pickup_point),pickup_point:visit.pickup_point || "",pickup_address:visit.pickup_address || "",mobile:visit.mobile || visit.customers?.mobile || "",alternate_mobile:visit.alternate_mobile || "",email:visit.email || "",venture_name:visit.venture_name || "",visitors:visit.visitors || 1,visitor_name:visit.visitor_name || visit.customers?.name || "", customer_id:visit.customer_id || "", visit_date:visit.visit_date || "", visit_time:visit.visit_time?.slice(0,5) || "", status:visit.status || "Scheduled", assigned_to:visit.assigned_to || "", notes:visit.notes || ""});
    setShowForm(true);
  }
  const [visits, setVisits] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState({
    open: false,
    type: "success",
    title: "",
    message: "",
  });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);

    const [customersResult, visitsResult] = await Promise.all([
      supabase
        .from("customers")
        .select("id,name,mobile,plot_no")
        .order("name"),
      supabase
        .from("site_visits")
        .select("*, customers(name,mobile,plot_no)")
        .order("visit_date", { ascending: false })
        .order("visit_time", { ascending: false }),
    ]);

    if (customersResult.error) {
      console.error("Customers:", customersResult.error);
    }

    if (visitsResult.error) {
      console.error("Site visits:", visitsResult.error);
      setNotice({
        open: true,
        type: "error",
        title: "Unable to load site visits",
        message: visitsResult.error.message || "Could not load site visit records.",
      });
    }

    setCustomers(customersResult.data || []);
    setVisits(visitsResult.data || []);
    setLoading(false);
  }

  function openForm() {
    setEditId(null);
    setLinkedRequest(false);
    setForm({
      ...EMPTY_FORM,
      visit_date: todayIST(),
    });
    setShowForm(true);
  }

  function closeForm() {
    if (saving) return;
    setShowForm(false);
    setForm(EMPTY_FORM);
  }

  function updateForm(key, value) {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function handleCustomerSelect(customerId) {
    const customer = customers.find((item) => String(item.id) === String(customerId));

    setForm((previous) => ({
      ...previous,
      customer_id: customerId,
      visitor_name:
        customer && !previous.visitor_name.trim()
          ? customer.name || ""
          : previous.visitor_name,
    }));
  }

  async function save(event) {
    event.preventDefault();
    if (duplicateSaveRef.current || saving) return;

    const visitorName = form.visitor_name.trim();

    if (!visitorName) {
      setNotice({
        open: true,
        type: "warning",
        title: "Visitor name required",
        message: "Please enter the visitor name before saving the site visit.",
      });
      return;
    }

    if (!form.visit_date) {
      setNotice({
        open: true,
        type: "warning",
        title: "Visit date required",
        message: "Please select a date for this site visit.",
      });
      return;
    }

    if (form.pickup_required && !form.pickup_point.trim()) {
      setNotice({open:true,type:"warning",title:"Pickup point required",message:"Select a pickup point before saving."});
      return;
    }
    duplicateSaveRef.current = true;
    setSaving(true);

    const payload = {
      pickup_point: form.pickup_required ? form.pickup_point.trim() : null,
      pickup_address: form.pickup_required ? form.pickup_address.trim() || null : null,
      mobile:form.mobile, alternate_mobile:form.alternate_mobile,email:form.email,venture_name:form.venture_name,visitors:Number(form.visitors),
      visitor_name: visitorName,
      customer_id: form.customer_id || null,
      visit_date: form.visit_date,
      visit_time: form.visit_time || null,
      status: form.status,
      assigned_to: form.assigned_to.trim() || null,
      notes: form.notes.trim() || null,
    };

    let error = null;
    let updated = null;
    try {
      if (isActiveVisit(payload)) {
      const linked = customers.find(c => String(c.id) === String(payload.customer_id));
      const proposed = {...payload,mobile:payload.mobile || linked?.mobile};
      const [freshVisits,freshRequests] = await Promise.all([getDuplicateRecords("site_visits"),getSiteVisitRequests()]);
      const old = freshVisits.find(v=>String(v.id)===String(editId));
      const similar = [
        ...visitMatches(proposed,freshVisits,{excludeId:editId}).map(r=>({...r,_duplicateSource:"Scheduled visit"})),
        ...visitMatches(proposed,freshRequests,{excludeId:old?.request_id ?? null}).map(r=>({...r,_duplicateSource:"Website request"})),
      ];
      if (!await confirmPossibleDuplicates(similar,{message:"A matching active visit already exists for this date and time. Review it before saving."})) {
        duplicateSaveRef.current = false;
        setSaving(false);
        return;
      }
      }
      if(editId !== null) updated = await editConfirmedSiteVisit(editId,payload);
      else { const result = await supabase.from("site_visits").insert([payload]); error=result.error; }
    } catch(e) { error=e; }

    duplicateSaveRef.current = false;
    setSaving(false);

    if (error) {
      setNotice({
        open: true,
        type: "error",
        title: "Unable to save visit",
        message: error.message || "Something went wrong while saving the site visit.",
      });
      return;
    }

    setShowForm(false);
    setForm(EMPTY_FORM);
    window.dispatchEvent(new Event("rd-site-visits-changed"));
    await Promise.all([load(),loadRequests()]);
    if(updated) { notifyVisit(updated); return; }

    showSuccess(
      editId !== null ? "Site Visit Updated Successfully!" : "Site Visit Scheduled Successfully!",
      editId !== null ? "update" : "save"
    );
  }

  function remove(id) {
    const visit = visits.find((item) => String(item.id) === String(id));

    const visitorName =
      visit?.visitor_name ||
      visit?.customers?.name ||
      "this site visit";

    setDeleteTarget({
      id,
      visitorName,
      kind: "visit",
    });

    setNotice({
      open: true,
      type: "confirm-delete",
      title: "Delete Site Visit?",
      message: `Are you sure you want to delete ${visitorName}'s site visit? This action cannot be undone.`,
    });
  }

  function removeWebsiteRequest(request) {
    if (!["pending", "rejected"].includes(request.status)) return;
    setDeleteTarget({
      id: request.id,
      visitorName: request.full_name || "This visitor",
      kind: "request",
    });
    setNotice({
      open: true,
      type: "confirm-delete",
      title: "Delete Website Request?",
      message: `Permanently delete ${request.full_name || "this visitor"}'s site visit request? This cannot be undone.`,
    });
  }

  async function confirmDeleteVisit() {
    if (!deleteTarget?.id || deleteBusy) return;
    const { id, kind } = deleteTarget;
    const isRequest = kind === "request";
    setDeleteBusy(true);

    try {
      if (isRequest) {
        const { data, error } = await supabase.rpc(
          "rd_admin_delete_site_visit_request",
          { p_request_id: id }
        );
        if (error) throw error;
        if (data !== true) throw new Error("The website request was not deleted.");
        setRequests(previous => previous.filter(r => String(r.id) !== String(id)));
        window.dispatchEvent(new Event("rd-site-visits-changed"));
        await loadRequests({ silent: true });
      } else {
        // Do not delete a scheduled visit connected to a website request.
        const { data, error } = await supabase
          .from("site_visits")
          .delete()
          .eq("id", id)
          .is("request_id", null)
          .select("id")
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error("The visit was not deleted. It may be linked to a website request, already deleted, or restricted by permissions.");
        await load();
      }

      // Close the local confirmation dialog before displaying the app-wide result.
      setNotice(previous => ({ ...previous, open: false }));
      showSuccess(
        isRequest ? "Site Visit Request Deleted Successfully!" : "Site Visit Deleted Successfully!",
        "delete"
      );
    } catch (error) {
      setNotice(previous => ({ ...previous, open: false }));
      showSuccess(
        error.message || "The site visit could not be deleted. Please try again.",
        "error"
      );
    } finally {
      setDeleteTarget(null);
      setDeleteBusy(false);
    }
  }

  const filteredVisits = useMemo(() => {
    const query = search.trim().toLowerCase();



    return visits.filter((visit) => {
      const customer = visit.customers || {};
      if (statusFilter && visit.status !== statusFilter) return false;
      if (dateFilter && visit.visit_date !== dateFilter) return false;
      if (!query) return true;
      return [
        visit.visitor_name,
        customer.name,
        customer.mobile,
        visit.mobile,
        visit.venture_name,
        visit.pickup_point,
        customer.plot_no,
        visit.assigned_to,
        visit.status,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [visits, search, statusFilter, dateFilter]);

  const stats = useMemo(() => {
    const today = todayIST();

    return {
      total: visits.length,
      scheduled: visits.filter((v) => ["Scheduled", "Rescheduled"].includes(v.status)).length,
      completed: visits.filter((v) => v.status === "Completed").length,
      today: visits.filter((v) => v.visit_date === today).length,
    };
  }, [visits]);

  return (
    <>
    <Topbar setSidebarOpen={setSidebarOpen} />
    <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
    <div className="main-content">
    <div className="site-visits-page">
      <section className="site-visits-hero">
        <div className="site-visits-hero-mark"><MapPin size={28}/></div>
        <div className="site-visits-hero-content"><h1>Site Visits</h1><p>Manage and schedule customer site visits</p></div>
        <button className="site-visits-primary" onClick={openForm}><Plus size={18}/> Schedule Site Visit</button>
      </section>
      <section className="site-visits-stats">
        <div className="site-visit-stat">
          <div className="site-visit-stat-icon blue">
            <MapPin size={20} />
          </div>
          <div>
            <span>Total Visits</span>
            <strong>{stats.total}</strong>
          </div>
        </div>

        <div className="site-visit-stat">
          <div className="site-visit-stat-icon orange">
            <CalendarDays size={20} />
          </div>
          <div>
            <span>Scheduled</span>
            <strong>{stats.scheduled}</strong>
          </div>
        </div>

        <div className="site-visit-stat">
          <div className="site-visit-stat-icon green">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <span>Completed</span>
            <strong>{stats.completed}</strong>
          </div>
        </div>

        <div className="site-visit-stat">
          <div className="site-visit-stat-icon purple">
            <Clock3 size={20} />
          </div>
          <div>
            <span>Today</span>
            <strong>{stats.today}</strong>
          </div>
        </div>
      </section>

      <div className="sv-tabs">
        <button className={tab === "visits" ? "active" : ""} onClick={()=>setTab("visits")}><CalendarDays size={17}/> Scheduled Visits</button>
        <button className={tab === "requests" ? "active" : ""} onClick={()=>{setTab("requests");loadRequests();}}><Globe size={17}/> Website Requests {!requestError && !requestLoading && <b>{requests.filter(r=>r.status === "pending").length}</b>}</button>
      </div>
      {tab === "requests" ? <section className="site-visits-panel">
        <div className="sv-record-title"><h2>Website Requests</h2><button className="site-visits-secondary" onClick={loadRequests}><RefreshCw size={16}/> Refresh</button></div>
        <div className="svr-filters">
          <input aria-label="Search requests" placeholder="Search visitor, mobile or email..." value={requestSearch} onChange={e=>setRequestSearch(e.target.value)}/>
          <select aria-label="Venture" value={requestVenture} onChange={e=>setRequestVenture(e.target.value)}><option value="">All Ventures</option>{[...new Set(requests.map(r=>r.venture).filter(Boolean))].map(v=><option key={v}>{v}</option>)}</select>
          <select aria-label="Request status" value={requestStatus} onChange={e=>setRequestStatus(e.target.value)}><option value="">All Statuses</option>{["pending","confirmed","rejected","completed","cancelled"].map(v=><option key={v} value={v}>{statusLabel(v)}</option>)}</select>
          <button className="site-visits-secondary" onClick={()=>{setRequestSearch("");setRequestVenture("");setRequestStatus("");}}>Reset</button>
        </div>
        {requestLoading ? <div className="site-visits-empty">Loading requests...</div> : requestError ? <div className="site-visits-empty"><h3>Unable to load website requests</h3><p>{requestError}</p></div> : !filteredRequests.length ? <div className="site-visits-empty">No matching website requests.</div> : <div className="site-visits-table-wrap"><table className="site-visits-table"><thead><tr>{["Visitor","Mobile","Venture","Date","Time","Visitors","Status","Action"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{filteredRequests.map(r=><tr key={r.id}><td>{r.full_name}</td><td>{r.mobile}</td><td>{r.venture}</td><td>{formatDate(r.visit_date)}</td><td>{formatTime(r.visit_time)}</td><td>{r.visitors}</td><td><span className={`svr-status ${r.status}`}>{statusLabel(r.status)}</span>{visitMatches(r,requests,{excludeId:r.id}).length > 0 && <div><span className="rddup-badge">Possible Duplicate</span></div>}</td><td>
          <div className="sv-actions" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="site-visits-secondary" onClick={() => openRequest(r)}>View</button>
            <button
              type="button"
              className="site-visits-secondary"
              disabled={deleteBusy || !["pending", "rejected"].includes(r.status)}
              title={["pending", "rejected"].includes(r.status) ? "Delete website request" : "Processed requests are retained to protect scheduled visit history"}
              onClick={() => removeWebsiteRequest(r)}
              style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#ff8b8b", borderColor: "#ef44445c", opacity: !["pending", "rejected"].includes(r.status) ? 0.45 : 1 }}
            ><Trash2 size={16}/> Delete</button>
          </div>
        </td></tr>)}</tbody></table></div>}

      </section> : <section className="site-visits-panel">
        <div className="site-visits-toolbar">
          <div className="site-visits-search">
            <Search size={19} />
            <input
              type="text"
              placeholder="Search name, mobile, plot or assigned person..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <button
                type="button"
                className="site-visits-search-clear"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <select aria-label="Status filter" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All Status</option>{["Scheduled","Completed","Rescheduled","Cancelled"].map(v=><option key={v}>{v}</option>)}</select>
          <input aria-label="Visit date filter" type="date" value={dateFilter} onChange={e=>setDateFilter(e.target.value)}/>
          <button className="site-visits-secondary" onClick={load}><RefreshCw size={16}/> Refresh</button>
          <button className="site-visits-secondary" onClick={()=>{setSearch("");setStatusFilter("");setDateFilter("");}}>Clear</button>
        </div>
        <div className="sv-record-title"><div><h2>Visit Records</h2><p>Showing {filteredVisits.length} of {visits.length} visits</p></div></div>

        {loading ? (
          <div className="site-visits-empty">
            <div className="site-visits-empty-icon">
              <MapPin size={28} />
            </div>
            <h3>Loading site visits</h3>
            <p>Getting your visit records from Supabase.</p>
          </div>
        ) : filteredVisits.length === 0 ? (
          <div className="site-visits-empty">
            <div className="site-visits-empty-icon">
              <MapPin size={28} />
            </div>
            <h3>{search ? "No matching visits" : "No site visits yet"}</h3>
            <p>
              {search
                ? "Try another name, mobile number or plot number."
                : "Schedule your first customer visit to get started."}
            </p>
            {!search && (
              <button
                type="button"
                className="site-visits-primary empty-action"
                onClick={openForm}
              >
                <Plus size={17} />
                Schedule First Visit
              </button>
            )}
          </div>
        ) : (
          <div className="site-visits-table-wrap">
            <table className="site-visits-table">
              <thead>
                <tr>
                  <th>Visitor</th>
                  <th>Plot</th>
                  <th>Date</th>
                  <th>Time</th>
                  <th>Status</th>
                  <th>Assigned To</th>
                  <th>Notes</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredVisits.map((visit) => {
                  const customer = visit.customers || {};
                  const displayName =
                    visit.visitor_name || customer.name || "Unknown visitor";

                  return (
                    <tr key={visit.id}>
                      <td>
                        <div className="site-visitor-cell">
                          <div className="site-visitor-avatar">
                            <UserRound size={18} />
                          </div>

                          <div>
                            <strong>{displayName}</strong>
                            {visitMatches(visit,visits,{excludeId:visit.id}).length>0 && <span className="rddup-badge">Possible Duplicate</span>}
                            <small>
                              {visit.mobile || customer.mobile || "Manual visitor"}
                            </small>
                          </div>
                        </div>
                      </td>

                      <td>
                        {customer.plot_no ? (
                          <span className="site-plot-chip">
                            Plot #{customer.plot_no}
                          </span>
                        ) : (
                          <span className="site-muted">Not linked</span>
                        )}
                      </td>

                      <td>
                        <div className="site-date-cell">
                          <CalendarDays size={15} />
                          {visit.visit_date || "—"}
                        </div>
                      </td>

                      <td>
                        <div className="site-time-cell">
                          <Clock3 size={15} />
                          {visit.visit_time || "—"}
                        </div>
                      </td>

                      <td>
                        <span
                          className={`site-status-badge ${
                            visit.status === "Completed"
                              ? "completed"
                              : visit.status === "Cancelled"
                              ? "cancelled"
                              : visit.status === "Rescheduled"
                              ? "rescheduled"
                              : "scheduled"
                          }`}
                        >
                          {visit.status}
                        </span>
                      </td>

                      <td>{visit.assigned_to || "—"}</td>

                      <td>
                        <span className="site-notes-cell">
                          {visit.notes || "—"}
                        </span>
                      </td>

                      <td>
                        <div className="sv-actions"><button type="button" className="sv-edit" title="WhatsApp notification" onClick={()=>notifyVisit(visit)}><MessageCircle size={16}/></button><button type="button" className="sv-edit" title="Edit visit" onClick={()=>editVisit(visit)}><Pencil size={16}/></button>
                        <button
                          type="button"
                          className="site-delete-button"
                          disabled={!!visit.request_id}
                          onClick={() => remove(visit.id)}
                          title="Delete visit"
                        >
                          <Trash2 size={16} />
                        </button></div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>}


      {notice.open && (
        <div
          className="site-notice-overlay"
          onMouseDown={() => {
            if (deleteBusy) return;
            setDeleteTarget(null);
            setNotice((previous) => ({ ...previous, open: false }));
          }}
        >
          <div
            className={`site-notice-modal ${notice.type}`}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="site-notice-glow" />

            <div className="site-notice-icon">
              {notice.type === "success" && <CheckCircle2 size={28} />}
              {notice.type === "warning" && <Clock3 size={28} />}
              {notice.type === "error" && <X size={28} />}
              {notice.type === "confirm-delete" && <Trash2 size={28} />}
            </div>

            <div className="site-notice-content">
              <div className="site-notice-label">
                {notice.type === "success"
                  ? "R DREAM CRM"
                  : notice.type === "warning"
                  ? "ACTION REQUIRED"
                  : notice.type === "confirm-delete"
                  ? "CONFIRM ACTION"
                  : "SYSTEM ERROR"}
              </div>

              <h3>{notice.title}</h3>
              <p>{notice.message}</p>

              {notice.type === "confirm-delete" ? (
                <div className="site-notice-actions">
                  <button
                    type="button"
                    className="site-notice-cancel"
                    disabled={deleteBusy}
                    onClick={() => {
                      setDeleteTarget(null);
                      setNotice((previous) => ({
                        ...previous,
                        open: false,
                      }));
                    }}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className="site-notice-delete"
                    disabled={deleteBusy}
                    onClick={confirmDeleteVisit}
                  >
                    <Trash2 size={16} />
                    {deleteBusy ? "Deleting..." : deleteTarget?.kind === "request" ? "Delete Request" : "Delete Visit"}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="site-notice-ok"
                  onClick={() =>
                    setNotice((previous) => ({
                      ...previous,
                      open: false,
                    }))
                  }
                >
                  <CheckCircle2 size={17} />
                  Continue
                </button>
              )}
            </div>

            <button
              type="button"
              className="site-notice-close"
              disabled={deleteBusy}
              onClick={() => {
                setDeleteTarget(null);
                setNotice((previous) => ({ ...previous, open: false }));
              }}
              aria-label="Close notification"
            >
              <X size={17} />
            </button>
          </div>
        </div>
      )}

      {showForm && (
        <div className="site-visits-modal-overlay" onMouseDown={closeForm}>
          <div
            className="site-visits-modal"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="site-visits-modal-header">
              <div>
                <div className="site-visits-modal-kicker">
                  NEW SITE VISIT
                </div>
                <h2>{editId !== null ? "Edit Site Visit" : "Schedule Site Visit"}</h2>
                <p>Add a visitor manually or link an existing customer.</p>
              </div>

              <button
                type="button"
                className="site-visits-close"
                onClick={closeForm}
                aria-label="Close"
              >
                <X size={19} />
              </button>
            </div>

            <form className="site-visits-form" onSubmit={save}>
              <div className="site-form-section-title">
                <UserPlus size={17} />
                Visitor Details
              </div>

              <div className="site-form-grid">
                <label className="site-form-field full">
                  <span>
                    Visitor Name <b>*</b>
                  </span>

                  <div className="site-input-with-icon">
                    <UserRound size={17} />
                    <input
                      type="text"
                      placeholder="Enter visitor name manually"
                      value={form.visitor_name}
                      onChange={(event) =>
                        updateForm("visitor_name", event.target.value)
                      }
                      autoFocus
                    />
                  </div>
                </label>

                {[["mobile","Mobile"],["alternate_mobile","Alternate Mobile"],["email","Email"],["venture_name","Venture"],["visitors","Visitors"]].map(([key,label])=><label key={key} className="site-form-field"><span>{label}</span><input type={key === "visitors" ? "number" : key === "email" ? "email" : "text"} min={key === "visitors" ? 1 : undefined} value={form[key]} onChange={e=>updateForm(key,e.target.value)}/></label>)}
                <label className="site-form-field full">
                  <span>Existing Customer (Optional)</span>

                  <select
                    value={form.customer_id}
                    onChange={(event) =>
                      handleCustomerSelect(event.target.value)
                    }
                  >
                    <option value="">Select existing customer</option>

                    {customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name}
                        {customer.plot_no
                          ? ` — Plot ${customer.plot_no}`
                          : ""}
                        {customer.mobile ? ` — ${customer.mobile}` : ""}
                      </option>
                    ))}
                  </select>

                  <small>
                    Select an existing customer if this visitor is already in
                    your CRM. Otherwise, leave it unselected.
                  </small>
                </label>

                <label className="site-form-field">
                  <span>Date <b>*</b></span>
                  <div className="site-input-with-icon">
                    <CalendarDays size={17} />
                    <input
                      type="date"
                      value={form.visit_date}
                      onChange={(event) =>
                        updateForm("visit_date", event.target.value)
                      }
                    />
                  </div>
                </label>

                <label className="site-form-field">
                  <span>Time</span>
                  <div className="site-input-with-icon">
                    <Clock3 size={17} />
                    <input
                      type="time"
                      value={form.visit_time}
                      onChange={(event) =>
                        updateForm("visit_time", event.target.value)
                      }
                    />
                  </div>
                </label>

                <label className="site-form-field">
                  <span>Status</span>
                  <select
                    value={form.status}
                    onChange={(event) =>
                      updateForm("status", event.target.value)
                    }
                  >
                    <option>Scheduled</option>
                    <option>Completed</option>
                    <option>Rescheduled</option>
                    <option>Cancelled</option>
                  </select>
                </label>

                <label className="site-form-field">
                  <span>Assigned Person</span>
                  <input
                    type="text"
                    placeholder="Enter staff / agent name"
                    value={form.assigned_to}
                    onChange={(event) =>
                      updateForm("assigned_to", event.target.value)
                    }
                  />
                </label>

                <section className="sv-pickup-box">
                  <div className="sv-pickup-heading">
                    <div><strong><MapPin size={18}/> Pickup Facility</strong><small>Arrange pickup from a preferred location.</small></div>
                    <div className="sv-pickup-choice" role="group" aria-label="Pickup required">
                      {[true,false].map(value => <label key={String(value)}><input type="radio" name="pickup_required" checked={form.pickup_required === value} disabled={linkedRequest || saving} onChange={() => setForm(prev => ({...prev,pickup_required:value,pickup_point:value ? prev.pickup_point : "",pickup_address:value ? prev.pickup_address : ""}))}/>{value ? "Yes" : "No"}</label>)}
                    </div>
                  </div>
                  {form.pickup_required && <div className="site-form-grid sv-pickup-fields">
                    <label className="site-form-field"><span>Pickup Point <b>*</b></span>
                      <select required value={form.pickup_point} disabled={linkedRequest || pickupLoading || saving} onChange={e=>updateForm("pickup_point",e.target.value)}>
                        <option value="">{pickupLoading ? "Loading pickup points..." : "Select pickup point"}</option>
                        {[...new Set([...pickupOptions,...(form.pickup_point ? [form.pickup_point] : [])])].map(point=><option key={point} value={point}>{point}</option>)}
                      </select>
                    </label>
                    <label className="site-form-field"><span>Pickup Address (Optional)</span><textarea maxLength={500} value={form.pickup_address} disabled={saving} onChange={e=>updateForm("pickup_address",e.target.value)} placeholder="Enter pickup address or landmark..."/></label>
                    {pickupError && <small className="sv-pickup-help" role="alert">{pickupError}</small>}
                  </div>}
                  {linkedRequest && <small className="sv-pickup-help">Pickup point is retained from the original website request.</small>}
                </section>
                <label className="site-form-field full">
                  <span>Notes</span>
                  <textarea
                    placeholder="Add visit requirements, discussion points or remarks..."
                    value={form.notes}
                    onChange={(event) =>
                      updateForm("notes", event.target.value)
                    }
                  />
                </label>
              </div>

              <div className="site-visits-modal-footer">
                <button
                  type="button"
                  className="site-visits-secondary"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="site-visits-primary"
                  disabled={saving}
                >
                  <CheckCircle2 size={18} />
                  {saving ? "Saving..." : "Save Site Visit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {confirmation && <div className="svr-overlay"><section className="svr-modal svr-confirm" role="dialog" aria-modal="true" aria-label="Visit notification"><header><h2><CheckCircle2 size={23}/> {confirmation.status === "Cancelled" ? "Site Visit Cancelled" : confirmation.status === "Completed" ? "Site Visit Completed" : "Site Visit Confirmed"}</h2><button onClick={()=>setConfirmation(null)} aria-label="Close"><X size={20}/></button></header><div className="svr-body"><div className="svr-grid svr-visitor-grid">{[["Visitor",confirmation.visitor_name],["Venture",confirmation.venture_name],["Date",formatDate(confirmation.visit_date)],["Time",formatTime(confirmation.visit_time)],["Pickup Point",confirmation.pickup_point || "Self travel"],["Pickup Address",confirmation.pickup_address]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v || "—"}</strong></div>)}</div><h3>Customer Notification</h3><div className="svr-fields"><label>Editable WhatsApp message (if text is missing in WhatsApp, press Ctrl + V)<textarea rows={7} value={message} onChange={e=>setMessage(e.target.value)}/></label></div>{!whatsappLink(confirmation,message) && <p className="svr-error">A valid Indian mobile number is required.</p>}</div><footer><button onClick={()=>setConfirmation(null)}>Close</button><button onClick={()=>{editVisit(confirmation);setConfirmation(null);}}><Pencil size={16}/> Edit Visit</button><button className="approve" disabled={!message.trim() || !whatsappLink(confirmation,message)} onClick={()=>openWhatsAppWithMessage(confirmation,message)}><MessageCircle size={16}/> Open WhatsApp</button></footer></section></div>}
      {selected && <div className="svr-overlay" onClick={()=>!reviewBusy && setSelected(null)}>
        <section className="svr-modal" role="dialog" aria-modal="true" aria-labelledby="svr-title" onClick={e=>e.stopPropagation()}>
          <header><h2 id="svr-title"><CalendarDays size={23}/> Site Visit Request Details</h2><span className={`svr-status ${selected.status}`}>{statusLabel(selected.status)}</span><button aria-label="Close" disabled={reviewBusy} onClick={()=>setSelected(null)}><X size={20}/></button></header>
          <div className="svr-body">
            <h3><UserRound size={17}/> Visitor Information</h3><div className="svr-grid svr-visitor-grid">{[["Full Name",selected.full_name],["Mobile Number",selected.mobile],["Alternate Mobile",selected.alternate_mobile],["Email Address",selected.email]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v || "—"}</strong></div>)}</div>
            <div className="svr-contact"><a href={`tel:${String(selected.mobile || "").replace(/[^+0-9]/g,"")}`}><Phone size={15}/> Call Visitor</a>{whatsappLink(selected) && <a href={whatsappLink(selected) || "#"} onClick={e=>{e.preventDefault(); const linked=visits.find(v=>v.request_id===selected.id); if (["confirmed","completed","cancelled"].includes(selected.status) && linked) {setSelected(null); notifyVisit(linked); return;} const state=selected.status; const text=`Dear ${selected.full_name},\n\nYour site visit request with R Dream Infra Developers is ${state === "confirmed" ? "confirmed" : state === "pending" ? "awaiting confirmation" : state === "rejected" ? "not approved" : state}.\n\nVenture: ${selected.venture}\nDate: ${formatDate(selected.visit_date)}\nTime: ${formatTime(selected.visit_time)}\nVisitors: ${selected.visitors || 1}\n\nThank you for choosing R Dream Infra Developers.`; openWhatsAppWithMessage(selected,text);}}><MessageCircle size={16}/> WhatsApp</a>}</div>
            <h3><MapPin size={17}/> Visit Information</h3><div className="svr-grid svr-visit-grid">{[["Venture",selected.venture],["Visit Date",formatDate(selected.visit_date)],["Visit Time",formatTime(selected.visit_time)],["Pickup Point",selected.pickup_point],["Visitors",selected.visitors],["Customer Consent",selected.consent ? "Accepted":"Not accepted"]].map(([k,v])=><div key={k}><small>{k}</small><strong className={k === "Customer Consent" ? (selected.consent ? "svr-consent accepted" : "svr-consent") : undefined}>{k === "Customer Consent" && <ShieldCheck size={14}/>} {v ?? "—"}</strong></div>)}</div>
            <h3><ClipboardList size={17}/> Admin Review</h3>
            {selected.status === "pending" ? <><div className="svr-fields"><label>Assigned Staff<input value={staff} disabled={reviewBusy} onChange={e=>setStaff(e.target.value)} placeholder="Enter staff name"/></label><label>Admin Remarks<textarea value={remarks} disabled={reviewBusy} onChange={e=>setRemarks(e.target.value)} placeholder="Optional remarks (a default rejection reason is used if blank)"/></label></div>{rescheduling && <div className="svr-fields"><label>New Date<input type="date" min={todayIST()} value={newDate} onChange={e=>setNewDate(e.target.value)} disabled={reviewBusy}/></label><label>New Time<input type="time" value={newTime} onChange={e=>setNewTime(e.target.value)} disabled={reviewBusy}/></label></div>}</> : <p>{selected.admin_remarks || "No remarks"}</p>}
            {visitMatches(selected,requests,{excludeId:selected.id}).length > 0 && <div className="rddup-detail">Possible duplicate website request for the same contact, venture, date and time.</div>}
          {reviewError && <p role="alert" className="svr-error">{reviewError}</p>}
          </div>
          <footer>{["confirmed","completed","cancelled"].includes(selected.status) && <button disabled={reviewBusy} onClick={()=>{const v=visits.find(v=>v.request_id===selected.id); if(!v){setReviewError("Linked visit not found. Refresh scheduled visits.");return;} setSelected(null);editVisit(v);}}><Pencil size={16}/> Edit Visit</button>}<button disabled={reviewBusy} onClick={()=>setSelected(null)}>Close</button>{selected.status === "pending" && <><button className="reject" disabled={reviewBusy} onClick={()=>review("reject")}><X size={16}/> Reject</button><button className="svr-reschedule" disabled={reviewBusy} onClick={()=>setRescheduling(v=>!v)}><CalendarDays size={16}/>{rescheduling?"Cancel change":"Reschedule"}</button><button className="approve" disabled={reviewBusy} onClick={()=>review(rescheduling?"reschedule":"approve")}><CheckCircle2 size={16}/>{reviewBusy?"Saving...":rescheduling?"Confirm New Time":"Approve"}</button></>}</footer>
        </section>
      </div>}
    </div>
    </div>
    </>
  );
}

export default SiteVisits;
