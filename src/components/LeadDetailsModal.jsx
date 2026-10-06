import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Edit3,
  FileText,
  MessageCircle,
  Phone,
  Plus,
  Target,
  UserRound,
  X,
} from "lucide-react";
import Swal from "sweetalert2";
import { supabase } from "../services/supabase";
import "./LeadDetailsModal.css";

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

const STATUS_COLORS = {
  New: "blue",
  Contacted: "purple",
  Interested: "cyan",
  "Site Visit": "gold",
  "Follow-up": "orange",
  Negotiation: "pink",
  Booking: "cyan",
  Payment: "green",
  Sold: "green",
  Registration: "green",
  Lost: "red",
};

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

export default function LeadDetailsModal({
  lead,
  venture,
  onClose,
  onEdit,
}) {
  const [activities, setActivities] = useState([]);

  const [loadingActivities, setLoadingActivities] =
    useState(true);

  const [showActivityForm, setShowActivityForm] =
    useState(false);

  const [savingActivity, setSavingActivity] =
    useState(false);

  const [activityForm, setActivityForm] =
    useState({
      activity_type: "Note",
      title: "",
      description: "",
      follow_up_date: "",
    });

  const statusColor =
    STATUS_COLORS[lead?.status] || "blue";

  const ventureName = useMemo(() => {
    if (!venture) return "—";

    const name =
      venture.venture_name ||
      venture.name ||
      venture.title ||
      "Venture";

    const village =
      venture.village ||
      "";

    return village
      ? `${name} — ${village}`
      : name;
  }, [venture]);

  useEffect(() => {
    if (!lead?.id) return;

    loadActivities();
  }, [lead?.id]);

  async function loadActivities() {
    setLoadingActivities(true);

    const { data, error } =
      await supabase
        .from("lead_activities")
        .select("*")
        .eq("lead_id", lead.id)
        .order("created_at", {
          ascending: false,
        });

    if (error) {
      console.error(
        "Activity load error:",
        error
      );

      setActivities([]);
    } else {
      setActivities(data || []);
    }

    setLoadingActivities(false);
  }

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

  async function addActivity(
    event
  ) {
    event.preventDefault();

    if (
      !activityForm.title.trim()
    ) {
      return;
    }

    setSavingActivity(true);

    const { data, error } =
      await supabase
        .from("lead_activities")
        .insert({
          lead_id: lead.id,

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

    setSavingActivity(false);

    if (error) {
      console.error(
        "Activity save error:",
        error
      );

      await Swal.fire({
        title: "Unable to Save",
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
      activity_type: "Note",
      title: "",
      description: "",
      follow_up_date: "",
    });

    setShowActivityForm(false);
  }

  function callLead() {
    window.location.href =
      `tel:${lead.mobile}`;
  }

  function whatsappLead() {
    const phone =
      String(
        lead.mobile || ""
      ).replace(
        /\D/g,
        ""
      );

    if (!phone) return;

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

  if (!lead) {
    return null;
  }

  return (
    <div
      className="lead-details-backdrop"
      onMouseDown={onClose}
    >
      <div
        className="lead-details-modal"
        onMouseDown={(event) =>
          event.stopPropagation()
        }
      >
        {/* HEADER */}

        <div className="lead-details-header">
          <div className="lead-details-header-left">
            <div className="lead-details-avatar">
              {getInitial(
                lead.name
              )}
            </div>

            <div>
              <span className="lead-details-eyebrow">
                LEAD DETAILS
              </span>

              <h2>
                {lead.name}
              </h2>

              <p>
                {lead.mobile}
                {lead.source
                  ? ` • ${lead.source}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="lead-details-header-actions">
            <button
              type="button"
              onClick={callLead}
              title="Call Lead"
            >
              <Phone size={17} />
            </button>

            <button
              type="button"
              onClick={
                whatsappLead
              }
              title="WhatsApp"
            >
              <MessageCircle
                size={17}
              />
            </button>

            <button
              type="button"
              onClick={() =>
                onEdit(lead)
              }
              title="Edit Lead"
            >
              <Edit3 size={17} />
            </button>

            <button
              type="button"
              className="lead-details-close"
              onClick={onClose}
              title="Close"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* STATUS BAR */}

        <div className="lead-details-status-bar">
          <div>
            <span>
              CURRENT STATUS
            </span>

            <strong
              className={`details-status ${statusColor}`}
            >
              {lead.status}
            </strong>
          </div>

          <div>
            <span>
              NEXT FOLLOW-UP
            </span>

            <strong>
              {formatDate(
                lead.next_follow_up
              )}
            </strong>
          </div>

          <div>
            <span>
              BUDGET
            </span>

            <strong className="details-budget">
              {formatCurrency(
                lead.budget
              )}
            </strong>
          </div>
        </div>

        <div className="lead-details-body">
          {/* LEFT */}

          <div className="lead-details-left">
            <section className="details-card">
              <div className="details-card-title">
                <UserRound size={18} />
                Contact Information
              </div>

              <div className="details-grid">
                <div>
                  <span>
                    Name
                  </span>
                  <strong>
                    {lead.name ||
                      "—"}
                  </strong>
                </div>

                <div>
                  <span>
                    Mobile
                  </span>
                  <strong>
                    {lead.mobile ||
                      "—"}
                  </strong>
                </div>

                <div>
                  <span>
                    Alternate Mobile
                  </span>
                  <strong>
                    {lead.alternate_mobile ||
                      "—"}
                  </strong>
                </div>

                <div>
                  <span>
                    Source
                  </span>
                  <strong>
                    {lead.source ||
                      "—"}
                  </strong>
                </div>

                <div>
                  <span>
                    Assigned Sales Person
                  </span>
                  <strong>
                    {lead.assigned_to ||
                      "Unassigned"}
                  </strong>
                </div>
              </div>
            </section>

            <section className="details-card">
              <div className="details-card-title">
                <Target size={18} />
                Property Interest
              </div>

              <div className="details-grid">
                <div className="details-grid-wide">
                  <span>
                    Interested Venture
                  </span>

                  <strong>
                    {ventureName}
                  </strong>
                </div>

                <div>
                  <span>
                    Interested Phase
                  </span>

                  <strong>
                    {lead.interested_phase ||
                      "—"}
                  </strong>
                </div>

                <div>
                  <span>
                    Preferred Plot Size
                  </span>

                  <strong>
                    {lead.preferred_plot_size
                      ? `${lead.preferred_plot_size} Sq.Yds`
                      : "Any size"}
                  </strong>
                </div>

                <div>
                  <span>
                    Preferred Facing
                  </span>

                  <strong>
                    {lead.preferred_facing ||
                      "Any facing"}
                  </strong>
                </div>

                <div>
                  <span>
                    Budget
                  </span>

                  <strong className="details-budget">
                    {formatCurrency(
                      lead.budget
                    )}
                  </strong>
                </div>
              </div>
            </section>

            <section className="details-card">
              <div className="details-card-title">
                <FileText size={18} />
                Lead Notes
              </div>

              <div className="details-notes">
                {lead.notes ||
                  "No notes have been added for this lead."}
              </div>
            </section>
          </div>

          {/* RIGHT */}

          <div className="lead-details-right">
            <section className="details-card activity-card">
              <div className="activity-header">
                <div>
                  <div className="details-card-title">
                    <Clock3 size={18} />
                    Activity Timeline
                  </div>

                  <p>
                    Track every important
                    interaction with this lead.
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
                  <Plus size={16} />
                  Add Activity
                </button>
              </div>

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
                        value={
                          activityForm.activity_type
                        }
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
                              {item}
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
                        value={
                          activityForm.follow_up_date
                        }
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
                      value={
                        activityForm.title
                      }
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
                      value={
                        activityForm.description
                      }
                      onChange={
                        updateActivityField
                      }
                      placeholder="Add details about this activity..."
                      rows="3"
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

              {loadingActivities ? (
                <div className="activity-loading">
                  Loading activities...
                </div>
              ) : activities.length ===
                0 ? (
                <div className="activity-empty">
                  <Clock3
                    size={30}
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
                    (activity) => (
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
                                size={14}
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
  );
}