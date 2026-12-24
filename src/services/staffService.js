import { supabase } from "../supabaseClient";

export const getStaff = async () => {
  const { data, error } = await supabase
    .from("crm_users")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data;
};

export const addStaff = async (staff) => {
  const { data, error } = await supabase
    .from("crm_users")
    .insert([
      {
        full_name: staff.full_name.trim(),
        email: staff.email.trim().toLowerCase(),
        phone: staff.phone.trim(),
        role: staff.role,
        status: "Inactive",
      },
    ])
    .select()
    .single();

  if (error) throw error;
  return data;
};

export const updateStaff = async (id, staff) => {
  const { data, error } = await supabase
    .from("crm_users")
    .update({
      full_name: staff.full_name.trim(),
      phone: staff.phone.trim(),
      role: staff.role,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return data;
};

export const updateStaffStatus = async (id, status) => {
  if (status !== "Inactive") {
    throw new Error(
      "Account activation will be enabled after login security testing."
    );
  }

  const { data, error } = await supabase
    .from("crm_users")
    .update({ status })
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return data;
};