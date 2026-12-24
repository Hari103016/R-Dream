import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getDuplicateRecords, contactMatches, confirmPossibleDuplicates } from "../services/duplicateService";
import {
  Download,
  RefreshCw,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Edit3,
  Filter,
  History,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Target,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import Swal from "sweetalert2";
import { useSuccessPopup } from "../context/SuccessPopupContext";
import { supabase } from "../services/supabase";
import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";
import "./LeadManagement.css";

/* =========================================================
   CONSTANTS
   ========================================================= */

const STATUS_OPTIONS = [
  "New",
  "Contacted",
  "Interested",
  "Site Visit",
  "Follow-up",
  "Negotiation",
  "Booking",
  "Payment",
  "Sold",
  "Registration",
  "Lost",
];

const SOURCE_OPTIONS = [
  "Website",
  "WhatsApp",
  "Facebook",
  "Instagram",
  "Referral",
  "Walk-in",
  "Phone",
  "Other",
];

const ACTIVITY_TYPES = [
  "Note",
  "Call",
  "WhatsApp",
  "Site Visit",
  "Follow-up",
  "Negotiation",
  "Booking",
  "Payment",
  "Status Change",
];

const EMPTY_FORM = {
  name: "",
  mobile: "",
  alternate_mobile: "",
  source: "Website",
  venture_id: "",
  interested_phase: "",
  preferred_plot_size: "",
  preferred_facing: "",
  budget: "",
  assigned_to: "",
  next_follow_up: "",
  notes: "",
  status: "New",
};

const EMPTY_ACTIVITY = {
  activity_type: "Note",
  title: "",
  description: "",
  follow_up_date: "",
};

/* =========================================================
   HELPERS
   ========================================================= */

function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getInitial(name) {
  return (
    String(name || "L")
      .trim()
      .charAt(0)
      .toUpperCase() || "L"
  );
}

function getVentureName(venture) {
  return (
    venture?.venture_name ||
    venture?.name ||
    venture?.title ||
    "Venture"
  );
}

function getVillage(venture) {
  return (
    venture?.village ||
    venture?.location ||
    ""
  );
}

function getPhaseName(venture) {
  return (
    venture?.phase_name ||
    venture?.phase ||
    ""
  );
}

function getVentureGroupKey(venture) {
  return `${getVentureName(venture)}|||${getVillage(
    venture
  )}`;
}

function getVentureDisplayName(venture) {
  const name = getVentureName(venture);
  const village = getVillage(venture);

  return village
    ? `${name} — ${village}`
    : name;
}

function statusClass(status) {
  return String(status || "")
    .toLowerCase()
    .replace(/\s+/g, "-");
}

/* =========================================================
   MAIN COMPONENT
   ========================================================= */

export default function LeadManagement() {
  const showSuccess = useSuccessPopup();
  const duplicateLeadRef = useRef(false);
  const [view, setView] = useState("leads");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [enquiries, setEnquiries] = useState([]);
  const [enquiryLoading, setEnquiryLoading] = useState(false);
  const [enquiryError, setEnquiryError] = useState("");
  const [enquirySearch, setEnquirySearch] = useState("");
  const loadEnquiries = useCallback(async () => {
    setEnquiryLoading(true);
    setEnquiryError("");
    const { data, error } = await supabase.from("contact_enquiries")
      .select("id,full_name,mobile,email,venture,message,status,created_at")
      .order("created_at", { ascending: false });
    setEnquiries(error ? [] : data || []);
    if (error) setEnquiryError(error.message);
    setEnquiryLoading(false);
  }, []);
  useEffect(() => { if (view === "enquiries") loadEnquiries(); }, [view, loadEnquiries]);

  const [leads, setLeads] =
    useState([]);

  const [ventures, setVentures] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [search, setSearch] =
    useState("");

  const [statusFilter, setStatusFilter] =
    useState("All");

  const [sourceFilter, setSourceFilter] =
    useState("All");

  const [ventureFilter, setVentureFilter] =
    useState("All");

  const [showModal, setShowModal] =
    useState(false);

  const [editingLead, setEditingLead] =
    useState(null);

  const [selectedLead, setSelectedLead] =
    useState(null);

  const [form, setForm] =
    useState(EMPTY_FORM);

  const [notice, setNotice] =
    useState("");

  const [selectedVentureGroup, setSelectedVentureGroup] =
    useState("");

  /* =========================================================
     ACTIVITY STATES
     ========================================================= */

  const [activities, setActivities] =
    useState([]);

  const [loadingActivities, setLoadingActivities] =
    useState(false);

  const [showActivityForm, setShowActivityForm] =
    useState(false);

  const [savingActivity, setSavingActivity] =
    useState(false);

  const [activityForm, setActivityForm] =
    useState(EMPTY_ACTIVITY);

  /* =========================================================
     LOAD VENTURES
     ========================================================= */

  const loadVentures = useCallback(
    async () => {
      const { data, error } =
        await supabase
          .from("ventures")
          .select(
            "id, venture_name, village, phase_name, total_plots"
          )
          .order("venture_name", {
            ascending: true,
          })
          .order("village", {
            ascending: true,
          })
          .order("phase_name", {
            ascending: true,
          });

      if (error) {
        console.error(
          "Lead venture load error:",
          error
        );

        setVentures([]);

        setNotice(
          error.message ||
            "Unable to load ventures."
        );

        return;
      }

      setVentures(data || []);
    },
    []
  );

  /* =========================================================
     LOAD LEADS
     ========================================================= */

  const loadLeads = useCallback(
    async () => {
      setLoading(true);

      const { data, error } =
        await supabase
          .from("leads")
          .select("*")
          .order("created_at", {
            ascending: false,
          });

      if (error) {
        console.error(
          "Lead load error:",
          error
        );

        setLeads([]);

        setNotice(
          error.message ||
            "Unable to load leads."
        );
      } else {
        setLeads(data || []);
        setNotice("");
      }

      setLoading(false);
    },
    []
  );

  /* =========================================================
     INITIAL LOAD
     ========================================================= */

  useEffect(() => {
    loadVentures();
    loadLeads();
  }, [
    loadVentures,
    loadLeads,
  ]);

  /* =========================================================
     VENTURE MAP
     ========================================================= */

  const ventureMap = useMemo(() => {
    const map = new Map();

    ventures.forEach(
      (venture) => {
        map.set(
          String(venture.id),
          venture
        );
      }
    );

    return map;
  }, [ventures]);

  /* =========================================================
     UNIQUE VENTURE GROUPS
     ========================================================= */

  const ventureGroups = useMemo(() => {
    const map = new Map();

    ventures.forEach(
      (venture) => {
        const key =
          getVentureGroupKey(
            venture
          );

        if (!map.has(key)) {
          map.set(key, {
            key,
            name: getVentureName(
              venture
            ),
            village: getVillage(
              venture
            ),
            label:
              getVentureDisplayName(
                venture
              ),
          });
        }
      }
    );

    return Array.from(
      map.values()
    );
  }, [ventures]);

  /* =========================================================
     PHASES FOR SELECTED VENTURE
     ========================================================= */

  const phaseOptions = useMemo(() => {
    if (!selectedVentureGroup) {
      return [];
    }

    const rows =
      ventures.filter(
        (venture) =>
          getVentureGroupKey(
            venture
          ) ===
          selectedVentureGroup
      );

    const unique = new Map();

    rows.forEach(
      (venture) => {
        const phase =
          getPhaseName(
            venture
          );

        if (!phase) return;

        if (!unique.has(phase)) {
          unique.set(
            phase,
            venture
          );
        }
      }
    );

    return Array.from(
      unique.values()
    );
  }, [
    ventures,
    selectedVentureGroup,
  ]);

  /* =========================================================
     FILTER LEADS
     ========================================================= */

  const filteredLeads = useMemo(() => {
    const query =
      search
        .trim()
        .toLowerCase();

    return leads.filter(
      (lead) => {
        const matchesSearch =
          !query ||
          [
            lead.name,
            lead.mobile,
            lead.alternate_mobile,
            lead.source,
            lead.assigned_to,
            lead.preferred_facing,
            lead.interested_phase,
            lead.notes,
          ].some((value) =>
            String(value || "")
              .toLowerCase()
              .includes(query)
          );

        const matchesStatus =
          statusFilter ===
            "All" ||
          lead.status ===
            statusFilter;

        const matchesSource =
          sourceFilter ===
            "All" ||
          lead.source ===
            sourceFilter;

        const matchesVenture =
          ventureFilter ===
            "All" ||
          String(
            lead.venture_id
          ) ===
            String(
              ventureFilter
            );

        return (
          (view !== "followups" || (lead.next_follow_up && lead.status !== "Lost")) &&
          matchesSearch &&
          matchesStatus &&
          matchesSource &&
          matchesVenture
        );
      }
    );
  }, [
    leads,
    search,
    statusFilter,
    sourceFilter,
    ventureFilter,
    view,
  ]);

  /* =========================================================
     STATS
     ========================================================= */

  const stats = useMemo(() => {
    const active =
      leads.filter(
        (lead) =>
          lead.status !==
          "Lost"
      );

    const today =
      new Date()
        .toISOString()
        .slice(0, 10);

    return {
      total: leads.length,

      newLeads:
        leads.filter(
          (lead) =>
            lead.status ===
            "New"
        ).length,

      active:
        active.length,

      siteVisits:
        leads.filter(
          (lead) =>
            lead.status ===
            "Site Visit"
        ).length,

      followUpsToday:
        leads.filter(
          (lead) =>
            lead.next_follow_up ===
              today &&
            lead.status !==
              "Lost"
        ).length,

      negotiations:
        leads.filter(
          (lead) =>
            lead.status ===
            "Negotiation"
        ).length,

      booked:
        leads.filter(
          (lead) =>
            [
              "Booking",
              "Payment",
              "Sold",
              "Registration",
            ].includes(
              lead.status
            )
        ).length,
    };
  }, [leads]);

  function exportLeads() {
    const cell = value => {
      let text = String(value ?? "");
      if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const fields = ["name", "mobile", "source", "status", "interested_phase", "budget", "next_follow_up", "assigned_to"];
    const csv = [fields.join(","), ...filteredLeads.map(lead => fields.map(key => cell(lead[key])).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], {type:"text/csv;charset=utf-8"}));
    const link = document.createElement("a"); link.href = url; link.download = "rdream-leads.csv"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    showSuccess("Lead Export Started!");
  }

  /* =========================================================
     OPEN ADD
     ========================================================= */

  function openAddModal() {
    setEditingLead(null);

    setForm({
      ...EMPTY_FORM,
    });

    setSelectedVentureGroup("");

    setShowModal(true);
  }

  /* =========================================================
     OPEN EDIT
     ========================================================= */

  function openEditModal(lead) {
    setEditingLead(lead);

    const venture =
      lead.venture_id
        ? ventureMap.get(
            String(
              lead.venture_id
            )
          )
        : null;

    const group =
      venture
        ? getVentureGroupKey(
            venture
          )
        : "";

    setSelectedVentureGroup(
      group
    );

    setForm({
      ...EMPTY_FORM,

      ...Object.fromEntries(Object.entries(lead).map(([key, value]) => [key, value ?? ""])),

      venture_id:
        lead.venture_id
          ? String(
              lead.venture_id
            )
          : "",

      interested_phase:
        lead.interested_phase ||
        "",

      preferred_plot_size:
        lead.preferred_plot_size ??
        "",

      budget:
        lead.budget ?? "",
    });

    setShowModal(true);
  }

  /* =========================================================
     CLOSE FORM MODAL
     ========================================================= */

  function closeModal() {
    if (saving) return;

    setShowModal(false);

    setEditingLead(null);

    setForm({
      ...EMPTY_FORM,
    });

    setSelectedVentureGroup("");
  }

  /* =========================================================
     FORM FIELD
     ========================================================= */

  function updateField(event) {
    const {
      name,
      value,
    } = event.target;

    setForm(
      (current) => ({
        ...current,
        [name]: value,
      })
    );
  }

  /* =========================================================
     VENTURE CHANGE
     ========================================================= */

  function handleVentureChange(
    event
  ) {
    const group =
      event.target.value;

    setSelectedVentureGroup(
      group
    );

    const rows =
      ventures.filter(
        (venture) =>
          getVentureGroupKey(
            venture
          ) === group
      );

    if (!rows.length) {
      setForm(
        (current) => ({
          ...current,
          venture_id: "",
          interested_phase: "",
        })
      );

      return;
    }

    /*
      Do not invent a phase.
      If phases exist, select the first actual DB phase.
      If no phase exists, keep phase empty.
    */

    const firstWithPhase =
      rows.find(
        (row) =>
          getPhaseName(
            row
          )
      );

    setForm(
      (current) => ({
        ...current,

        venture_id:
          String(
            (
              firstWithPhase ||
              rows[0]
            ).id
          ),

        interested_phase:
          firstWithPhase
            ? getPhaseName(
                firstWithPhase
              )
            : "",
      })
    );
  }

  /* =========================================================
     PHASE CHANGE
     ========================================================= */

  function handlePhaseChange(
    event
  ) {
    const phase =
      event.target.value;

    const row =
      ventures.find(
        (venture) =>
          getVentureGroupKey(
            venture
          ) ===
            selectedVentureGroup &&
          getPhaseName(
            venture
          ) === phase
      );

    setForm(
      (current) => ({
        ...current,

        interested_phase:
          phase,

        venture_id: row
          ? String(row.id)
          : current.venture_id,
      })
    );
  }

  /* =========================================================
     SAVE LEAD
     ========================================================= */

  async function saveLead(
    event
  ) {
    event.preventDefault();
    if (duplicateLeadRef.current || saving) return;

    if (
      !form.name.trim() ||
      !form.mobile.trim()
    ) {
      setNotice(
        "Lead name and mobile number are required."
      );

      return;
    }

    duplicateLeadRef.current = true;
    setSaving(true);
    setNotice("");

    const payload = {
      name:
        form.name.trim(),

      mobile:
        form.mobile.trim(),

      alternate_mobile:
        String(form.alternate_mobile || "").trim() ||
        null,

      source:
        form.source,

      venture_id:
        form.venture_id ||
        null,

      interested_phase:
        form.interested_phase.trim() ||
        null,

      preferred_plot_size:
        form.preferred_plot_size ===
        ""
          ? null
          : Number(
              form.preferred_plot_size
            ),

      preferred_facing:
        String(form.preferred_facing || "").trim() ||
        null,

      budget:
        form.budget === ""
          ? 0
          : Number(form.budget),

      assigned_to:
        String(form.assigned_to || "").trim() ||
        null,

      next_follow_up:
        form.next_follow_up ||
        null,

      notes:
        String(form.notes || "").trim() ||
        null,

      status:
        form.status,
    };

    let error;
    try {
      const fresh = await getDuplicateRecords("leads");
      const matches = contactMatches(payload,fresh,editingLead?.id ?? null);
      const proceed = await confirmPossibleDuplicates(matches,{
        message:"Another lead uses this mobile number. Continue only if this should be a separate lead.",
      });
      if (!proceed) {
        duplicateLeadRef.current = false;
        setSaving(false);
        return;
      }
      const query =
      editingLead
        ? supabase
            .from("leads")
            .update(
              payload
            )
            .eq(
              "id",
              editingLead.id
            )
        : supabase
            .from("leads")
            .insert(
              payload
            );

      ({error} = await query.select("id").single());
    } catch (err) { error=err; }
    duplicateLeadRef.current = false;
    setSaving(false);

    if (error) {
      console.error(
        "Lead save error:",
        error
      );

      setNotice(
        error.message ||
          "Unable to save lead."
      );

      return;
    }

    const wasEditing =
      Boolean(
        editingLead
      );

    setShowModal(false);
    setEditingLead(null);
    setForm({...EMPTY_FORM});
    setSelectedVentureGroup("");
    await loadLeads();

    showSuccess(wasEditing ? "Lead Updated Successfully!" : "Lead Added Successfully!");
  }

  /* =========================================================
     DELETE
     ========================================================= */

  async function deleteLead(
    lead
  ) {
    const result =
      await Swal.fire({
        title: "Delete Lead?",

        text: `${lead.name} will be removed from the lead pipeline.`,

        icon: "warning",

        showCancelButton:
          true,

        confirmButtonText:
          "Delete",

        cancelButtonText:
          "Cancel",

        confirmButtonColor:
          "#dc2626",
      });

    if (
      !result.isConfirmed
    ) {
      return;
    }

    const { error } =
      await supabase
        .from("leads")
        .delete()
        .eq(
          "id",
          lead.id
        ).select("id").single();

    if (error) {
      console.error(
        "Lead delete error:",
        error
      );

      setNotice(
        error.message ||
          "Unable to delete lead."
      );

      return;
    }

    if (
      selectedLead?.id ===
      lead.id
    ) {
      setSelectedLead(null);
    }

    await loadLeads();

    showSuccess("Lead Deleted Successfully!");
  }

  /* =========================================================
     STATUS UPDATE
     ========================================================= */

  async function updateStatus(
    lead,
    status
  ) {
    if (
      status ===
      lead.status
    ) {
      return;
    }

    const { error } =
      await supabase
        .from("leads")
        .update({
          status,
        })
        .eq(
          "id",
          lead.id
        ).select("id").single();

    if (error) {
      console.error(
        "Lead status update error:",
        error
      );

      setNotice(
        error.message ||
          "Unable to update lead status."
      );

      return;
    }

    setLeads(
      (current) =>
        current.map(
          (item) =>
            item.id ===
            lead.id
              ? {
                  ...item,
                  status,
                }
              : item
        )
    );

    if (
      selectedLead?.id ===
      lead.id
    ) {
      setSelectedLead(
        (current) =>
          current
            ? {
                ...current,
                status,
              }
            : current
      );
    }
    showSuccess("Lead Status Updated Successfully!");
  }

  /* =========================================================
     CALL
     ========================================================= */

  function callLead(
    lead
  ) {
    window.location.href =
      `tel:${lead.mobile}`;
  }

  /* =========================================================
     WHATSAPP
     ========================================================= */

  function whatsappLead(
    lead
  ) {
    const phone =
      String(
        lead.mobile || ""
      ).replace(
        /\D/g,
        ""
      );

    if (!phone) {
      return;
    }

    const normalized =
      phone.startsWith("91")
        ? phone
        : `91${phone}`;

    window.open(
      `https://wa.me/${normalized}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  /* =========================================================
     OPEN DETAILS
     ========================================================= */

  async function openLeadDetails(
    lead
  ) {
    setSelectedLead(lead);

    setShowActivityForm(
      false
    );

    setActivityForm({
      ...EMPTY_ACTIVITY,
    });

    await loadActivities(
      lead.id
    );
  }

  /* =========================================================
     LOAD ACTIVITIES
     ========================================================= */

  async function loadActivities(
    leadId
  ) {
    setLoadingActivities(
      true
    );

    const {
      data,
      error,
    } = await supabase
      .from(
        "lead_activities"
      )
      .select("*")
      .eq(
        "lead_id",
        leadId
      )
      .order(
        "created_at",
        {
          ascending: false,
        }
      );

    if (error) {
      console.error(
        "Activity load error:",
        error
      );

      setActivities([]);
    } else {
      setActivities(
        data || []
      );
    }

    setLoadingActivities(
      false
    );
  }

  /* =========================================================
     ACTIVITY FIELD
     ========================================================= */

  function updateActivityField(
    event
  ) {
    const {
      name,
      value,
    } = event.target;

    setActivityForm(
      (current) => ({
        ...current,
        [name]: value,
      })
    );
  }

  /* =========================================================
     ADD ACTIVITY
     ========================================================= */

  async function addActivity(
    event
  ) {
    event.preventDefault();

    if (
      !selectedLead ||
      !activityForm.title.trim()
    ) {
      return;
    }

    setSavingActivity(
      true
    );

    const {
      data,
      error,
    } = await supabase
      .from(
        "lead_activities"
      )
      .insert({
        lead_id:
          selectedLead.id,

        activity_type:
          activityForm.activity_type,

        title:
          activityForm.title.trim(),

        description:
          activityForm.description.trim() ||
          null,

        follow_up_date:
          activityForm.follow_up_date ||
          null,
      })
      .select()
      .single();

    setSavingActivity(
      false
    );

    if (error) {
      console.error(
        "Activity save error:",
        error
      );

      await Swal.fire({
        title:
          "Unable to Save",

        text:
          error.message ||
          "Activity could not be saved.",

        icon: "error",
      });

      return;
    }

    setActivities(
      (current) => [
        data,
        ...current,
      ]
    );

    setActivityForm({
      ...EMPTY_ACTIVITY,
    });

    setShowActivityForm(
      false
    );
    showSuccess(activityForm.activity_type === "Follow-up"
      ? "Follow-up Activity Added Successfully!"
      : "Activity Added Successfully!");
  }

  /* =========================================================
     RENDER
     ========================================================= */

  return (
    <div className="lead-page">

      <Topbar />
      <Sidebar />
      <div className="main-content lead-main">
        <main className="lead-body">
          <section className="lead-hero">
            <div><div className="lead-eyebrow">SALES WORKSPACE</div>
              <h1>Lead Management</h1>
              <p>Manage enquiries, follow-ups and your sales pipeline.</p>
            </div>
            <button type="button" className="lead-add-button" onClick={openAddModal}><Plus size={17}/> Add Lead</button>
          </section>

          {/* =================================================
              STATS
          ================================================= */}

          <section className="lead-stats-grid">

            <div className="lead-stat blue">
              <Users />

              <div>
                <span>
                  Total Leads
                </span>

                <strong>
                  {
                    stats.total
                  }
                </strong>

                <small>
                  All enquiries
                </small>
              </div>
            </div>

            <div className="lead-stat purple">
              <Target />

              <div>
                <span>
                  New Leads
                </span>

                <strong>
                  {
                    stats.newLeads
                  }
                </strong>

                <small>
                  Need first contact
                </small>
              </div>
            </div>

            <div className="lead-stat green">
              <CheckCircle2 />

              <div>
                <span>
                  Active Pipeline
                </span>

                <strong>
                  {
                    stats.active
                  }
                </strong>

                <small>
                  Not lost
                </small>
              </div>
            </div>

            <div className="lead-stat orange">
              <CalendarDays />

              <div>
                <span>
                  Follow-ups Today
                </span>

                <strong>
                  {
                    stats.followUpsToday
                  }
                </strong>

                <small>
                  Due today
                </small>
              </div>
            </div>

            <div className="lead-stat cyan">
              <History />

              <div>
                <span>
                  Site Visits
                </span>

                <strong>
                  {
                    stats.siteVisits
                  }
                </strong>

                <small>
                  Current stage
                </small>
              </div>
            </div>

            <div className="lead-stat gold">
              <CheckCircle2 />

              <div>
                <span>
                  Booked / Sold
                </span>

                <strong>
                  {
                    stats.booked
                  }
                </strong>

                <small>
                  Converted
                </small>
              </div>
            </div>

          </section>

          {/* =================================================
              NOTICE
          ================================================= */}

          {notice && (
            <div className="lead-notice">

              <span>
                {notice}
              </span>

              <button
                type="button"
                onClick={() =>
                  setNotice("")
                }
              >
                <X size={16} />
              </button>

            </div>
          )}

          {/* =================================================
              TOOLBAR
          ================================================= */}

          <div className="lead-tabs" role="group" aria-label="Lead views">
            {[["leads", "All Leads"], ["enquiries", "Website Enquiries"], ["followups", "Follow-ups"]].map(([key,label]) => (
              <button key={key} type="button" aria-pressed={view === key} className={view === key ? "active" : ""} onClick={() => setView(key)}>{label}</button>
            ))}
          </div>
          {view === "enquiries" ? (
            <section className="lead-table-card lead-enquiries">
              <div className="lead-table-head"><div><h2>Website Enquiries</h2><p>Review incoming customer messages</p></div>
                <button className="lead-clear" onClick={loadEnquiries} disabled={enquiryLoading}><RefreshCw size={15}/> Refresh</button></div>
              <div className="lead-enquiry-search"><input aria-label="Search enquiries" placeholder="Search enquiries..." value={enquirySearch} onChange={e => setEnquirySearch(e.target.value)}/></div>
              {enquiryLoading ? <p className="lead-empty">Loading enquiries...</p> : enquiryError ? <p className="lead-empty" role="alert">Unable to load enquiries: {enquiryError}</p> : (
                <div className="lead-enquiry-grid">
                  {enquiries.filter(e => [e.full_name,e.mobile,e.email,e.venture,e.message,e.status].some(v => String(v || "").toLowerCase().includes(enquirySearch.toLowerCase()))).map(e => (
                    <article className="lead-enquiry" key={e.id}>
                      <div className="lead-enquiry-title"><strong>{e.full_name}</strong><span className="lead-source">{e.status}</span></div>
                      <p>{e.mobile} {e.email && ` · ${e.email}`}</p><p>{e.venture || "Venture not specified"} · {formatDateTime(e.created_at)}</p>
                      <p className="lead-enquiry-message">{e.message}</p>
                      {contactMatches(e,enquiries,e.id).length>0 && <span className="rddup-badge">Repeat Contact</span>}
                      <div className="lead-actions"><button title="Call" onClick={() => callLead(e)}><Phone size={15}/></button><button title="WhatsApp" onClick={() => whatsappLead(e)}><MessageCircle size={15}/></button>
                      <button className="lead-enquiry-add" onClick={() => { openAddModal(); setForm({...EMPTY_FORM,name:e.full_name || "",mobile:e.mobile || "",notes:[e.message,e.email && `Email: ${e.email}`,e.venture && `Requested venture: ${e.venture}`,`Website enquiry: ${e.id}`].filter(Boolean).join("\n")}); }}>Prepare Lead</button></div>
                    </article>
                  ))}
                  {!enquiries.some(e => [e.full_name,e.mobile,e.email,e.venture,e.message,e.status].some(v => String(v || "").toLowerCase().includes(enquirySearch.toLowerCase()))) && <p>No matching enquiries.</p>}
                </div>
              )}
            </section>
          ) : <>
          <section className="lead-toolbar-card">

            <div className="lead-toolbar-row">
              <button type="button" className="lead-clear" onClick={loadLeads} disabled={loading}><RefreshCw size={15}/> Refresh</button>
              <button type="button" className="lead-clear" onClick={exportLeads} disabled={loading || !filteredLeads.length}><Download size={15}/> Export CSV</button>

              <div className="lead-search">

                <Search
                  size={18}
                />

                <input
                  value={
                    search
                  }
                  onChange={(e) =>
                    setSearch(
                      e.target.value
                    )
                  }
                  placeholder="Search lead, mobile, source or salesperson..."
                />

              </div>

              <button
                type="button"
                className="lead-add-button"
                onClick={
                  openAddModal
                }
              >
                <Plus size={18} />
                Add Lead
              </button>

            </div>

            <button type="button" className="lead-mobile-filter-toggle" aria-expanded={filtersOpen} aria-controls="lead-filter-panel" onClick={() => setFiltersOpen(v => !v)}><Filter size={15}/> Filters {filtersOpen ? "−" : "+"}</button>
            <div id="lead-filter-panel" className={`lead-filter-row ${filtersOpen ? "filters-open" : ""}`}>

              <div className="lead-filter">

                <Filter
                  size={15}
                />

                <select
                  value={
                    statusFilter
                  }
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value
                    )
                  }
                >
                  <option value="All">
                    All Status
                  </option>

                  {STATUS_OPTIONS.map(
                    (item) => (
                      <option
                        key={
                          item
                        }
                        value={
                          item
                        }
                      >
                        {item}
                      </option>
                    )
                  )}
                </select>

                <ChevronDown
                  size={14}
                />

              </div>

              <div className="lead-filter">

                <select
                  value={
                    sourceFilter
                  }
                  onChange={(e) =>
                    setSourceFilter(
                      e.target.value
                    )
                  }
                >
                  <option value="All">
                    All Sources
                  </option>

                  {SOURCE_OPTIONS.map(
                    (item) => (
                      <option
                        key={
                          item
                        }
                        value={
                          item
                        }
                      >
                        {item}
                      </option>
                    )
                  )}
                </select>

                <ChevronDown
                  size={14}
                />

              </div>

              <div className="lead-filter">

                <select
                  value={
                    ventureFilter
                  }
                  onChange={(e) =>
                    setVentureFilter(
                      e.target.value
                    )
                  }
                >
                  <option value="All">
                    All Ventures
                  </option>

                  {ventures.map(
                    (venture) => (
                      <option
                        key={
                          venture.id
                        }
                        value={
                          venture.id
                        }
                      >
                        {
                          getVentureDisplayName(
                            venture
                          )
                        }

                        {getPhaseName(
                          venture
                        )
                          ? ` — ${getPhaseName(
                              venture
                            )}`
                          : ""}
                      </option>
                    )
                  )}
                </select>

                <ChevronDown
                  size={14}
                />

              </div>

              <button
                type="button"
                className="lead-clear"
                onClick={() => {
                  setSearch("");
                  setStatusFilter(
                    "All"
                  );
                  setSourceFilter(
                    "All"
                  );
                  setVentureFilter(
                    "All"
                  );
                }}
              >
                Clear Filters
              </button>

            </div>

          </section>

          {/* =================================================
              TABLE
          ================================================= */}

          <section className="lead-table-card">

            <div className="lead-table-head">

              <div>

                <span className="lead-section-label">
                  SALES PIPELINE
                </span>

                <h2>
                  Lead Register
                </h2>

                <p>
                  Showing{" "}
                  {
                    filteredLeads.length
                  }{" "}
                  of{" "}
                  {leads.length}{" "}
                  leads
                </p>

              </div>

              <span className="lead-live">
                <span />
                LOADED RECORDS
              </span>

            </div>

            {loading ? (
              <div className="lead-empty">

                <div className="lead-spinner" />

                <h3>
                  Loading leads...
                </h3>

              </div>
            ) : filteredLeads.length ===
              0 ? (
              <div className="lead-empty">

                <div className="lead-empty-icon">
                  <Target
                    size={28}
                  />
                </div>

                <h3>
                  No leads found
                </h3>

                <p>
                  Add your first
                  enquiry or change
                  the filters.
                </p>

                <button
                  type="button"
                  className="lead-add-button"
                  onClick={
                    openAddModal
                  }
                >
                  <Plus size={17} />
                  Add First Lead
                </button>

              </div>
            ) : (
              <>
              <div className="lead-mobile-cards">
                {filteredLeads.map(lead => {
                  const venture = ventureMap.get(String(lead.venture_id));
                  return <article className="lead-mobile-card" key={lead.id}>
                    <div className="lead-mobile-person">
                      <div className="lead-avatar">{getInitial(lead.name)}</div>
                      <div className="lead-mobile-identity"><button type="button" className="lead-name-button" onClick={() => openLeadDetails(lead)}>{lead.name}</button><small>{lead.assigned_to || "Unassigned"} · {lead.source || "—"}</small>{contactMatches(lead,leads,lead.id).length>0 && <span className="rddup-badge">Possible Duplicate</span>}</div>
                    </div>
                    <div className="lead-mobile-fields">
                      <div><small>Contact</small><span>{lead.mobile || "—"}</span>{lead.alternate_mobile && <span>{lead.alternate_mobile}</span>}</div>
                      <div><small>Venture / Phase</small><span>{venture ? getVillage(venture) || getVentureName(venture) : "—"}</span><span>{lead.interested_phase || getPhaseName(venture) || "—"}</span></div>
                      <div><small>Plot preference</small><span>{lead.preferred_plot_size ? `${lead.preferred_plot_size} Sq.Yds` : "Any size"}</span><span>{lead.preferred_facing || "Any facing"}</span></div>
                      <div><small>Budget</small><span className="lead-money">{formatCurrency(lead.budget)}</span></div>
                      <div><small>Next follow-up</small><span>{formatDate(lead.next_follow_up)}</span></div>
                      <div><small>Status</small><select aria-label={`Status for ${lead.name}`} className={`lead-status-select status-${statusClass(lead.status)}`} value={lead.status ?? ""} onChange={e => updateStatus(lead,e.target.value)}>{!STATUS_OPTIONS.includes(lead.status) && <option value={lead.status ?? ""}>{lead.status || "Select status"}</option>}{STATUS_OPTIONS.map(status => <option key={status} value={status}>{status}</option>)}</select></div>
                    </div>
                    <div className="lead-mobile-actions">
                      <button type="button" onClick={() => callLead(lead)}><Phone size={16}/>Call</button>
                      <button type="button" onClick={() => whatsappLead(lead)}><MessageCircle size={16}/>WhatsApp</button>
                      <button type="button" onClick={() => openEditModal(lead)}><Edit3 size={16}/>Edit</button>
                      <button type="button" className="danger" onClick={() => deleteLead(lead)}><Trash2 size={16}/>Delete</button>
                    </div>
                  </article>;
                })}
              </div>
              <div className="lead-table-wrap">

                <table className="lead-table">

                  <thead>

                    <tr>
                      <th>
                        LEAD
                      </th>

                      <th>
                        CONTACT
                      </th>

                      <th>
                        SOURCE
                      </th>

                      <th>
                        VENTURE / PHASE
                      </th>

                      <th>
                        INTEREST
                      </th>

                      <th>
                        BUDGET
                      </th>

                      <th>
                        NEXT FOLLOW-UP
                      </th>

                      <th>
                        STATUS
                      </th>

                      <th>
                        ACTIONS
                      </th>
                    </tr>

                  </thead>

                  <tbody>

                    {filteredLeads.map(
                      (lead) => {
                        const venture =
                          ventureMap.get(
                            String(
                              lead.venture_id
                            )
                          );

                        return (
                          <tr
                            key={
                              lead.id
                            }
                          >

                            <td>

                              <div className="lead-person">

                                <div className="lead-avatar">
                                  {getInitial(
                                    lead.name
                                  )}
                                </div>

                                <div>

                                  <button
                                    type="button"
                                    className="lead-name-button"
                                    onClick={() =>
                                      openLeadDetails(
                                        lead
                                      )
                                    }
                                  >
                                    {
                                      lead.name
                                    }
                                  </button>
                                  {contactMatches(lead,leads,lead.id).length>0 && <span className="rddup-badge">Possible Duplicate</span>}

                                  <small>
                                    {lead.assigned_to
                                      ? `Assigned: ${lead.assigned_to}`
                                      : "Unassigned"}
                                  </small>

                                </div>

                              </div>

                            </td>

                            <td>

                              <div className="lead-contact">

                                <span>
                                  {
                                    lead.mobile
                                  }
                                </span>

                                {lead.alternate_mobile && (
                                  <small>
                                    {
                                      lead.alternate_mobile
                                    }
                                  </small>
                                )}

                              </div>

                            </td>

                            <td>

                              <span className="lead-source">
                                {
                                  lead.source
                                }
                              </span>

                            </td>

                            <td>

                              <div className="lead-venture">

                                {venture
                                  ? getVentureDisplayName(
                                      venture
                                    )
                                  : "—"}

                                <small>
                                  Phase:{" "}
                                  {lead.interested_phase ||
                                    getPhaseName(
                                      venture
                                    ) ||
                                    "—"}
                                </small>

                              </div>

                            </td>

                            <td>

                              <div className="lead-interest">

                                <span>
                                  {lead.preferred_plot_size
                                    ? `${lead.preferred_plot_size} Sq.Yds`
                                    : "Any size"}
                                </span>

                                <small>
                                  {
                                    lead.preferred_facing ||
                                    "Any facing"
                                  }
                                </small>

                              </div>

                            </td>

                            <td className="lead-money">
                              {formatCurrency(
                                lead.budget
                              )}
                            </td>

                            <td>

                              <span
                                className={`lead-follow-date ${
                                  lead.next_follow_up &&
                                  lead.next_follow_up <=
                                    new Date()
                                      .toISOString()
                                      .slice(
                                        0,
                                        10
                                      )
                                    ? "due"
                                    : ""
                                }`}
                              >
                                {formatDate(
                                  lead.next_follow_up
                                )}
                              </span>

                            </td>

                            <td>

                              <select
                                className={`lead-status-select status-${statusClass(
                                  lead.status
                                )}`}
                                value={
                                  lead.status
                                }
                                onChange={(e) =>
                                  updateStatus(
                                    lead,
                                    e.target
                                      .value
                                  )
                                }
                              >
                                {STATUS_OPTIONS.map(
                                  (
                                    item
                                  ) => (
                                    <option
                                      key={
                                        item
                                      }
                                      value={
                                        item
                                      }
                                    >
                                      {
                                        item
                                      }
                                    </option>
                                  )
                                )}
                              </select>

                            </td>

                            <td>

                              <div className="lead-actions">

                                <button
                                  type="button"
                                  title="Call"
                                  onClick={() =>
                                    callLead(
                                      lead
                                    )
                                  }
                                >
                                  <Phone
                                    size={
                                      15
                                    }
                                  />
                                </button>

                                <button
                                  type="button"
                                  title="WhatsApp"
                                  onClick={() =>
                                    whatsappLead(
                                      lead
                                    )
                                  }
                                >
                                  <MessageCircle
                                    size={
                                      15
                                    }
                                  />
                                </button>

                                <button
                                  type="button"
                                  title="Edit"
                                  onClick={() =>
                                    openEditModal(
                                      lead
                                    )
                                  }
                                >
                                  <Edit3
                                    size={
                                      15
                                    }
                                  />
                                </button>

                                <button
                                  type="button"
                                  className="danger"
                                  title="Delete"
                                  onClick={() =>
                                    deleteLead(
                                      lead
                                    )
                                  }
                                >
                                  <Trash2
                                    size={
                                      15
                                    }
                                  />
                                </button>

                              </div>

                            </td>

                          </tr>
                        );
                      }
                    )}

                  </tbody>

                </table>

              </div>
              </>
            )}

          </section>

          </>}
        </main>

      </div>

      {/* =====================================================
          ADD / EDIT LEAD MODAL
      ===================================================== */}

      {showModal && (
        <div
          className="lead-modal-backdrop"
          onMouseDown={
            closeModal
          }
        >

          <div
            className="lead-modal rd-signature-modal" role="dialog" aria-modal="true" aria-labelledby="rd-lead-modal-title"
            onMouseDown={(e) =>
              e.stopPropagation()
            }
          >

            <div className="lead-modal-header">

              <div>

                <span>
                  LEAD MANAGEMENT
                </span>

                <h2 id="rd-lead-modal-title">
                  {editingLead
                    ? "Edit Lead"
                    : "Add New Lead"}
                </h2>

                <p>
                  Manage client information and property preferences.
                </p>

              </div>

              <button
                type="button"
                onClick={
                  closeModal
                }
              >
                <X size={21} />
              </button>

            </div>

            <form
              onSubmit={
                saveLead
              }
            >

              {notice && <div className="rd-lead-form-error" role="alert">{notice}</div>}
              {/* CONTACT */}

              <div className="lead-form-section">

                <h3>
                  Contact Information
                </h3>

                <div className="lead-form-grid three">

                  <label>
                    Lead Name *

                    <input
                      name="name"
                      value={form.name ?? ""}
                      onChange={
                        updateField
                      }
                      placeholder="Enter full name"
                      required
                    />
                  </label>

                  <label>
                    Mobile Number *

                    <input
                      name="mobile"
                      value={form.mobile ?? ""}
                      onChange={
                        updateField
                      }
                      placeholder="10 digit mobile"
                      required
                    />
                  </label>

                  <label>
                    Alternate Mobile

                    <input
                      name="alternate_mobile"
                      value={form.alternate_mobile ?? ""}
                      onChange={
                        updateField
                      }
                      placeholder="Optional"
                    />
                  </label>

                </div>

              </div>

              {/* QUALIFICATION */}

              <div className="lead-form-section">

                <h3>
                  Lead Qualification
                </h3>

                <div className="lead-form-grid three">

                  <label>
                    Lead Source

                    <select
                      name="source"
                      value={form.source ?? ""}
                      onChange={
                        updateField
                      }
                    >
                      {SOURCE_OPTIONS.map(
                        (item) => (
                          <option
                            key={
                              item
                            }
                            value={
                              item
                            }
                          >
                            {
                              item
                            }
                          </option>
                        )
                      )}
                    </select>
                  </label>

                  <label>
                    Lead Status

                    <select
                      name="status"
                      value={form.status ?? ""}
                      onChange={
                        updateField
                      }
                    >
                      {STATUS_OPTIONS.map(
                        (item) => (
                          <option
                            key={
                              item
                            }
                            value={
                              item
                            }
                          >
                            {
                              item
                            }
                          </option>
                        )
                      )}
                    </select>
                  </label>

                  <label>
                    Assigned Sales Person

                    <input
                      name="assigned_to"
                      value={form.assigned_to ?? ""}
                      onChange={
                        updateField
                      }
                      placeholder="Sales executive name"
                    />
                  </label>

                </div>

              </div>

              {/* PROPERTY */}

              <div className="lead-form-section">

                <h3>
                  Property Interest
                </h3>

                <div className="lead-form-grid three">

                  {/* VENTURE */}

                  <label>
                    Interested Venture

                    <select
                      value={
                        selectedVentureGroup
                      }
                      onChange={
                        handleVentureChange
                      }
                    >

                      <option value="">
                        Select Venture
                      </option>

                      {ventureGroups.map(
                        (
                          group
                        ) => (
                          <option
                            key={
                              group.key
                            }
                            value={
                              group.key
                            }
                          >
                            {
                              group.village || group.label
                            }
                          </option>
                        )
                      )}

                    </select>
                  </label>

                  {/* PHASE */}

                  <label>
                    Interested Phase

                    <select
                      value={form.interested_phase ?? ""}
                      onChange={
                        handlePhaseChange
                      }
                      disabled={
                        !selectedVentureGroup
                      }
                    >

                      <option value="">
                        {!selectedVentureGroup
                          ? "Select venture first"
                          : phaseOptions.length ===
                            0
                          ? "No phase available"
                          : "Select Phase"}
                      </option>

                      {phaseOptions.map(
                        (
                          venture
                        ) => (
                          <option
                            key={
                              venture.id
                            }
                            value={getPhaseName(
                              venture
                            )}
                          >
                            {getPhaseName(
                              venture
                            )}
                          </option>
                        )
                      )}

                    </select>

                  </label>

                  {/* SIZE */}

                  <label>
                    Preferred Plot Size

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      name="preferred_plot_size"
                      value={form.preferred_plot_size ?? ""}
                      onChange={
                        updateField
                      }
                      placeholder="Sq.Yds"
                    />
                  </label>

                  {/* FACING */}

                  <label>
                    Preferred Facing

                    <select
                      name="preferred_facing"
                      value={form.preferred_facing ?? ""}
                      onChange={
                        updateField
                      }
                    >
                      <option value="">
                        Any facing
                      </option>

                      <option>
                        East
                      </option>

                      <option>
                        West
                      </option>

                      <option>
                        North
                      </option>

                      <option>
                        South
                      </option>

                      <option>
                        Corner
                      </option>

                      <option>
                        North East
                      </option>
                    </select>
                  </label>

                  {/* BUDGET */}

                  <label>
                    Budget

                    <input
                      type="number"
                      min="0"
                      step="1"
                      name="budget"
                      value={form.budget ?? ""}
                      onChange={
                        updateField
                      }
                      placeholder="₹ Budget"
                    />
                  </label>

                  {/* FOLLOW UP */}

                  <label>
                    Next Follow-up

                    <input
                      type="date"
                      name="next_follow_up"
                      value={
                        form.next_follow_up ||
                        ""
                      }
                      onChange={
                        updateField
                      }
                    />
                  </label>

                </div>

              </div>

              {/* NOTES */}

              <div className="lead-form-section">

                <h3>
                  Notes
                </h3>

                <label className="lead-notes-label">

                  <textarea
                    name="notes"
                    value={form.notes ?? ""}
                    onChange={
                      updateField
                    }
                    rows="5"
                    placeholder="Customer requirements, discussions, budget, preferred plots..."
                  />

                </label>

              </div>

              {/* FOOTER */}

              <div className="lead-modal-footer">

                <button
                  type="button"
                  className="lead-cancel"
                  onClick={
                    closeModal
                  }
                  disabled={
                    saving
                  }
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="lead-save"
                  disabled={
                    saving
                  }
                >
                  {saving
                    ? "Saving..."
                    : editingLead
                    ? "Update Lead"
                    : "Create Lead"}
                </button>

              </div>

            </form>

          </div>

        </div>
      )}

      {/* =====================================================
          LEAD DETAILS MODAL
      ===================================================== */}

      {selectedLead && (
        <div
          className="lead-details-backdrop"
          onMouseDown={() =>
            setSelectedLead(null)
          }
        >

          <div
            className="lead-details-modal"
            onMouseDown={(e) =>
              e.stopPropagation()
            }
          >

            {/* HEADER */}

            <div className="lead-details-header">

              <div className="lead-details-header-left">

                <div className="lead-details-avatar">
                  {getInitial(
                    selectedLead.name
                  )}
                </div>

                <div>

                  <span>
                    LEAD DETAILS
                  </span>

                  <h2>
                    {
                      selectedLead.name
                    }
                  </h2>

                  <p>
                    {
                      selectedLead.mobile
                    }

                    {selectedLead.source &&
                      ` • ${selectedLead.source}`}
                  </p>

                </div>

              </div>

              <div className="lead-details-actions">

                <button
                  type="button"
                  onClick={() =>
                    callLead(
                      selectedLead
                    )
                  }
                  title="Call"
                >
                  <Phone size={17} />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    whatsappLead(
                      selectedLead
                    )
                  }
                  title="WhatsApp"
                >
                  <MessageCircle
                    size={17}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const lead =
                      selectedLead;

                    setSelectedLead(
                      null
                    );

                    openEditModal(
                      lead
                    );
                  }}
                  title="Edit"
                >
                  <Edit3 size={17} />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSelectedLead(
                      null
                    )
                  }
                  title="Close"
                >
                  <X size={20} />
                </button>

              </div>

            </div>

            {/* SUMMARY */}

            <div className="lead-details-summary">

              <div>
                <span>
                  CURRENT STATUS
                </span>

                <strong
                  className={`details-status status-${statusClass(
                    selectedLead.status
                  )}`}
                >
                  {
                    selectedLead.status
                  }
                </strong>
              </div>

              <div>
                <span>
                  NEXT FOLLOW-UP
                </span>

                <strong>
                  {formatDate(
                    selectedLead.next_follow_up
                  )}
                </strong>
              </div>

              <div>
                <span>
                  BUDGET
                </span>

                <strong className="details-budget">
                  {formatCurrency(
                    selectedLead.budget
                  )}
                </strong>
              </div>

            </div>

            {/* DETAILS BODY */}

            <div className="lead-details-body">

              {/* LEFT */}

              <div className="lead-details-left">

                <section className="details-card">

                  <div className="details-card-title">
                    <UserRound
                      size={18}
                    />
                    Contact Information
                  </div>

                  <div className="details-grid">

                    <div>
                      <span>
                        Name
                      </span>

                      <strong>
                        {
                          selectedLead.name
                        }
                      </strong>
                    </div>

                    <div>
                      <span>
                        Mobile
                      </span>

                      <strong>
                        {
                          selectedLead.mobile
                        }
                      </strong>
                    </div>

                    <div>
                      <span>
                        Alternate Mobile
                      </span>

                      <strong>
                        {selectedLead.alternate_mobile ||
                          "—"}
                      </strong>
                    </div>

                    <div>
                      <span>
                        Source
                      </span>

                      <strong>
                        {
                          selectedLead.source
                        }
                      </strong>
                    </div>

                    <div>
                      <span>
                        Sales Person
                      </span>

                      <strong>
                        {selectedLead.assigned_to ||
                          "Unassigned"}
                      </strong>
                    </div>

                  </div>

                </section>

                <section className="details-card">

                  <div className="details-card-title">
                    <Target
                      size={18}
                    />
                    Property Interest
                  </div>

                  <div className="details-grid">

                    <div className="details-wide">

                      <span>
                        Interested Venture
                      </span>

                      <strong>
                        {selectedLead.venture_id
                          ? getVentureDisplayName(
                              ventureMap.get(
                                String(
                                  selectedLead.venture_id
                                )
                              )
                            )
                          : "—"}
                      </strong>

                    </div>

                    <div>
                      <span>
                        Phase
                      </span>

                      <strong>
                        {
                          selectedLead.interested_phase ||
                          "—"
                        }
                      </strong>
                    </div>

                    <div>
                      <span>
                        Plot Size
                      </span>

                      <strong>
                        {selectedLead.preferred_plot_size
                          ? `${selectedLead.preferred_plot_size} Sq.Yds`
                          : "Any size"}
                      </strong>
                    </div>

                    <div>
                      <span>
                        Facing
                      </span>

                      <strong>
                        {
                          selectedLead.preferred_facing ||
                          "Any facing"
                        }
                      </strong>
                    </div>

                    <div>
                      <span>
                        Budget
                      </span>

                      <strong className="details-budget">
                        {formatCurrency(
                          selectedLead.budget
                        )}
                      </strong>
                    </div>

                  </div>

                </section>

                <section className="details-card">

                  <div className="details-card-title">
                    <History
                      size={18}
                    />
                    Notes
                  </div>

                  <div className="details-notes">
                    {selectedLead.notes ||
                      "No notes added."}
                  </div>

                </section>

              </div>

              {/* RIGHT */}

              <div className="lead-details-right">

                <section className="details-card activity-card">

                  <div className="activity-header">

                    <div>

                      <div className="details-card-title">
                        <Clock3
                          size={18}
                        />
                        Activity Timeline
                      </div>

                      <p>
                        Track all interactions
                        with this lead.
                      </p>

                    </div>

                    <button
                      type="button"
                      className="activity-add-button"
                      onClick={() =>
                        setShowActivityForm(
                          (current) =>
                            !current
                        )
                      }
                    >
                      <Plus size={15} />
                      Add Activity
                    </button>

                  </div>

                  {/* ACTIVITY FORM */}

                  {showActivityForm && (
                    <form
                      className="activity-form"
                      onSubmit={
                        addActivity
                      }
                    >

                      <div className="activity-form-grid">

                        <label>
                          Activity Type

                          <select
                            name="activity_type"
                            value={activityForm.activity_type ?? ""}
                            onChange={
                              updateActivityField
                            }
                          >
                            {ACTIVITY_TYPES.map(
                              (
                                item
                              ) => (
                                <option
                                  key={
                                    item
                                  }
                                  value={
                                    item
                                  }
                                >
                                  {
                                    item
                                  }
                                </option>
                              )
                            )}
                          </select>

                        </label>

                        <label>
                          Follow-up Date

                          <input
                            type="date"
                            name="follow_up_date"
                            value={activityForm.follow_up_date ?? ""}
                            onChange={
                              updateActivityField
                            }
                          />

                        </label>

                      </div>

                      <label>
                        Activity Title

                        <input
                          name="title"
                          value={activityForm.title ?? ""}
                          onChange={
                            updateActivityField
                          }
                          placeholder="Example: Customer requested site visit"
                          required
                        />

                      </label>

                      <label>
                        Description

                        <textarea
                          name="description"
                          value={activityForm.description ?? ""}
                          onChange={
                            updateActivityField
                          }
                          rows="3"
                          placeholder="Add activity details..."
                        />

                      </label>

                      <div className="activity-form-actions">

                        <button
                          type="button"
                          onClick={() =>
                            setShowActivityForm(
                              false
                            )
                          }
                        >
                          Cancel
                        </button>

                        <button
                          type="submit"
                          disabled={
                            savingActivity
                          }
                        >
                          {savingActivity
                            ? "Saving..."
                            : "Save Activity"}
                        </button>

                      </div>

                    </form>
                  )}

                  {/* TIMELINE */}

                  {loadingActivities ? (
                    <div className="activity-loading">
                      Loading activities...
                    </div>
                  ) : activities.length ===
                    0 ? (
                    <div className="activity-empty">

                      <Clock3
                        size={32}
                      />

                      <strong>
                        No activities yet
                      </strong>

                      <span>
                        Add the first activity
                        for this lead.
                      </span>

                    </div>
                  ) : (
                    <div className="activity-timeline">

                      {activities.map(
                        (
                          activity
                        ) => (
                          <div
                            className="activity-item"
                            key={
                              activity.id
                            }
                          >

                            <div className="activity-line">

                              <div className="activity-dot">
                                <CheckCircle2
                                  size={14}
                                />
                              </div>

                            </div>

                            <div className="activity-content">

                              <div className="activity-top">

                                <div>

                                  <span className="activity-type">
                                    {
                                      activity.activity_type
                                    }
                                  </span>

                                  <h4>
                                    {
                                      activity.title
                                    }
                                  </h4>

                                </div>

                                <time>
                                  {formatDateTime(
                                    activity.created_at
                                  )}
                                </time>

                              </div>

                              {activity.description && (
                                <p>
                                  {
                                    activity.description
                                  }
                                </p>
                              )}

                              {activity.follow_up_date && (
                                <div className="activity-followup">
                                  <CalendarDays
                                    size={
                                      13
                                    }
                                  />

                                  Follow-up:{" "}
                                  {formatDate(
                                    activity.follow_up_date
                                  )}
                                </div>
                              )}

                            </div>

                          </div>
                        )
                      )}

                    </div>
                  )}

                </section>

              </div>

            </div>

          </div>

        </div>
      )}

    </div>
  );
}