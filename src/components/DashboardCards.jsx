import { Link } from "react-router-dom";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Map as MapIcon,
  CheckCircle2,
  Bookmark,
  Home,
  IndianRupee,
  Wallet,
  CreditCard,
  Users,
  TrendingUp,
  RefreshCw,
  AlertCircle,
  ChevronDown,
} from "lucide-react";

import { supabase } from "../services/supabase";

import "./DashboardCards.css";

/* ==========================================================
   CONSTANTS
========================================================== */

const SELECTED_VENTURE_STORAGE_KEY =
  "r-dream-selected-venture-id";

/* ==========================================================
   HELPERS
========================================================== */

/*
 * IMPORTANT:
 * Payment completion does NOT mean:
 *
 * Paid in full = Sold
 * Paid in full = Registration Completed
 *
 * These are separate business states.
 *
 * This helper only calculates:
 * - amount_paid
 * - balance
 *
 * Existing status and registration_status are preserved.
 */
function getCanonicalCustomerFinancials(
  customer,
  totalPaidOverride
) {
  const total = Number(
    customer?.total_amount || 0
  );

  const paid = Number(
    totalPaidOverride ??
      customer?.amount_paid ??
      0
  );

  const balance = Math.max(
    total - paid,
    0
  );

  return {
    ...customer,

    amount_paid: paid,

    balance,

    status:
      customer?.status ||
      "Booked",

    registration_status:
      customer?.registration_status ||
      "Pending",
  };
}

/*
 * Build total payments per customer.
 *
 * Customer IDs are converted to strings so that:
 *
 * 123
 * "123"
 *
 * are treated as the same customer.
 */
function buildPaidMap(payments) {
  const paidByCustomer = new Map();

  (payments || []).forEach(
    (payment) => {
      const customerId =
        payment?.customer_id;

      if (customerId == null) {
        return;
      }

      const key = String(
        customerId
      );

      const previous =
        paidByCustomer.get(key) || 0;

      paidByCustomer.set(
        key,
        previous +
          Number(
            payment?.amount || 0
          )
      );
    }
  );

  return paidByCustomer;
}

/*
 * Normalize plot status.
 */
function normalizePlotStatus(status) {
  const value = String(
    status || ""
  )
    .trim()
    .toLowerCase();

  if (
    value === "sold" ||
    value === "sale completed"
  ) {
    return "sold";
  }

  if (
    value === "booked" ||
    value === "reserved"
  ) {
    return "booked";
  }

  if (
    value === "available" ||
    value === "vacant" ||
    value === ""
  ) {
    return "available";
  }

  return value;
}

/* ==========================================================
   MAIN COMPONENT
========================================================== */

