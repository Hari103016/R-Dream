import Swal from "sweetalert2";
import { supabase } from "./supabase";

/* CONFIRM AND DELETE CUSTOMER */

export async function confirmAndDeleteCustomer(customer) {
  const result = await Swal.fire({
    title: "Delete Customer?",

    text: `Move ${customer.name} to Recycle Bin and release assigned plots?`,

    icon: "warning",

    showCancelButton: true,

    confirmButtonColor: "#dc2626",
    cancelButtonColor: "#334155",

    confirmButtonText: "Move to Recycle Bin",
    cancelButtonText: "Cancel",

    focusCancel: true,
  });

  if (!result.isConfirmed) {
    return false;
  }

  /* MOVE CUSTOMER TO RECYCLE BIN */

  const { data, error } = await supabase.rpc(
    "rd_move_customer_to_recycle_bin",
    {
      p_id: String(customer.id),
    }
  );

  if (error) {
    throw error;
  }

  if (data !== true) {
    throw new Error(
      "Customer deletion was not confirmed."
    );
  }

  return true;
}