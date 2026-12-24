import { supabase } from "./supabase";

/* EXECUTE SUPABASE RPC */

async function call(name, args = {}) {
  const { data, error } = await supabase.rpc(name, args);

  if (error) throw error;

  return data;
}

/* FETCH INSTALLMENT MANAGEMENT DATA */

export async function getInstallmentManagement() {
  return call("rd_get_installment_management");
}

/* CREATE INSTALLMENT PLAN */

export async function createInstallmentPlan(
  customerId,
  balance,
  entries
) {
  return call("rd_create_installment_plan", {
    p_customer_id: customerId,
    p_expected_balance: balance,
    p_entries: entries,
  });
}

/* RESCHEDULE INSTALLMENT */

export async function rescheduleInstallment(
  id,
  dueDate
) {
  return call("rd_reschedule_installment", {
    p_entry_id: id,
    p_due_date: dueDate,
  });
}

/* CANCEL INSTALLMENT PLAN */

export async function cancelInstallmentPlan(id) {
  return call("rd_cancel_installment_plan", {
    p_plan_id: id,
  });
}

/* FETCH CUSTOMER DETAILS FOR PAYMENT MODAL */

export async function getInstallmentCustomer(id) {
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .eq("id", id)
    .single();

  if (error) throw error;

  return data;
}