function DashboardCards({ renderOverview, renderHeader } = {}) {
  /* ========================================================
     DASHBOARD STATS
  ======================================================== */

  const [scope, setScope] = useState({customerIds: [], paymentCustomerIds: []});
  const [stats, setStats] =
    useState({
      totalPlots: 0,
      available: 0,
      booked: 0,
      sold: 0,

      totalCustomers: 0,

      revenue: 0,
      collected: 0,
      pending: 0,
    });

  /* ========================================================
     UI STATE
  ======================================================== */

  const [loading, setLoading] =
    useState(true);

  const [errorMessage, setErrorMessage] =
    useState("");

  const [lastUpdated, setLastUpdated] =
    useState(null);

  const [retrying, setRetrying] =
    useState(false);

  /* ========================================================
     VENTURES
  ======================================================== */

  const [ventures, setVentures] =
    useState([]);

  const [
    venturesLoading,
    setVenturesLoading,
  ] = useState(true);

  /*
   * Keep selected venture in localStorage.
   *
   * This means:
   *
   * Dashboard
   *   ↓
   * Customers
   *   ↓
   * Dashboard
   *
   * will continue using the same venture.
   */
  const [
    selectedVentureId,
    setSelectedVentureId,
  ] = useState(() => {
    try {
      return (
        localStorage.getItem(
          SELECTED_VENTURE_STORAGE_KEY
        ) || "all"
      );
    } catch (error) {
      console.warn(
        "Unable to read selected venture:",
        error
      );

      return "all";
    }
  });

  /* ========================================================
     FETCH DASHBOARD DATA
  ======================================================== */

  const fetchDashboardStats =
    useCallback(
      async ({
        isInitialLoad = false,
        ventureId = "all",
      } = {}) => {
        try {
          if (isInitialLoad) {
            setLoading(true);
          } else {
            setRetrying(true);
          }

          setErrorMessage("");

          /* ==================================================
             1. LOAD PLOTS
          ================================================== */

          let plotQuery = supabase
            .from("plots")
            .select(
              "plot_no, customer_id, status, venture_id"
            );

          if (
            ventureId &&
            ventureId !== "all"
          ) {
            plotQuery =
              plotQuery.eq(
                "venture_id",
                ventureId
              );
          }

          const {
            data: plotDataRaw,
            error: plotError,
          } = await plotQuery;

          if (plotError) {
            console.error(
              "Dashboard plots error:",
              plotError
            );

            throw new Error(
              `Plots: ${plotError.message}`
            );
          }

          const plotData =
            Array.isArray(
              plotDataRaw
            )
              ? plotDataRaw
              : [];

          /* ==================================================
             2. GET CUSTOMER IDs LINKED TO PLOTS
          ================================================== */

          const linkedCustomerIds = [
            ...new Set(
              plotData
                .map(
                  (plot) =>
                    plot?.customer_id
                )
                .filter(
                  (id) => id != null
                )
                .map((id) =>
                  String(id)
                )
            ),
          ];

          /* ==================================================
             3. LOAD CUSTOMERS
          ================================================== */

          let customerData = [];

          if (
            ventureId &&
            ventureId !== "all"
          ) {
            /*
             * For a selected venture we load:
             *
             * A. Customers belonging to the venture
             *
             * AND
             *
             * B. Customers directly linked to the
             *    venture's plots
             *
             * This protects older records where
             * customers.venture_id may be missing/wrong.
             */

            const [
              ventureCustomerResult,
              linkedCustomerResult,
            ] = await Promise.all([
              supabase
                .from("customers")
                .select(
                  "id, total_amount, amount_paid, balance, status, registration_status, venture_id"
                )
                .eq(
                  "venture_id",
                  ventureId
                ),

              linkedCustomerIds.length >
              0
                ? supabase
                    .from(
                      "customers"
                    )
                    .select(
                      "id, total_amount, amount_paid, balance, status, registration_status, venture_id"
                    )
                    .in(
                      "id",
                      linkedCustomerIds
                    )
                : Promise.resolve({
                    data: [],
                    error: null,
                  }),
            ]);

            if (
              ventureCustomerResult.error
            ) {
              console.error(
                "Dashboard venture customers error:",
                ventureCustomerResult.error
              );

              throw new Error(
                `Customers: ${ventureCustomerResult.error.message}`
              );
            }

            if (
              linkedCustomerResult.error
            ) {
              console.error(
                "Dashboard linked customers error:",
                linkedCustomerResult.error
              );

              throw new Error(
                `Linked Customers: ${linkedCustomerResult.error.message}`
              );
            }

            /*
             * Merge and remove duplicate customers.
             */
            const customerMap =
              new Map();

            (
              ventureCustomerResult.data ||
              []
            ).forEach(
              (customer) => {
                customerMap.set(
                  String(
                    customer.id
                  ),
                  customer
                );
              }
            );

            (
              linkedCustomerResult.data ||
              []
            ).forEach(
              (customer) => {
                customerMap.set(
                  String(
                    customer.id
                  ),
                  customer
                );
              }
            );

            customerData = [
              ...customerMap.values(),
            ];
          } else {
            /*
             * All Ventures
             */
            const {
              data,
              error,
            } = await supabase
              .from("customers")
              .select(
                "id, total_amount, amount_paid, balance, status, registration_status, venture_id"
              );

            if (error) {
              console.error(
                "Dashboard customers error:",
                error
              );

              throw new Error(
                `Customers: ${error.message}`
              );
            }

            customerData =
              data || [];
          }

          /* ==================================================
             4. LOAD PAYMENTS
          ================================================== */

          let paymentData = [];

          if (
            linkedCustomerIds.length >
              0 &&
            ventureId !== "all"
          ) {
            /*
             * Selected venture:
             * payments are connected through customer_id.
             *
             * We intentionally do not depend on
             * payments.venture_id because older payment
             * records may not have it.
             */

            const {
              data,
              error,
            } = await supabase
              .from("payments")
              .select(
                "customer_id, amount, venture_id"
              )
              .in(
                "customer_id",
                linkedCustomerIds
              );

            if (error) {
              console.error(
                "Dashboard payments error:",
                error
              );

              throw new Error(
                `Payments: ${error.message}`
              );
            }

            paymentData =
              data || [];
          } else if (
            ventureId !== "all"
          ) {
            /*
             * Selected venture but no plot has
             * a customer_id yet.
             *
             * Use customers belonging to the venture.
             */
            const customerIds =
              customerData
                .map(
                  (customer) =>
                    customer?.id
                )
                .filter(
                  (id) => id != null
                )
                .map((id) =>
                  String(id)
                );

            if (
              customerIds.length >
              0
            ) {
              const {
                data,
                error,
              } = await supabase
                .from("payments")
                .select(
                  "customer_id, amount, venture_id"
                )
                .in(
                  "customer_id",
                  customerIds
                );

              if (error) {
                console.error(
                  "Dashboard payments error:",
                  error
                );

                throw new Error(
                  `Payments: ${error.message}`
                );
              }

              paymentData =
                data || [];
            }
          } else {
            /*
             * All Ventures
             */
            const {
              data,
              error,
            } = await supabase
              .from("payments")
              .select(
                "customer_id, amount, venture_id"
              );

            if (error) {
              console.error(
                "Dashboard payments error:",
                error
              );

              throw new Error(
                `Payments: ${error.message}`
              );
            }

            paymentData =
              data || [];
          }

          /* ==================================================
             5. CALCULATE REAL PAYMENT TOTALS
          ================================================== */

          const paidByCustomer =
            buildPaidMap(
              paymentData
            );

          /* ==================================================
             6. NORMALIZE CUSTOMERS
          ================================================== */

          const customers =
            customerData.map(
              (customer) => {
                const paid =
                  paidByCustomer.get(
                    String(
                      customer.id
                    )
                  );

                return getCanonicalCustomerFinancials(
                  customer,
                  paid
                );
              }
            );

          /* ==================================================
             7. PLOT STATUS
          ==================================================

             IMPORTANT:

             Plot status is NOT calculated from payment.

             A customer paying 100% does NOT automatically
             turn the plot into Sold.

             We use the actual plots.status value first.

             If an old plot has no status, only then do we
             use the linked customer's explicit status.
          ================================================== */

          const customerStatusMap =
            new Map(
              customers.map(
                (customer) => [
                  String(
                    customer.id
                  ),
                  customer.status,
                ]
              )
            );

          let available = 0;
          let booked = 0;
          let sold = 0;

          plotData.forEach(
            (plot) => {
              let status =
                plot?.status;

              /*
               * Only use customer.status as a fallback
               * when plot.status is actually missing.
               */
              if (
                status == null ||
                String(
                  status
                ).trim() === ""
              ) {
                const customerStatus =
                  plot?.customer_id ==
                  null
                    ? null
                    : customerStatusMap.get(
                        String(
                          plot.customer_id
                        )
                      );

                status =
                  customerStatus ||
                  "Available";
              }

              const normalizedStatus =
                normalizePlotStatus(
                  status
                );

              if (
                normalizedStatus ===
                "sold"
              ) {
                sold += 1;
              } else if (
                normalizedStatus ===
                "booked"
              ) {
                booked += 1;
              } else {
                available += 1;
              }
            }
          );

          /* ==================================================
             8. FINANCIAL TOTALS
          ================================================== */

          /*
           * Revenue = total value of customer bookings.
           */
          const revenue =
            customers.reduce(
              (
                sum,
                customer
              ) =>
                sum +
                Number(
                  customer?.total_amount ||
                    0
                ),
              0
            );

          /*
           * Collected = actual payments table total.
           *
           * Because amount_paid was calculated from
           * payments above, this does not depend on a
           * stale customers.amount_paid value.
           */
          const collected =
            customers.reduce(
              (
                sum,
                customer
              ) =>
                sum +
                Number(
                  customer?.amount_paid ||
                    0
                ),
              0
            );

          /*
           * Pending = Revenue - Collected.
           */
          const pending =
            Math.max(
              revenue -
                collected,
              0
            );

          /* ==================================================
             9. SAVE DASHBOARD STATS
          ================================================== */

          setScope({customerIds: customers.map(c => c.id), paymentCustomerIds: linkedCustomerIds.length ? linkedCustomerIds : customerData.map(c => c.id)});
          setStats({
            totalPlots:
              plotData.length,

            available,

            booked,

            sold,

            totalCustomers:
              customers.length,

            revenue,

            collected,

            pending,
          });

          setLastUpdated(
            new Date()
          );

          setErrorMessage("");

          console.log(
            "Dashboard loaded:",
            {
              ventureId,

              plots:
                plotData.length,

              customers:
                customers.length,

              payments:
                paymentData.length,

              available,

              booked,

              sold,

              revenue,

              collected,

              pending,
            }
          );
        } catch (error) {
          console.error(
            "Dashboard Error:",
            error
          );

          /*
           * Keep previous values visible if
           * a refresh fails.
           */
          setErrorMessage(
            error?.message ||
              "Unable to load dashboard data."
          );
        } finally {
          setLoading(false);
          setRetrying(false);
        }
      },
      []
    );

  /* ========================================================
     LOAD VENTURES
  ======================================================== */

  useEffect(() => {
    let mounted = true;

    const loadVentures =
      async () => {
        setVenturesLoading(
          true
        );

        const {
          data,
          error,
        } = await supabase
          .from("ventures")
          .select("*")
          .order("id", {
            ascending: true,
          });

        if (!mounted) {
          return;
        }

        if (error) {
          console.error(
            "Ventures load error:",
            error
          );

          setVentures([]);

          setErrorMessage(
            `Ventures: ${error.message}`
          );
        } else {
          const list =
            data || [];

          setVentures(list);

          /*
           * Check whether the stored venture still exists.
           *
           * If it does not exist, safely fall back to All Ventures.
           */
          if (
            selectedVentureId !==
              "all" &&
            !list.some(
              (venture) =>
                String(
                  venture.id
                ) ===
                String(
                  selectedVentureId
                )
            )
          ) {
            setSelectedVentureId(
              "all"
            );

            try {
              localStorage.setItem(
                SELECTED_VENTURE_STORAGE_KEY,
                "all"
              );
            } catch {
              // Ignore localStorage errors.
            }
          }
        }

        setVenturesLoading(
          false
        );
      };

    loadVentures();

    return () => {
      mounted = false;
    };
  }, [selectedVentureId]);

  /* ========================================================
     INITIAL LOAD + REALTIME
  ======================================================== */

  useEffect(() => {
    let mounted = true;

    fetchDashboardStats({
      isInitialLoad: true,
      ventureId:
        selectedVentureId,
    });

    const channel =
      supabase
        .channel(
          `dashboard-cards-live-${selectedVentureId}`
        )

        /* PAYMENT CHANGES */
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "payments",
          },
          () => {
            if (mounted) {
              fetchDashboardStats({
                ventureId:
                  selectedVentureId,
              });
            }
          }
        )

        /* CUSTOMER CHANGES */
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "customers",
          },
          () => {
            if (mounted) {
              fetchDashboardStats({
                ventureId:
                  selectedVentureId,
              });
            }
          }
        )

        /* PLOT CHANGES */
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "plots",
          },
          () => {
            if (mounted) {
              fetchDashboardStats({
                ventureId:
                  selectedVentureId,
              });
            }
          }
        )

        .subscribe(
          (status) => {
            if (
              status ===
              "CHANNEL_ERROR"
            ) {
              console.warn(
                "Dashboard realtime connection failed. Manual refresh remains available."
              );
            }
          }
        );

    return () => {
      mounted = false;

      supabase.removeChannel(
        channel
      );
    };
  }, [
    fetchDashboardStats,
    selectedVentureId,
  ]);

  /* ========================================================
     CARD DATA
  ======================================================== */

  const cards = useMemo(
    () => [
      {
        title:
          "Total Revenue",

        value: `₹${stats.revenue.toLocaleString(
          "en-IN"
        )}`,

        subtitle:
          "Overall Sales Value",

        icon: (
          <IndianRupee
            size={28}
          />
        ),

        color: "purple",

        badge:
          "+ Revenue",
      },

      {
        title:
          "Amount Collected",

        value: `₹${stats.collected.toLocaleString(
          "en-IN"
        )}`,

        subtitle:
          "Payments Received",

        icon: (
          <Wallet
            size={28}
          />
        ),

        color: "blue",

        badge:
          "+ Collected",
      },

      {
        title:
          "Pending Amount",

        value: `₹${stats.pending.toLocaleString(
          "en-IN"
        )}`,

        subtitle:
          "Outstanding Balance",

        icon: (
          <CreditCard
            size={28}
          />
        ),

        color: "orange",

        badge:
          "Pending",
      },

      {
        title:
          "Customers",

        value:
          stats.totalCustomers,

        subtitle:
          "Total Customers",

        icon: (
          <Users
            size={28}
          />
        ),

        color: "green",

        badge: `${stats.totalCustomers} Total`,
      },

      {
        title:
          "Total Plots",

        value:
          stats.totalPlots,

        subtitle:
          "Plots in Venture",

        icon: (
          <MapIcon
            size={28}
          />
        ),

        color: "indigo",

        badge:
          "Inventory",
      },

      {
        title:
          "Available",

        value:
          stats.available,

        subtitle:
          "Ready for Booking",

        icon: (
          <CheckCircle2
            size={28}
          />
        ),

        color:
          "emerald",

        badge:
          "Available",
      },

      {
        title:
          "Booked",

        value:
          stats.booked,

        subtitle:
          "Reserved Plots",

        icon: (
          <Bookmark
            size={28}
          />
        ),

        color:
          "yellow",

        badge:
          "Reserved",
      },

      {
        title:
          "Sold",

        value:
          stats.sold,

        subtitle:
          "Plots Marked Sold",

        icon: (
          <Home
            size={28}
          />
        ),

        color: "red",

        badge:
          "Sold",
      },
    ],
    [stats]
  );

  /* ========================================================
     LOADING
  ======================================================== */

  if (loading) {
    return (
      <> {renderHeader?.()} <div className="dashboard-cards">
        {Array.from({
          length: 8,
        }).map(
          (_, index) => (
            <div
              key={index}
              className="luxury-card loading-card"
            >
              <div className="loading-shimmer" />
            </div>
          )
        )}
      </div></>
    );
  }

  /* ========================================================
     VENTURE LABEL
  ======================================================== */

  const getVentureLabel =
    (venture) => {
      if (!venture) {
        return "Unknown Venture";
      }

      const village =
        String(
          venture?.village ||
            ""
        ).trim();

      const phase =
        String(
          venture?.phase_name ||
            venture?.phase ||
            ""
        ).trim();

      if (
        village &&
        phase
      ) {
        return `${village} — ${phase}`;
      }

      if (village) {
        return village;
      }

      if (phase) {
        return phase;
      }

      return `Venture ${venture.id}`;
    };

  /* ========================================================
     RETURN
  ======================================================== */

  return (
    <>
      {renderHeader?.()}
      {/* ====================================================
          VENTURE SELECTOR
      ==================================================== */}

      <div className="dashboard-venture-selector">
        <div className="dashboard-venture-selector-label">
          <span>
            VENTURE
          </span>

          <strong>
            {selectedVentureId ===
            "all"
              ? "All Ventures"
              : getVentureLabel(
                  ventures.find(
                    (
                      venture
                    ) =>
                      String(
                        venture.id
                      ) ===
                      String(
                        selectedVentureId
                      )
                  )
                )}
          </strong>
        </div>

        <div className="dashboard-venture-select-wrap">
          <select
            className="dashboard-venture-select"
            value={
              selectedVentureId
            }
            onChange={(
              event
            ) => {
              const ventureId =
                event.target
                  .value;

              setSelectedVentureId(
                ventureId
              );

              try {
                localStorage.setItem(
                  SELECTED_VENTURE_STORAGE_KEY,
                  ventureId
                );
              } catch (
                error
              ) {
                console.warn(
                  "Unable to save selected venture:",
                  error
                );
              }
            }}
            disabled={
              venturesLoading
            }
          >
            <option value="all">
              All Ventures
            </option>

            {ventures.map(
              (
                venture
              ) => (
                <option
                  key={
                    venture.id
                  }
                  value={
                    venture.id
                  }
                >
                  {getVentureLabel(
                    venture
                  )}
                </option>
              )
            )}
          </select>

          <ChevronDown
            size={16}
            className="dashboard-venture-select-icon"
          />
        </div>
      </div>

      {/* ====================================================
          DASHBOARD CARDS
      ==================================================== */}

      <div className="dashboard-cards">

        {/* ==================================================
            ERROR
        ================================================== */}

        {errorMessage && (
          <div className="dashboard-cards-alert">

            <div className="dashboard-cards-alert-icon">
              <AlertCircle
                size={19}
              />
            </div>

            <div className="dashboard-cards-alert-content">

              <strong>
                Dashboard refresh failed
              </strong>

              <span>
                {errorMessage}
              </span>

            </div>

            <button
              type="button"
              className="dashboard-cards-retry"
              onClick={() =>
                fetchDashboardStats({
                  ventureId:
                    selectedVentureId,
                })
              }
              disabled={
                retrying
              }
            >
              <RefreshCw
                size={15}
                className={
                  retrying
                    ? "dashboard-retry-spin"
                    : ""
                }
              />

              {retrying
                ? "Retrying..."
                : "Retry"}
            </button>

          </div>
        )}

        {/* ==================================================
            CARDS
        ================================================== */}

        {cards.map(
          (
            card,
            index
          ) => (
            <Link
              to={["/payments","/payments","/payments","/customers","/plots","/plots","/bookings","/plots"][index]}
              key={index}
              className={`luxury-card ${card.color}`}
            >

              <div className="card-top">

                <div className="icon-box">
                  {card.icon}
                </div>

                <div className="card-badge">

                  <TrendingUp
                    size={14}
                  />

                  <span>
                    {card.badge}
                  </span>

                </div>

              </div>

              <div className="card-content">

                <h4>
                  {card.title}
                </h4>

                <h2>
                  {card.value}
                </h2>

                <p>
                  {card.subtitle}
                </p>

              </div>

              <div className="card-glow" />

            </Link>
          )
        )}

        {/* ==================================================
            LAST UPDATED
        ================================================== */}

        {lastUpdated && (
          <div className="dashboard-cards-status">

            <span>
              Data updated{" "}
              {lastUpdated.toLocaleTimeString(
                "en-IN",
                {
                  hour:
                    "2-digit",
                  minute:
                    "2-digit",
                  second:
                    "2-digit",
                }
              )}
            </span>

            {retrying && (
              <span className="dashboard-refreshing">

                <RefreshCw
                  size={12}
                  className="dashboard-retry-spin"
                />

                Refreshing...

              </span>
            )}

          </div>
        )}

      </div>
    {renderOverview?.({ stats, selectedVentureId, errorMessage, lastUpdated, ...scope, ventureLabel: selectedVentureId === "all" ? "All ventures" : getVentureLabel(ventures.find(v => String(v.id) === String(selectedVentureId))) })}
    </>
  );
}

export default DashboardCards;