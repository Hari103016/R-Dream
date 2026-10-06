import { useEffect, useMemo, useState } from "react";

import { useNavigate } from "react-router-dom";

import {
  Search,
  Download,
  Eye,
  CreditCard,
  IndianRupee,
  BadgeCheck,
  Clock3,
  ArrowLeft,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

import { supabase } from "../services/supabase";

import "./Payments.css";


/* =========================================================
   PAYMENTS
========================================================= */

function Payments() {
  const navigate = useNavigate();


  /* =======================================================
     STATE
  ======================================================= */

  const [payments, setPayments] = useState([]);

  const [filteredPayments, setFilteredPayments] = useState([]);

  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");

  const [paymentModeFilter, setPaymentModeFilter] =
    useState("All");

  const [dateFilter, setDateFilter] = useState("");

  const [errorMessage, setErrorMessage] =
    useState("");


  /* =======================================================
     LOAD PAYMENTS
     
     IMPORTANT:
     We intentionally DO NOT use:
     
     .select(`
       *,
       customers (...)
     `)
     
     because that requires a Supabase relationship.
     
     Instead:
     1. Load payments
     2. Collect customer IDs
     3. Load customers separately
     4. Match them in JavaScript
  ======================================================= */

  async function fetchPayments() {
    try {
      setLoading(true);

      setErrorMessage("");


      /* ---------------------------------------------------
         STEP 1 — LOAD PAYMENTS
      --------------------------------------------------- */

      const {
        data: paymentData,
        error: paymentError,
      } = await supabase
        .from("payments")
        .select("*")
        .order("payment_date", {
          ascending: false,
        });


      if (paymentError) {
        throw new Error(
          `Payments: ${paymentError.message}`
        );
      }


      const rawPayments = Array.isArray(paymentData)
        ? paymentData
        : [];


      /* ---------------------------------------------------
         STEP 2 — GET CUSTOMER IDS
      --------------------------------------------------- */

      const customerIds = [
        ...new Set(
          rawPayments
            .map(
              (payment) =>
                payment?.customer_id
            )
            .filter(
              (id) =>
                id !== null &&
                id !== undefined &&
                id !== ""
            )
            .map((id) => String(id))
        ),
      ];


      /* ---------------------------------------------------
         STEP 3 — LOAD CUSTOMERS
      --------------------------------------------------- */

      let customerData = [];


      if (customerIds.length > 0) {
        const {
          data,
          error: customerError,
        } = await supabase
          .from("customers")
          .select(
            "id, name, mobile, plot_no"
          )
          .in("id", customerIds);


        if (customerError) {
          throw new Error(
            `Customers: ${customerError.message}`
          );
        }


        customerData = Array.isArray(data)
          ? data
          : [];
      }


      /* ---------------------------------------------------
         STEP 4 — CREATE CUSTOMER MAP
      --------------------------------------------------- */

      const customerMap = new Map();


      customerData.forEach((customer) => {
        if (
          customer?.id !== null &&
          customer?.id !== undefined
        ) {
          customerMap.set(
            String(customer.id),
            customer
          );
        }
      });


      /* ---------------------------------------------------
         STEP 5 — ATTACH CUSTOMER INFORMATION
      --------------------------------------------------- */

      const mergedPayments = rawPayments.map(
        (payment) => {
          const customer =
            customerMap.get(
              String(
                payment?.customer_id ?? ""
              )
            ) || null;


          return {
            ...payment,

            customers: customer,
          };
        }
      );


      /* ---------------------------------------------------
         STEP 6 — SAVE DATA
      --------------------------------------------------- */

      setPayments(mergedPayments);

      setFilteredPayments(
        mergedPayments
      );


      console.log(
        "Payments loaded:",
        mergedPayments
      );

    } catch (error) {
      console.error(
        "Error fetching payments:",
        error
      );


      setPayments([]);

      setFilteredPayments([]);


      setErrorMessage(
        error?.message ||
          "Unable to load payments."
      );

    } finally {
      setLoading(false);
    }
  }


  /* =======================================================
     INITIAL LOAD + REALTIME
  ======================================================= */

  useEffect(() => {
    fetchPayments();


    const channel = supabase
      .channel(
        "payments-page-refresh"
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "payments",
        },
        () => {
          fetchPayments();
        }
      )
      .subscribe();


    return () => {
      supabase.removeChannel(
        channel
      );
    };
  }, []);


  /* =======================================================
     FILTER PAYMENTS
  ======================================================= */

  useEffect(() => {
    let data = [...payments];


    /* ---------------------------------------------------
       SEARCH
    --------------------------------------------------- */

    if (search.trim() !== "") {
      const value =
        search.trim().toLowerCase();


      data = data.filter(
        (payment) => {
          const customerName =
            payment.customers?.name
              ?.toLowerCase() || "";


          const customerMobile =
            String(
              payment.customers?.mobile ??
                ""
            );


          const plotNumber =
            String(
              payment.customers?.plot_no ??
                ""
            );


          const customerId =
            String(
              payment.customer_id ??
                ""
            );


          return (
            customerName.includes(
              value
            ) ||
            customerMobile.includes(
              search.trim()
            ) ||
            plotNumber.includes(
              search.trim()
            ) ||
            customerId
              .toLowerCase()
              .includes(value)
          );
        }
      );
    }


    /* ---------------------------------------------------
       PAYMENT MODE
    --------------------------------------------------- */

    if (
      paymentModeFilter !==
      "All"
    ) {
      data = data.filter(
        (payment) =>
          String(
            payment.payment_mode ||
              ""
          ).toLowerCase() ===
          paymentModeFilter.toLowerCase()
      );
    }


    /* ---------------------------------------------------
       PAYMENT DATE
    --------------------------------------------------- */

    if (dateFilter !== "") {
      data = data.filter(
        (payment) => {
          if (
            !payment.payment_date
          ) {
            return false;
          }


          const paymentDate =
            String(
              payment.payment_date
            ).slice(0, 10);


          return (
            paymentDate ===
            dateFilter
          );
        }
      );
    }


    setFilteredPayments(data);

  }, [
    payments,
    search,
    paymentModeFilter,
    dateFilter,
  ]);


  /* =======================================================
     STATISTICS
  ======================================================= */

  const stats = useMemo(() => {
    const totalPayments =
      payments.length;


    const totalCollection =
      payments.reduce(
        (total, payment) =>
          total +
          Number(
            payment.amount || 0
          ),
        0
      );


    const today =
      new Date()
        .toISOString()
        .split("T")[0];


    const todayCollection =
      payments
        .filter(
          (payment) =>
            String(
              payment.payment_date ||
                ""
            ).slice(0, 10) ===
            today
        )
        .reduce(
          (total, payment) =>
            total +
            Number(
              payment.amount || 0
            ),
          0
        );


    const cashPayments =
      payments.filter(
        (payment) =>
          String(
            payment.payment_mode ||
              ""
          ).toLowerCase() ===
          "cash"
      ).length;


    return {
      totalPayments,
      totalCollection,
      todayCollection,
      cashPayments,
    };

  }, [payments]);


  /* =======================================================
     EXPORT EXCEL
  ======================================================= */

  function exportExcel() {
    if (
      filteredPayments.length ===
      0
    ) {
      return;
    }


    const rows =
      filteredPayments.map(
        (payment) => ({
          "Customer Name":
            payment.customers?.name ||
            "Unknown Customer",

          "Plot No":
            payment.customers?.plot_no ??
            "",

          Mobile:
            payment.customers?.mobile ??
            "",

          "Customer ID":
            payment.customer_id ?? "",

          Amount:
            Number(
              payment.amount || 0
            ),

          "Payment Mode":
            payment.payment_mode ||
            "",

          "Payment Date":
            payment.payment_date ||
            "",

          Remarks:
            payment.remarks ||
            "",
        })
      );


    const worksheet =
      XLSX.utils.json_to_sheet(
        rows
      );


    const workbook =
      XLSX.utils.book_new();


    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Payments"
    );


    const excelBuffer =
      XLSX.write(workbook, {
        bookType: "xlsx",
        type: "array",
      });


    const file = new Blob(
      [excelBuffer],
      {
        type:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8",
      }
    );


    saveAs(
      file,
      `Payments_${new Date().toLocaleDateString(
        "en-IN"
      )}.xlsx`
    );
  }


  /* =======================================================
     CLEAR FILTERS
  ======================================================= */

  function clearFilters() {
    setSearch("");

    setPaymentModeFilter(
      "All"
    );

    setDateFilter("");
  }


  /* =======================================================
     FORMAT DATE
  ======================================================= */

  function formatPaymentDate(
    value
  ) {
    if (!value) {
      return "—";
    }


    const date =
      new Date(value);


    if (
      Number.isNaN(
        date.getTime()
      )
    ) {
      return String(value);
    }


    return date.toLocaleDateString(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  }


  /* =======================================================
     MAIN UI
  ======================================================= */

  return (
    <div className="payments-page payments-unique-page">

      {/* =================================================
          HERO
      ================================================= */}

      <section className="payments-hero">

        <div className="payments-hero-content">

          <div className="payments-kicker">
            R DREAM INFRA DEVELOPERS
          </div>


          <div className="payments-title-row">

            <button
              type="button"
              className="payments-back-btn"
              onClick={() =>
                navigate(-1)
              }
              title="Go back"
            >
              <ArrowLeft
                size={18}
              />
            </button>


            <div>

              <h1>
                Payments
              </h1>

              <p>
                A clear financial
                command center for
                every customer
                payment and
                collection.
              </p>

            </div>

          </div>


          <div className="payments-live-line">

            <span />

            LIVE PAYMENT DATABASE

            <b>
              {payments.length}{" "}
              transactions
            </b>

          </div>

        </div>


        {/* HERO ART */}

        <div
          className="payments-hero-art"
          aria-hidden="true"
        >

          <div className="payment-orbit orbit-one" />

          <div className="payment-orbit orbit-two" />

          <div className="payment-orbit orbit-three" />


          <div className="payment-art-card art-card-one">

            <IndianRupee
              size={23}
            />

          </div>


          <div className="payment-art-card art-card-two">

            <CreditCard
              size={20}
            />

          </div>


          <div className="payment-art-line" />

        </div>

      </section>


      {/* =================================================
          STATISTICS
      ================================================= */}

      <section className="payment-stats-section">

        <div className="payment-section-label">

          <span>
            COLLECTION OVERVIEW
          </span>

          <i />

        </div>


        <div className="payment-stat-grid">

          {/* TOTAL COLLECTION */}

          <article className="payment-stat-card green">

            <div className="payment-stat-icon">

              <IndianRupee
                size={22}
              />

            </div>


            <div className="payment-stat-content">

              <span>
                Total Collection
              </span>

              <strong>
                ₹
                {stats.totalCollection.toLocaleString(
                  "en-IN"
                )}
              </strong>

              <small>
                All payments
                received
              </small>

            </div>


            <b>
              01
            </b>

          </article>


          {/* TODAY */}

          <article className="payment-stat-card blue">

            <div className="payment-stat-icon">

              <Clock3
                size={22}
              />

            </div>


            <div className="payment-stat-content">

              <span>
                Today's Collection
              </span>

              <strong>
                ₹
                {stats.todayCollection.toLocaleString(
                  "en-IN"
                )}
              </strong>

              <small>
                Collected today
              </small>

            </div>


            <b>
              02
            </b>

          </article>


          {/* TOTAL PAYMENTS */}

          <article className="payment-stat-card purple">

            <div className="payment-stat-icon">

              <CreditCard
                size={22}
              />

            </div>


            <div className="payment-stat-content">

              <span>
                Total Payments
              </span>

              <strong>
                {stats.totalPayments}
              </strong>

              <small>
                Recorded
                transactions
              </small>

            </div>


            <b>
              03
            </b>

          </article>


          {/* CASH */}

          <article className="payment-stat-card gold">

            <div className="payment-stat-icon">

              <BadgeCheck
                size={22}
              />

            </div>


            <div className="payment-stat-content">

              <span>
                Cash Payments
              </span>

              <strong>
                {stats.cashPayments}
              </strong>

              <small>
                Cash transactions
              </small>

            </div>


            <b>
              04
            </b>

          </article>

        </div>

      </section>


      {/* =================================================
          FILTERS
      ================================================= */}

      <section className="payment-toolbar-section">

        <div className="payment-section-label">

          <span>
            TRANSACTION FILTERS
          </span>

          <i />

        </div>


        <div className="payment-toolbar">

          {/* SEARCH */}

          <label className="payment-search">

            <Search
              size={18}
            />


            <input
              type="text"
              placeholder="Search customer, plot number or mobile..."
              value={search}
              onChange={(e) =>
                setSearch(
                  e.target.value
                )
              }
            />


            {search && (
              <button
                type="button"
                onClick={() =>
                  setSearch("")
                }
                aria-label="Clear search"
              >
                ×
              </button>
            )}

          </label>


          {/* PAYMENT MODE */}

          <label className="payment-filter">

            <span>
              PAYMENT MODE
            </span>


            <select
              value={
                paymentModeFilter
              }
              onChange={(e) =>
                setPaymentModeFilter(
                  e.target.value
                )
              }
            >

              <option value="All">
                All Payment Modes
              </option>

              <option value="Cash">
                Cash
              </option>

              <option value="UPI">
                UPI
              </option>

              <option value="Bank Transfer">
                Bank Transfer
              </option>

              <option value="Cheque">
                Cheque
              </option>

            </select>

          </label>


          {/* DATE */}

          <label className="payment-filter date">

            <span>
              PAYMENT DATE
            </span>


            <input
              type="date"
              value={dateFilter}
              onChange={(e) =>
                setDateFilter(
                  e.target.value
                )
              }
            />

          </label>


          {/* EXPORT */}

          <button
            type="button"
            className="payment-export-btn"
            onClick={
              exportExcel
            }
            disabled={
              filteredPayments.length ===
              0
            }
          >

            <Download
              size={17}
            />

            Export Excel

          </button>


          {/* CLEAR */}

          <button
            type="button"
            className="payment-clear-btn"
            onClick={
              clearFilters
            }
          >
            Clear
          </button>


          {/* REFRESH */}

          <button
            type="button"
            className="payment-clear-btn"
            onClick={
              fetchPayments
            }
            title="Refresh payments"
          >

            <RefreshCw
              size={16}
            />

            Refresh

          </button>

        </div>

      </section>


      {/* =================================================
          PAYMENT RECORD PANEL
      ================================================= */}

      <section className="payment-record-panel">

        <div className="payment-record-head">

          <div>

            <div className="payment-record-kicker">
              CUSTOMER PAYMENT REGISTER
            </div>


            <h2>
              Payment Transactions
            </h2>


            <p>
              Showing{" "}
              <strong>
                {
                  filteredPayments.length
                }
              </strong>{" "}
              of{" "}
              <strong>
                {payments.length}
              </strong>{" "}
              transactions
            </p>

          </div>


          <div className="payment-live-badge">

            <span />

            DATABASE CONNECTED

          </div>

        </div>


        {/* =================================================
            ERROR
        ================================================= */}

        {errorMessage ? (

          <div className="payment-empty">

            <div className="payment-empty-icon">

              <AlertCircle
                size={30}
              />

            </div>


            <h3>
              Unable to load payments
            </h3>


            <p>
              {errorMessage}
            </p>


            <button
              type="button"
              className="payment-empty-btn"
              onClick={
                fetchPayments
              }
            >
              Try Again
            </button>

          </div>

        ) : loading ? (

          /* =================================================
             LOADING
          ================================================= */

          <div className="payment-empty">

            <div className="payment-spinner" />

            <h3>
              Loading payments
            </h3>

            <p>
              Fetching the latest
              transactions from
              Supabase.
            </p>

          </div>

        ) : filteredPayments.length ===
          0 ? (

          /* =================================================
             EMPTY
          ================================================= */

          <div className="payment-empty">

            <div className="payment-empty-icon">

              <CreditCard
                size={30}
              />

            </div>


            <h3>
              No payments found
            </h3>


            <p>
              {payments.length ===
              0
                ? "There are currently no payment records in the payments table."
                : "Try another customer, plot, payment mode or date."
              }
            </p>


            <button
              type="button"
              className="payment-empty-btn"
              onClick={
                clearFilters
              }
            >
              Clear Filters
            </button>

          </div>

        ) : (

          /* =================================================
             TABLE
          ================================================= */

          <div className="payment-table-scroll">

            <table className="payments-table">

              <thead>

                <tr>

                  <th>
                    Customer
                  </th>

                  <th>
                    Plot
                  </th>

                  <th>
                    Mobile
                  </th>

                  <th>
                    Amount
                  </th>

                  <th>
                    Payment Mode
                  </th>

                  <th>
                    Payment Date
                  </th>

                  <th>
                    Remarks
                  </th>

                  <th>
                    Action
                  </th>

                </tr>

              </thead>


              <tbody>

                {filteredPayments.map(
                  (
                    payment,
                    index
                  ) => (

                    <tr
                      key={
                        payment.id ||
                        `${payment.customer_id}-${index}`
                      }
                    >

                      {/* CUSTOMER */}

                      <td>

                        <div className="payment-customer">

                          <div
                            className={`payment-avatar avatar-${
                              (index % 6) + 1
                            }`}
                          >

                            {payment
                              .customers
                              ?.name
                              ?.charAt(
                                0
                              )
                              .toUpperCase() ||
                              "C"}

                          </div>


                          <div>

                            <strong>

                              {payment
                                .customers
                                ?.name ||
                                "Unknown Customer"}

                            </strong>


                            <small>

                              Customer ·{" "}

                              {String(
                                payment.customer_id ||
                                  ""
                              ).slice(
                                0,
                                8
                              )}

                            </small>

                          </div>

                        </div>

                      </td>


                      {/* PLOT */}

                      <td>

                        <span className="payment-plot">

                          #
                          {payment
                            .customers
                            ?.plot_no ??
                            "—"}

                        </span>

                      </td>


                      {/* MOBILE */}

                      <td>

                        <span className="payment-mobile">

                          {payment
                            .customers
                            ?.mobile ||
                            "—"}

                        </span>

                      </td>


                      {/* AMOUNT */}

                      <td>

                        <span className="payment-amount">

                          ₹
                          {Number(
                            payment.amount ||
                              0
                          ).toLocaleString(
                            "en-IN"
                          )}

                        </span>

                      </td>


                      {/* MODE */}

                      <td>

                        <span className="payment-mode-badge">

                          <CreditCard
                            size={14}
                          />

                          {payment
                            .payment_mode ||
                            "—"}

                        </span>

                      </td>


                      {/* DATE */}

                      <td>

                        <span className="payment-date">

                          {formatPaymentDate(
                            payment.payment_date
                          )}

                        </span>

                      </td>


                      {/* REMARKS */}

                      <td>

                        <span className="payment-remarks">

                          {payment
                            .remarks ||
                            "No remarks"}

                        </span>

                      </td>


                      {/* ACTION */}

                      <td>

                        {payment.customer_id ? (

                          <button
                            type="button"
                            className="payment-view-btn"
                            onClick={() =>
                              navigate(
                                `/customer/${payment.customer_id}`
                              )
                            }
                          >

                            <Eye
                              size={16}
                            />

                            View

                          </button>

                        ) : (

                          <span
                            style={{
                              color:
                                "#7188a3",
                              fontSize:
                                "12px",
                            }}
                          >
                            No Customer
                          </span>

                        )}

                      </td>

                    </tr>

                  )
                )}

              </tbody>

            </table>

          </div>

        )}

      </section>

    </div>
  );
}


export default Payments;