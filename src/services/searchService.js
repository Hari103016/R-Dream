import { supabase } from "../services/supabase";

/* ==========================================================
   GLOBAL SEARCH
   Searches:
   1. Customers
   2. Plots
   3. Payments
   4. Ventures
========================================================== */

export async function searchCustomers(searchText) {
  const value = String(searchText || "").trim();

  if (!value) return [];

  try {
    const [
      customerResult,
      plotResult,
      paymentResult,
      ventureResult,
    ] = await Promise.all([
      /* ------------------------------------------------------
         CUSTOMERS
      ------------------------------------------------------ */
      supabase
        .from("customers")
        .select(`
          id,
          name,
          mobile,
          plot_no,
          status
        `)
        .or(
          `name.ilike.%${value}%,mobile.ilike.%${value}%,plot_no.ilike.%${value}%`
        )
        .limit(10),

      /* ------------------------------------------------------
         PLOTS
      ------------------------------------------------------ */
      supabase
        .from("plots")
        .select(`
          id,
          plot_no,
          plot_size,
          facing,
          road_width,
          rate,
          price,
          status,
          venture_id
        `)
        .or(
          `plot_no.ilike.%${value}%,facing.ilike.%${value}%,status.ilike.%${value}%`
        )
        .limit(10),

      /* ------------------------------------------------------
         PAYMENTS
      ------------------------------------------------------ */
      supabase
        .from("payments")
        .select(`
          id,
          customer_id,
          amount,
          payment_mode,
          payment_date,
          remarks
        `)
        .or(
          `payment_mode.ilike.%${value}%,remarks.ilike.%${value}%`
        )
        .limit(10),

      /* ------------------------------------------------------
         VENTURES
      ------------------------------------------------------ */
      supabase
        .from("ventures")
        .select(`
          id,
          venture_name,
          village,
          phase_name
        `)
        .or(
          `venture_name.ilike.%${value}%,village.ilike.%${value}%,phase_name.ilike.%${value}%`
        )
        .limit(10),
    ]);

    if (customerResult.error) {
      console.error(
        "Customer search error:",
        customerResult.error
      );
    }

    if (plotResult.error) {
      console.error(
        "Plot search error:",
        plotResult.error
      );
    }

    if (paymentResult.error) {
      console.error(
        "Payment search error:",
        paymentResult.error
      );
    }

    if (ventureResult.error) {
      console.error(
        "Venture search error:",
        ventureResult.error
      );
    }

    const customers = (customerResult.data || []).map(
      (customer) => ({
        ...customer,
        result_type: "customer",
      })
    );

    const plots = (plotResult.data || []).map(
      (plot) => ({
        ...plot,
        result_type: "plot",
      })
    );

    const payments = (paymentResult.data || []).map(
      (payment) => ({
        ...payment,
        result_type: "payment",
      })
    );

    const ventures = (ventureResult.data || []).map(
      (venture) => ({
        ...venture,
        result_type: "venture",
      })
    );

    return [
      ...customers,
      ...plots,
      ...payments,
      ...ventures,
    ];
  } catch (error) {
    console.error(
      "Global Search Error:",
      error
    );

    return [];
  }
}