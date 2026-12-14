import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  CheckCircle2,
  Clock3,
  Download,
  RefreshCw,
  Search,
  Phone,
  MapPin,
  User,
  FileCheck2,
  AlertCircle,
  Pencil,
  X,
} from "lucide-react";

import * as XLSX from "xlsx";
import Swal from "sweetalert2";
import { createPortal } from "react-dom";
import { useActionPopup } from "../context/ActionPopupContext";

import Topbar from "../components/Topbar";
import Sidebar from "../components/Sidebar";
import { supabase } from "../services/supabase";

import "./RegistrationCompleted.css";

/* =========================================================
   HELPERS
   ========================================================= */

const normalize = (value) =>
  value === null || value === undefined
    ? ""
    : String(value)
        .trim()
        .toLowerCase()
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ");

const money = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN")}`;

const dateFormat = (value) => {
  if (!value) return "-";

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) {
    return String(value);
  }

  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getName = (row) =>
  row?.name ||
  row?.customer_name ||
  row?.full_name ||
  "-";

const getMobile = (row) =>
  row?.mobile ||
  row?.phone ||
  row?.mobile_number ||
  "-";

const getPlotNo = (row) =>
  row?.plot_no ||
  row?.plot_number ||
  row?.plot ||
  "-";

const getPlotSize = (row) =>
  row?.plot_size ||
  row?.size ||
  "-";

const getFacing = (row) =>
  row?.facing || "-";

const getRoad = (row) =>
  row?.road_width ||
  row?.road ||
  row?.roadwidth ||
  "-";

const getTotalAmount = (row) =>
  Number(
    row?.total_amount ??
      row?.total_price ??
      row?.amount ??
      0
  );

const getAmountPaid = (row) =>
  Number(
    row?.amount_paid ??
      row?.paid_amount ??
      row?.paid ??
      0
  );

const getBalance = (row) => {
  if (
    row?.balance !== null &&
    row?.balance !== undefined &&
    row?.balance !== ""
  ) {
    return Math.max(
      Number(row.balance || 0),
      0
    );
  }

  return Math.max(
    getTotalAmount(row) -
      getAmountPaid(row),
    0
  );
};

const getVentureName = (venture) =>
  venture?.venture_name ||
  venture?.project_name ||
  venture?.venture ||
  venture?.project ||
  venture?.title ||
  "Unknown Venture";

const getVentureVillage = (venture) =>
  venture?.village ||
  venture?.location ||
  "-";

const getVenturePhase = (venture) =>
  venture?.phase_name ||
  venture?.phase ||
  "-";

/* =========================================================
   REGISTRATION LOGIC

   IMPORTANT:

   Payment completion DOES NOT mean registration completion.

   Registration is completed ONLY when:
   - customers.registration_status is explicitly completed,
   - or an explicit registration flag is true,
   - or the linked plot has an explicit registration status/flag.
   ========================================================= */

const explicitCompletedRegistration = (
  customer
) => {
  const registration = normalize(
    customer?.registration_status
  );

  return [
    "completed",
    "complete",
    "registered",
    "registration completed",
    "registration complete",
    "registration done",
    "registered successfully",
    "done",
    "yes",
    "true",
  ].includes(registration);
};

const isRegistrationCompleted = (
  customer,
  linkedPlot
) => {
  if (!customer) {
    return false;
  }

  /* Customer registration_status */

  if (
    explicitCompletedRegistration(
      customer
    )
  ) {
    return true;
  }

  // An explicit customer status takes precedence over legacy plot flags.
  if (["pending", "not registered", "notregistered", "registration pending"].includes(normalize(customer.registration_status))) return false;

  /* Linked plot registration_status */

  const plotRegistration = normalize(
    linkedPlot?.registration_status
  );

  if (
    [
      "completed",
      "complete",
      "registered",
      "registration completed",
      "registration complete",
      "registration done",
      "registered successfully",
      "done",
      "yes",
      "true",
    ].includes(plotRegistration)
  ) {
    return true;
  }

  /* Explicit boolean registration fields */

  if (
    customer?.registration_completed ===
      true ||
    customer?.is_registered === true ||
    linkedPlot?.registration_completed ===
      true ||
    linkedPlot?.is_registered === true
  ) {
    return true;
  }

  return false;
};

/*
  Customer belongs to pending registration when:

  - registration is NOT completed
  - and booking/registration indicates the customer
    has a booking.
*/

