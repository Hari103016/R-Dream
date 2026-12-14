
import { supabase } from "./supabase";

// Fetch website site visit requests
export async function getSiteVisitRequests() {
  const { data, error } = await supabase
    .from("site_visit_requests")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;

  return data || [];
}

// Approve, reject or reschedule a request
export async function reviewSiteVisitRequest({
  requestId,
  action,
  remarks = "",
  visitDate = null,
  visitTime = null,
  assignedTo = "",
}) {
  if (
    !requestId ||
    !["approve", "reject", "reschedule"].includes(action)
  ) {
    throw new Error("Invalid request action.");
  }

  if (action === "reject" && !remarks.trim()) {
    throw new Error("Please enter a rejection reason.");
  }

  if (
    action === "reschedule" &&
    (!visitDate || !visitTime)
  ) {
    throw new Error("Select a new date and time.");
  }

  const { data, error } = await supabase.rpc(
    "review_site_visit_request",
    {
      p_request_id: requestId,
      p_action: action,
      p_remarks: remarks.trim() || null,
      p_visit_date: visitDate || null,
      p_visit_time: visitTime || null,
      p_assigned_to: assignedTo.trim() || null,
    }
  );

  if (error) throw error;

  return data;
}

// Edit site visit after confirmation
export async function editConfirmedSiteVisit(id, payload) {
  const { data, error } = await supabase.rpc(
    "edit_confirmed_site_visit",
    {
      p_id: id,
      p_data: payload,
    }
  );

  if (error) throw error;

  return data;
}