const isBookedNotRegistered = (
  customer,
  linkedPlot
) => {
  if (!customer) {
    return false;
  }

  if (
    isRegistrationCompleted(
      customer,
      linkedPlot
    )
  ) {
    return false;
  }

  const status = normalize(
    customer?.status
  );

  const registration = normalize(
    customer?.registration_status
  );

  if (
    [
      "cancelled",
      "canceled",
      "cancel",
    ].includes(status)
  ) {
    return false;
  }

  return (
    [
      "booked",
      "booking",
      "reserved",
      "reserve",
      "pending",
      "sold",
    ].includes(status) ||
    [
      "",
      "pending",
      "not registered",
      "notregistered",
      "registration pending",
      "awaiting registration",
    ].includes(registration)
  );
};

/* =========================================================
   SORTING
   ========================================================= */

const plotSortValue = (value) => {
  const match = String(
    value ?? ""
  ).match(/\d+/);

  return match
    ? Number(match[0])
    : Number.MAX_SAFE_INTEGER;
};

const sortCustomers = (rows) =>
  [...rows].sort((a, b) => {
    const plotCompare =
      plotSortValue(
        a?.plot_no
      ) -
      plotSortValue(
        b?.plot_no
      );

    if (plotCompare !== 0) {
      return plotCompare;
    }

    return getName(a).localeCompare(
      getName(b),
      undefined,
      {
        numeric: true,
        sensitivity: "base",
      }
    );
  });

/* =========================================================
   EXCEL
   ========================================================= */

const EXCEL_COLUMNS = [
  "S.No",
  "Customer Name",
  "Mobile",
  "Plot No",
  "Plot Size",
  "Facing",
  "Road Width",
  "Status",
  "Registration Status",
  "Total Amount",
  "Amount Paid",
  "Balance",
  "Booking Date",
  "Venture",
  "Village",
  "Phase",
];

const makeExcelRows = (
  rows,
  venture
) =>
  sortCustomers(rows).map(
    (customer, index) => ({
      "S.No": index + 1,

      "Customer Name":
        getName(customer),

      Mobile:
        getMobile(customer),

      "Plot No":
        getPlotNo(customer),

      "Plot Size":
        getPlotSize(customer),

      Facing:
        getFacing(customer),

      "Road Width":
        getRoad(customer),

      Status:
        customer?.status ||
        "-",

      "Registration Status":
        customer?.registration_status ||
        "-",

      "Total Amount":
        getTotalAmount(customer),

      "Amount Paid":
        getAmountPaid(customer),

      Balance:
        getBalance(customer),

      "Booking Date":
        customer?.booking_date ||
        "",

      Venture:
        getVentureName(venture),

      Village:
        getVentureVillage(venture),

      Phase:
        getVenturePhase(venture),
    })
  );

const styleExcelSheet = (
  sheet
) => {
  sheet["!cols"] = [
    { wch: 7 },
    { wch: 28 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 15 },
    { wch: 14 },
    { wch: 24 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 28 },
    { wch: 20 },
    { wch: 16 },
  ];

  sheet["!freeze"] = {
    xSplit: 0,
    ySplit: 1,
  };

  if (sheet["!ref"]) {
    sheet["!autofilter"] = {
      ref: sheet["!ref"],
    };
  }
};

/* =========================================================
   COMPONENT
   ========================================================= */

export default function RegistrationCompleted() {
  const showPopup = useActionPopup();
  const [registrationDialog, setRegistrationDialog] = useState(null);
  const [nextStatus, setNextStatus] = useState("Completed");
  const [dialogError, setDialogError] = useState("");
  const [tab, setTab] = useState("pending");
  const [page, setPage] = useState(1);
  const [sidebarOpen, setSidebarOpen] =
    useState(false);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  const [customers, setCustomers] =
    useState([]);

  const [ventures, setVentures] =
    useState([]);

  const [plots, setPlots] =
    useState([]);

  const [
    selectedVentureId,
    setSelectedVentureId,
  ] = useState("");

  const [search, setSearch] =
    useState("");

  const [
    updatingRegistrationId,
    setUpdatingRegistrationId,
  ] = useState(null);

  /* =======================================================
     GET STORED VENTURE
     ======================================================= */

  const getStoredVentureId =
    useCallback(() => {
      const keys = [
        "r-dream-selected-venture-id",
        "selectedVentureId",
        "selected_venture_id",
        "ventureId",
        "currentVentureId",
      ];

      for (const key of keys) {
        const value =
          localStorage.getItem(key);

        if (!value) {
          continue;
        }

        try {
          const parsed =
            JSON.parse(value);

          if (
            parsed &&
            typeof parsed ===
              "object"
          ) {
            const id =
              parsed.id ||
              parsed.venture_id ||
              parsed.value;

            if (id) {
              return String(id);
            }
          }
        } catch {
          return String(value);
        }
      }

      return "";
    }, []);

  /* =======================================================
     LOAD VENTURES
     ======================================================= */

  const fetchVentures =
    useCallback(async () => {
      const {
        data,
        error: ventureError,
      } = await supabase
        .from("ventures")
        .select(
          "id, venture_name, village, phase_name, total_plots"
        )
        .order("village", {
          ascending: true,
        })
        .order("phase_name", {
          ascending: true,
        });

      if (ventureError) {
        throw ventureError;
      }

      const list =
        Array.isArray(data)
          ? data
          : [];

      setVentures(list);

      const storedId =
        getStoredVentureId();

      if (
        storedId &&
        list.some(
          (v) =>
            String(v.id) ===
            String(storedId)
        )
      ) {
        setSelectedVentureId(
          String(storedId)
        );

        return;
      }

      if (list.length > 0) {
        const firstId =
          String(list[0].id);

        setSelectedVentureId(
          firstId
        );

        localStorage.setItem(
          "selectedVentureId",
          firstId
        );

        localStorage.setItem(
          "selected_venture_id",
          firstId
        );

        localStorage.setItem(
          "ventureId",
          firstId
        );
      }
    }, [getStoredVentureId]);

  /* =======================================================
     LOAD CUSTOMERS + PLOTS + PAYMENTS
     ======================================================= */

  const fetchCustomers =
    useCallback(
      async (ventureId) => {
        if (!ventureId) {
          setCustomers([]);
          setPlots([]);

          return;
        }

        /* -----------------------------------------------
           LOAD PLOTS
           ----------------------------------------------- */

        const {
          data: rawPlots,
          error: plotError,
        } = await supabase
          .from("plots")
          .select("*")
          .eq(
            "venture_id",
            ventureId
          );

        if (plotError) {
          throw plotError;
        }

        const venturePlots =
          Array.isArray(rawPlots)
            ? rawPlots
            : [];

        /* -----------------------------------------------
           CUSTOMER IDS FROM PLOTS
           ----------------------------------------------- */

        const plotCustomerIds = [
          ...new Set(
            venturePlots
              .map(
                (plot) =>
                  plot?.customer_id
              )
              .filter(
                (id) =>
                  id !== null &&
                  id !== undefined &&
                  id !== ""
              )
              .map((id) =>
                String(id)
              )
          ),
        ];

        /* -----------------------------------------------
           LOAD CUSTOMERS BY VENTURE
           ----------------------------------------------- */

        const {
          data: ventureCustomers,
          error:
            ventureCustomerError,
        } = await supabase
          .from("customers")
          .select("*")
          .eq(
            "venture_id",
            ventureId
          )
          .order("id", {
            ascending: true,
          });

        if (ventureCustomerError) {
          throw ventureCustomerError;
        }

        /* -----------------------------------------------
           LOAD CUSTOMERS LINKED TO PLOTS
           ----------------------------------------------- */

        let linkedCustomers = [];

        if (
          plotCustomerIds.length > 0
        ) {
          const {
            data,
            error,
          } = await supabase
            .from("customers")
            .select("*")
            .in(
              "id",
              plotCustomerIds
            );

          if (error) {
            throw error;
          }

          linkedCustomers =
            Array.isArray(data)
              ? data
              : [];
        }

        /* -----------------------------------------------
           MERGE CUSTOMERS
           ----------------------------------------------- */

        const customerMap =
          new Map();

        [
          ...(Array.isArray(
            ventureCustomers
          )
            ? ventureCustomers
            : []),
          ...linkedCustomers,
        ].forEach(
          (customer) => {
            if (
              customer?.id !==
                null &&
              customer?.id !==
                undefined
            ) {
              customerMap.set(
                String(customer.id),
                customer
              );
            }
          }
        );

        const rawCustomers = [
          ...customerMap.values(),
        ];

        /* -----------------------------------------------
           LOAD PAYMENTS
           ----------------------------------------------- */

        let payments = [];

        const customerIds =
          rawCustomers
            .map(
              (customer) =>
                customer?.id
            )
            .filter(
              (id) =>
                id !== null &&
                id !== undefined &&
                id !== ""
            );

        if (
          customerIds.length > 0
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
            throw error;
          }

          payments =
            Array.isArray(data)
              ? data
              : [];
        }

        /* -----------------------------------------------
           PAYMENT TOTAL BY CUSTOMER
           ----------------------------------------------- */

        const paidByCustomer =
          new Map();

        rawCustomers.forEach(
          (customer) => {
            paidByCustomer.set(
              String(customer.id),
              0
            );
          }
        );

        payments.forEach(
          (payment) => {
            if (
              payment?.customer_id ===
                null ||
              payment?.customer_id ===
                undefined
            ) {
              return;
            }

            const key = String(
              payment.customer_id
            );

            paidByCustomer.set(
              key,
              (paidByCustomer.get(
                key
              ) || 0) +
                Number(
                  payment.amount || 0
                )
            );
          }
        );

        /* -----------------------------------------------
           PLOT MAPS
           ----------------------------------------------- */

        const plotByCustomer =
          new Map();

        const plotByNumber =
          new Map();

        venturePlots.forEach(
          (plot) => {
            if (
              plot?.customer_id !==
                null &&
              plot?.customer_id !==
                undefined
            ) {
              plotByCustomer.set(
                String(
                  plot.customer_id
                ),
                plot
              );
            }

            if (
              plot?.plot_no !==
                null &&
              plot?.plot_no !==
                undefined
            ) {
              plotByNumber.set(
                normalize(
                  plot.plot_no
                ),
                plot
              );
            }
          }
        );

        /* -----------------------------------------------
           NORMALIZE CUSTOMERS
           ----------------------------------------------- */

        const normalizedCustomers =
          rawCustomers.map(
            (customer) => {
              const linkedPlot =
                plotByCustomer.get(
                  String(customer.id)
                ) ||
                plotByNumber.get(
                  normalize(
                    customer.plot_no
                  )
                );

              const hasPaymentRows =
                payments.some(
                  (payment) =>
                    String(
                      payment?.customer_id
                    ) ===
                    String(
                      customer.id
                    )
                );

              const paid =
                hasPaymentRows
                  ? paidByCustomer.get(
                      String(
                        customer.id
                      )
                    ) || 0
                  : Number(
                      customer.amount_paid ||
                        0
                    );

              const total =
                getTotalAmount(
                  customer
                );

              const completed =
                isRegistrationCompleted(
                  customer,
                  linkedPlot
                );

              return {
                ...customer,

                plot_no:
                  customer?.plot_no ??
                  customer?.plot_number ??
                  linkedPlot?.plot_no ??
                  "",

                plot_size:
                  customer?.plot_size ??
                  customer?.size ??
                  linkedPlot?.plot_size ??
                  linkedPlot?.size ??
                  "",

                facing:
                  customer?.facing ??
                  linkedPlot?.facing ??
                  "",

                road_width:
                  customer?.road_width ??
                  customer?.road ??
                  linkedPlot?.road_width ??
                  linkedPlot?.road ??
                  "",

                amount_paid:
                  paid,

                balance:
                  Math.max(
                    total - paid,
                    0
                  ),

                /*
                  IMPORTANT:
                  Status remains booking/property status.
                */

                status:
                  customer?.status ||
                  "Booked",

                /*
                  IMPORTANT:
                  Registration remains independent.
                */

                registration_status:
                  completed
                    ? "Completed"
                    : customer?.registration_status ||
                      "Pending",

                __linkedPlot:
                  linkedPlot ||
                  null,

                __registrationCompleted:
                  completed,
              };
            }
          );

        setCustomers(
          normalizedCustomers
        );

        setPlots(
          venturePlots
        );

        console.log(
          "Registration page data:",
          {
            ventureId,

            plots:
              venturePlots.length,

            customers:
              normalizedCustomers.length,

            completed:
              normalizedCustomers.filter(
                (c) =>
                  c.__registrationCompleted
              ).length,

            pending:
              normalizedCustomers.filter(
                (c) =>
                  !c.__registrationCompleted &&
                  isBookedNotRegistered(
                    c,
                    c.__linkedPlot
                  )
              ).length,
          }
        );
      },
      []
    );

  /* =======================================================
     INITIAL LOAD
     ======================================================= */

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        setLoading(true);
        setError("");

        await fetchVentures();

        if (cancelled) {
          return;
        }
      } catch (err) {
        console.error(
          "Registration venture error:",
          err
        );

        if (!cancelled) {
          setError(
            err?.message ||
              "Unable to load ventures."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [fetchVentures]);

  /* =======================================================
     LOAD SELECTED VENTURE
     ======================================================= */

  useEffect(() => {
    if (!selectedVentureId) {
      setCustomers([]);
      setPlots([]);

      return;
    }

    let cancelled = false;

    const loadCustomers = async () => {
      try {
        setError("");

        await fetchCustomers(
          selectedVentureId
        );
      } catch (err) {
        console.error(
          "Registration customer error:",
          err
        );

        if (!cancelled) {
          setError(
            err?.message ||
              "Unable to load customers."
          );
        }
      }
    };

    loadCustomers();

    return () => {
      cancelled = true;
    };
  }, [
    selectedVentureId,
    fetchCustomers,
  ]);

  /* =======================================================
     SELECTED VENTURE
     ======================================================= */

  const selectedVenture =
    useMemo(
      () =>
        ventures.find(
          (venture) =>
            String(venture.id) ===
            String(
              selectedVentureId
            )
        ) || null,

      [
        ventures,
        selectedVentureId,
      ]
    );

  const ventureName =
    getVentureName(
      selectedVenture
    );

  /* =======================================================
     CHANGE VENTURE
     ======================================================= */

  const handleVentureChange = (
    event
  ) => {
    const id =
      event.target.value;

    setCustomers([]);
    setPlots([]);
    setSelectedVentureId(id);
    setSearch("");

    localStorage.setItem(
      "selectedVentureId",
      id
    );

    localStorage.setItem(
      "selected_venture_id",
      id
    );

    localStorage.setItem(
      "ventureId",
      id
    );

    const venture =
      ventures.find(
        (item) =>
          String(item.id) ===
          String(id)
      );

    if (venture) {
      localStorage.setItem(
        "selectedVenture",
        JSON.stringify({
          id: venture.id,

          name:
            getVentureName(
              venture
            ),

          village:
            venture.village,

          phase_name:
            venture.phase_name,
        })
      );
    }
  };

  /* =======================================================
     REFRESH
     ======================================================= */

  const handleRefresh =
    async () => {
      try {
        setRefreshing(true);
        setError("");

        if (selectedVentureId) {
          await fetchCustomers(
            selectedVentureId
          );
        } else {
          await fetchVentures();
        }
      } catch (err) {
        console.error(
          "Registration refresh error:",
          err
        );

        setError(
          err?.message ||
            "Unable to refresh data."
        );
      } finally {
        setRefreshing(false);
      }
    };

  /* =======================================================
     MARK REGISTRATION COMPLETED
     ======================================================= */

  const openRegistration = (customer, editing = false) => {
    setDialogError("");
    setNextStatus("Completed");
    setRegistrationDialog({ customer, editing });
  };

  const saveRegistration = async () => {
    if (!registrationDialog || updatingRegistrationId !== null) return;
    const { customer } = registrationDialog;
    const target = nextStatus;
    setUpdatingRegistrationId(String(customer.id));
    setDialogError("");
    try {
      const { data, error: updateError } = await supabase
        .from("customers")
        .update({ registration_status: target })
        .eq("id", customer.id)
        .select("id,registration_status")
        .single();
      if (updateError) throw updateError;
      if (!data || data.registration_status !== target) throw new Error("Registration update was not verified.");
      setCustomers(previous => previous.map(c => String(c.id) === String(customer.id) ? { ...c, registration_status: target, __registrationCompleted: target === "Completed" } : c));
      setRegistrationDialog(null);
      setTab(target === "Completed" ? "completed" : "pending");
      showPopup(target === "Completed" ? "add" : "update", {
        title: target === "Completed" ? "Registration Completed Successfully" : "Registration Updated",
        message: `${getName(customer)} — Plot ${getPlotNo(customer)} is now ${target === "Completed" ? "registered" : "pending registration"}.`
      });
    } catch (err) {
      setDialogError(err.message || "Unable to update registration.");
    } finally {
      setUpdatingRegistrationId(null);
    }
  };

  /* =======================================================
     FINAL LISTS
     ======================================================= */

  const completedCustomers =
    useMemo(() => {
      return sortCustomers(
        customers.filter(
          (customer) =>
            customer.__registrationCompleted ===
            true
        )
      );
    }, [customers]);

  const pendingCustomers =
    useMemo(() => {
      return sortCustomers(
        customers.filter(
          (customer) =>
            customer.__registrationCompleted !==
              true &&
            isBookedNotRegistered(
              customer,
              customer.__linkedPlot
            )
        )
      );
    }, [customers]);

  /* =======================================================
     SEARCH
     ======================================================= */

  const filterRows =
    useCallback(
      (rows) => {
        const query =
          normalize(search);

        if (!query) {
          return rows;
        }

        return rows.filter(
          (customer) =>
            [
              getName(customer),
              getMobile(customer),
              getPlotNo(customer),
              getPlotSize(customer),
              getFacing(customer),
              customer?.status,
              customer?.registration_status,
            ]
              .filter(Boolean)
              .join(" ")
              .toLowerCase()
              .includes(query)
        );
      },
      [search]
    );

  const filteredCompleted =
    useMemo(
      () =>
        filterRows(
          completedCustomers
        ),
      [
        completedCustomers,
        filterRows,
      ]
    );

  const filteredPending =
    useMemo(
      () =>
        filterRows(
          pendingCustomers
        ),
      [
        pendingCustomers,
        filterRows,
      ]
    );

  /* =======================================================
     EXCEL DOWNLOAD
     ======================================================= */

  const downloadExcel =
    async () => {
      try {
        if (!selectedVenture) {
          await Swal.fire({
            title:
              "Select Venture",

            text:
              "Please select a venture first.",

            icon: "warning",
          });

          return;
        }

        const workbook =
          XLSX.utils.book_new();

        /* -----------------------------------------------
           SHEET 1
           ----------------------------------------------- */

        const completedRows =
          makeExcelRows(
            completedCustomers,
            selectedVenture
          );

        const completedSheet =
          XLSX.utils.json_to_sheet(
            completedRows,
            {
              header:
                EXCEL_COLUMNS,
            }
          );

        styleExcelSheet(
          completedSheet
        );

        XLSX.utils.book_append_sheet(
          workbook,
          completedSheet,
          "Registration Completed"
        );

        /* -----------------------------------------------
           SHEET 2
           ----------------------------------------------- */

        const pendingRows =
          makeExcelRows(
            pendingCustomers,
            selectedVenture
          );

        const pendingSheet =
          XLSX.utils.json_to_sheet(
            pendingRows,
            {
              header:
                EXCEL_COLUMNS,
            }
          );

        styleExcelSheet(
          pendingSheet
        );

        XLSX.utils.book_append_sheet(
          workbook,
          pendingSheet,
          "Registration Pending"
        );

        /* -----------------------------------------------
           CREATE XLSX BINARY
           ----------------------------------------------- */

        const excelArray =
          XLSX.write(
            workbook,
            {
              bookType: "xlsx",
              type: "array",
              compression: true,
            }
          );

        const blob =
          new Blob(
            [excelArray],
            {
              type:
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            }
          );

        /* -----------------------------------------------
           FILE NAME
           ----------------------------------------------- */

        const safeName =
          getVentureName(
            selectedVenture
          )
            .replace(
              /[^a-zA-Z0-9-_ ]/g,
              ""
            )
            .replace(
              /\s+/g,
              "-"
            );

        const fileName =
          `Registration-Report-${
            safeName ||
            "Venture"
          }.xlsx`;

        /* -----------------------------------------------
           DOWNLOAD
           ----------------------------------------------- */

        const downloadUrl =
          window.URL.createObjectURL(
            blob
          );

        const anchor =
          document.createElement(
            "a"
          );

        anchor.href =
          downloadUrl;

        anchor.download =
          fileName;

        anchor.style.display =
          "none";

        document.body.appendChild(
          anchor
        );

        anchor.click();

        document.body.removeChild(
          anchor
        );

        setTimeout(() => {
          window.URL.revokeObjectURL(
            downloadUrl
          );
        }, 1000);
      } catch (err) {
        console.error(
          "Excel download error:",
          err
        );

        await Swal.fire({
          title:
            "Excel Download Failed",

          text:
            err?.message ||
            "Unable to create Excel file.",

          icon: "error",
        });
      }
    };

  /* =======================================================
     CUSTOMER CARD — LUXURY DESIGN
     ======================================================= */

  const rows = tab === "pending" ? filteredPending : filteredCompleted;
  const pageSize = 6;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visible = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => setPage(1), [tab, search, selectedVentureId]);

  return (
    <>
      <Topbar setSidebarOpen={setSidebarOpen} />
      <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
      <div className="main-content">
        <main className="registration-page rd-reg">
          <header className="rr-header">
            <div className="rr-heading"><div className="rr-icon"><FileCheck2 size={28}/></div><div><h1>Registration Management</h1><p>Manage property registrations</p></div></div>
            <button onClick={handleRefresh} disabled={refreshing || loading}><RefreshCw size={16} className={refreshing ? "rr-spin" : ""}/> {refreshing ? "Refreshing..." : "Refresh"}</button>
          </header>
          {error && <div className="rr-error" role="alert"><AlertCircle size={18}/> {error}</div>}
          <section className="rr-summary">
            <div className="rr-venture"><MapPin size={22}/><label htmlFor="rr-venture">Venture &amp; Phase</label><select id="rr-venture" value={selectedVentureId} onChange={handleVentureChange} disabled={loading || updatingRegistrationId !== null}><option value="" disabled>Select venture</option>{ventures.map(v => <option key={v.id} value={String(v.id)}>{v.village || v.venture_name} — {v.phase_name || ""}</option>)}</select></div>
            <div className="rr-stat rr-green"><CheckCircle2 size={30}/><div><span>Completed Registrations</span><strong>{completedCustomers.length}</strong><small>Customers with completed registration</small></div></div>
            <div className="rr-stat rr-gold"><Clock3 size={30}/><div><span>Pending Registrations</span><strong>{pendingCustomers.length}</strong><small>Customers awaiting registration</small></div></div>
          </section>
          <div className="rr-tabs"><button className={tab === "pending" ? "active" : ""} onClick={() => setTab("pending")}><Clock3 size={18}/> Pending Registrations ({pendingCustomers.length})</button><button className={tab === "completed" ? "active" : ""} onClick={() => setTab("completed")}><CheckCircle2 size={18}/> Completed Registrations ({completedCustomers.length})</button></div>
          <div className="rr-toolbar"><div className="rr-search"><Search size={19}/><input aria-label="Search registrations" placeholder="Search customer or plot" value={search} onChange={e => setSearch(e.target.value)}/>{search && <button onClick={() => setSearch("")} aria-label="Clear search">×</button>}</div><button className="rr-export" onClick={downloadExcel} disabled={loading || !selectedVentureId || !!error}><Download size={18}/> Export Excel</button></div>
          <section className="rr-records">
            <div className="rr-scroll"><table><thead><tr>{["#","Customer","Plot No.","Plot Size","Facing","Total Amount","Amount Paid","Balance","Registration Status","Action"].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>
              {!loading && !error && visible.map((c,i) => <tr key={c.id}>
                <td>{(currentPage-1)*pageSize+i+1}</td><td><div className="rr-person"><div className={"rr-avatar rr-avatar-"+(i%5)}>{getName(c).split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()}</div><div><b>{getName(c)}</b><small><Phone size={12}/> {getMobile(c)}</small></div></div></td>
                <td><span className="rr-plot">#{getPlotNo(c)}</span></td><td>{getPlotSize(c)}</td><td>{getFacing(c)}</td><td>{money(getTotalAmount(c))}</td><td className="rr-paid">{money(getAmountPaid(c))}</td><td className={getBalance(c)>0 ? "rr-balance" : ""}>{money(getBalance(c))}</td><td><span className={"rr-status "+(tab === "pending" ? "pending" : "completed")}>{tab === "pending" ? <Clock3 size={14}/> : <CheckCircle2 size={14}/>} {tab === "pending" ? "Pending" : "Completed"}</span></td><td>{tab === "pending" ? <button className="rr-mark" disabled={updatingRegistrationId !== null || refreshing} onClick={() => openRegistration(c)}><CheckCircle2 size={15}/> {updatingRegistrationId === String(c.id) ? "Updating..." : "Mark as Registered"}</button> : <button className="rr-edit" disabled={updatingRegistrationId !== null || refreshing} onClick={() => openRegistration(c, true)}><Pencil size={15}/> Edit</button>}</td>
              </tr>)}
              {(loading || error || !visible.length) && <tr><td colSpan={10}><div className="rr-empty"><FileCheck2 size={32}/><b>{loading ? "Loading registrations..." : error ? "Unable to load records" : "No matching registrations"}</b></div></td></tr>}
            </tbody></table></div>
            <div className="rr-mobile-list">
              {!loading && !error && visible.map((c,i) => (
                <article className="rr-mobile-card" key={`${selectedVentureId}-${tab}-${c.id}`}>
                  <div className="rr-mobile-head">
                    <div className="rr-person"><div className={"rr-avatar rr-avatar-"+(i%5)}>{getName(c).split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()}</div><div><b>{getName(c)}</b><small><Phone size={12}/> {getMobile(c)}</small><span className="rr-plot">Plot #{getPlotNo(c)}</span></div></div>
                    <span className={"rr-status "+tab}>{tab === "pending" ? "Pending" : "Completed"}</span>
                  </div>
                  <details className="rr-mobile-details"><summary>Property &amp; payment details</summary><dl>
                    <div><dt>Plot Size</dt><dd>{getPlotSize(c)}</dd></div><div><dt>Facing</dt><dd>{getFacing(c)}</dd></div>
                    <div><dt>Total Amount</dt><dd>{money(getTotalAmount(c))}</dd></div><div><dt>Amount Paid</dt><dd className="rr-paid">{money(getAmountPaid(c))}</dd></div>
                    <div><dt>Balance</dt><dd className={getBalance(c)>0 ? "rr-balance" : ""}>{money(getBalance(c))}</dd></div>
                  </dl></details>
                  {tab === "pending" ? <button className="rr-mark" disabled={updatingRegistrationId !== null || refreshing} onClick={() => openRegistration(c)}><CheckCircle2 size={15}/> {updatingRegistrationId === String(c.id) ? "Updating..." : "Mark as Registered"}</button> : <button className="rr-edit" disabled={updatingRegistrationId !== null || refreshing} onClick={() => openRegistration(c,true)}><Pencil size={15}/> Edit Registration</button>}
                </article>
              ))}
              {(loading || error || !visible.length) && <div className="rr-empty"><FileCheck2 size={32}/><b>{loading ? "Loading registrations..." : error ? "Unable to load records" : "No matching registrations"}</b></div>}
            </div>
            <footer className="rr-footer"><span>Showing {rows.length ? (currentPage-1)*pageSize+1 : 0}–{Math.min(currentPage*pageSize,rows.length)} of {rows.length} records</span><div><button disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>‹</button><span>{currentPage} / {pages}</span><button disabled={currentPage>=pages} onClick={()=>setPage(currentPage+1)}>›</button></div></footer>
          </section>
        </main>
      </div>
      {registrationDialog && createPortal(
        <div className="rr-dialog-overlay">
          <section className="rr-dialog" role="dialog" aria-modal="true" aria-labelledby="rr-dialog-title">
            <div className="rr-warning-symbol" aria-hidden="true">!</div>
            <h2 id="rr-dialog-title">{registrationDialog.editing ? "Edit Registration" : "Are you sure?"}</h2>
            <div className="rr-dialog-body">
              <p className="rr-dialog-note">{registrationDialog.editing ? "Update the registration status for this property?" : "Do you want to mark this property as registered?"}</p>
              <div className="rr-dialog-details">
                <strong>{getName(registrationDialog.customer)} · Plot #{getPlotNo(registrationDialog.customer)}</strong>
                <small>{ventures.filter(v => String(v.id) === String(selectedVentureId)).map(v => `${v.village || v.venture_name} — ${v.phase_name || ""}`).join("")}</small>
              </div>
              {registrationDialog.editing && <fieldset disabled={updatingRegistrationId !== null}><legend>Registration Status</legend>{[["Completed", "Registered / Completed"], ["Pending", "Not Registered / Pending"]].map(([value,label]) => <label key={value}><input type="radio" name="rr-next-status" checked={nextStatus === value} onChange={() => setNextStatus(value)}/>{label}</label>)}</fieldset>}
              {dialogError && <p role="alert" className="rr-error">{dialogError}</p>}
            </div>
            <footer><button disabled={updatingRegistrationId !== null} onClick={() => setRegistrationDialog(null)}>Cancel</button><button className="rr-dialog-confirm" disabled={updatingRegistrationId !== null || (registrationDialog.editing && nextStatus === "Completed")} onClick={saveRegistration}><CheckCircle2 size={18}/>{updatingRegistrationId !== null ? "Saving..." : registrationDialog.editing ? "Yes, Update" : "Yes, Register"}</button></footer>
          </section>
        </div>, document.body
      )}
    </>
  );
}
