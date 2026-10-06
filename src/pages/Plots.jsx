import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, Download } from "lucide-react";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import Swal from "sweetalert2";
import { toast } from "react-toastify";

import { supabase } from "../services/supabase";

import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";
import PlotCard from "../components/PlotCard";
import AddPlotModal from "../components/AddPlotModal";
import EditPlotModal from "../components/EditPlotModal";
import BookPlotModal from "../components/BookPlotModal";

import "./Plots.css";

/* ==========================================================
   CUSTOMER FINANCIAL STATUS
   IMPORTANT:
   Payment status and registration status are independent.
========================================================== */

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

  const paymentCompleted =
    total > 0 && paid >= total;

  const registrationStatus =
    String(
      customer?.registration_status || "Pending"
    ).trim();

  return {
    ...customer,

    amount_paid: paid,

    balance,

    /*
     * Full payment makes the plot/customer Sold.
     * It does NOT complete registration.
     */
    status:
      paymentCompleted
        ? "Sold"
        : customer?.status || "Booked",

    /*
     * Registration is taken directly from the database.
     * Payment does not modify it.
     */
    registration_status:
      registrationStatus || "Pending",
  };
}

/* ==========================================================
   MAIN COMPONENT
========================================================== */

function Plots() {
  const navigate = useNavigate();

  /* ==========================================================
     STATE
  ========================================================== */

  const [customers, setCustomers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [plots, setPlots] = useState([]);
  const [ventures, setVentures] = useState([]);

  const SELECTED_VENTURE_STORAGE_KEY =
    "r-dream-selected-venture-id";

  const [selectedVentureId, setSelectedVentureId] =
    useState(() => {
      try {
        return (
          localStorage.getItem(
            SELECTED_VENTURE_STORAGE_KEY
          ) || ""
        );
      } catch {
        return "";
      }
    });

  const [loading, setLoading] =
    useState(true);

  const [ventureLoading, setVentureLoading] =
    useState(true);

  const [search, setSearch] =
    useState("");

  const [statusFilter, setStatusFilter] =
    useState("All");

  const [showAddModal, setShowAddModal] =
    useState(false);

  const [showEditModal, setShowEditModal] =
    useState(false);

  const [showBookingModal, setShowBookingModal] =
    useState(false);

  const [selectedPlot, setSelectedPlot] =
    useState(null);

  const [selectedPlots, setSelectedPlots] =
    useState([]);

  const [selectionMode, setSelectionMode] =
    useState(false);

  const [sidebarOpen, setSidebarOpen] =
    useState(false);

  /* ==========================================================
     LOAD VENTURES
  ========================================================== */

  useEffect(() => {
    fetchVentures();
  }, []);

  /* ==========================================================
     LOAD PLOTS WHEN VENTURE CHANGES
  ========================================================== */

  useEffect(() => {
    if (selectedVentureId) {
      fetchPlots(selectedVentureId);
    } else {
      setPlots([]);
      setLoading(false);
    }

    setSelectedPlots([]);
    setSelectionMode(false);
  }, [selectedVentureId]);

  /* ==========================================================
     FETCH VENTURES
  ========================================================== */

  async function fetchVentures() {
    setVentureLoading(true);

    try {
      const {
        data,
        error,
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

      if (error) throw error;

      const ventureList = data || [];

      setVentures(ventureList);

      /*
       * Keep the same venture selected when
       * navigating away and returning.
       */
      let savedVentureId = "";

      try {
        savedVentureId =
          localStorage.getItem(
            SELECTED_VENTURE_STORAGE_KEY
          ) || "";
      } catch {
        savedVentureId = "";
      }

      const savedVentureExists =
        ventureList.some(
          (venture) =>
            String(venture.id) ===
            String(savedVentureId)
        );

      if (savedVentureExists) {
        setSelectedVentureId(
          savedVentureId
        );
      } else if (ventureList.length > 0) {
        const fallbackVenture =
          ventureList[0];

        const fallbackId =
          String(fallbackVenture.id);

        setSelectedVentureId(
          fallbackId
        );

        try {
          localStorage.setItem(
            SELECTED_VENTURE_STORAGE_KEY,
            fallbackId
          );
        } catch {
          // Ignore storage errors.
        }
      }
    } catch (error) {
      console.error(
        "Unable to load ventures:",
        error
      );

      toast.error(
        "Unable to load ventures"
      );
    } finally {
      setVentureLoading(false);
    }
  }

  /* ==========================================================
     FETCH PLOTS
  ========================================================== */

  async function fetchPlots(ventureId) {
    setLoading(true);

    try {
      const [
        {
          data: plotData,
          error: plotError,
        },

        {
          data: customerData,
          error: customerError,
        },

        {
          data: paymentData,
          error: paymentError,
        },
      ] = await Promise.all([
        supabase
          .from("plots")
          .select("*")
          .eq("venture_id", ventureId)
          .order("plot_no", {
            ascending: true,
          }),

        supabase
          .from("customers")
          .select(
            "id, total_amount, amount_paid, status, registration_status, plot_no, venture_id"
          )
          .eq("venture_id", ventureId),

        supabase
          .from("payments")
          .select(
            "customer_id, amount, venture_id"
          )
          .eq("venture_id", ventureId),
      ]);

      if (plotError) throw plotError;

      if (customerError) {
        throw customerError;
      }

      if (paymentError) {
        throw paymentError;
      }

      /* ======================================================
         BUILD PAYMENT TOTALS
      ====================================================== */

      const paidByCustomer =
        new Map();

      (customerData || []).forEach(
        (customer) => {
          paidByCustomer.set(
            customer.id,
            0
          );
        }
      );

      (paymentData || []).forEach(
        (payment) => {
          const customerId =
            payment.customer_id;

          if (customerId == null) {
            return;
          }

          paidByCustomer.set(
            customerId,
            (paidByCustomer.get(
              customerId
            ) || 0) +
              Number(
                payment.amount || 0
              )
          );
        }
      );

      /* ======================================================
         CUSTOMER MAP
      ====================================================== */

      const customerMap =
        new Map(
          (customerData || []).map(
            (customer) => [
              customer.id,
              getCanonicalCustomerFinancials(
                customer,
                paidByCustomer.get(
                  customer.id
                )
              ),
            ]
          )
        );

      /* ======================================================
         CUSTOMER BY PLOT NUMBER
      ====================================================== */

      const customerByPlotNo =
        new Map();

      (customerData || []).forEach(
        (customer) => {
          if (
            customer.plot_no != null
          ) {
            customerByPlotNo.set(
              String(customer.plot_no),
              customer
            );
          }
        }
      );

      /* ======================================================
         NORMALIZE PLOTS
      ====================================================== */

      const normalizedPlots =
        (plotData || []).map(
          (plot) => {
            const customer =
              customerMap.get(
                plot.customer_id
              ) ||
              customerByPlotNo.get(
                String(plot.plot_no)
              );

            /*
             * No customer linked.
             * Keep the plot's own status.
             */
            if (!customer) {
              return {
                ...plot,
                status:
                  plot.status ||
                  "Available",
              };
            }

            /*
             * PAYMENT COMPLETION ONLY
             *
             * Full payment -> Sold
             *
             * Registration completion does NOT
             * participate in this calculation.
             */
            const paymentCompleted =
              Number(
                customer.total_amount ||
                  0
              ) > 0 &&
              Number(
                paidByCustomer.get(
                  customer.id
                ) ??
                  customer.amount_paid ??
                  0
              ) >=
                Number(
                  customer.total_amount ||
                    0
                );

            return {
              ...plot,

              customer_id:
                plot.customer_id ||
                customer.id,

              /*
               * Plot status:
               *
               * Full payment -> Sold
               * Otherwise -> Booked
               *
               * Registration remains separate.
               */
              status:
                paymentCompleted
                  ? "Sold"
                  : "Booked",
            };
          }
        );

      setCustomers(
        customerData || []
      );

      setPayments(
        paymentData || []
      );

      setPlots(
        normalizedPlots
      );
    } catch (error) {
      console.error(
        "Unable to load plots:",
        error
      );

      toast.error(
        "Unable to load plots"
      );

      setPlots([]);
    } finally {
      setLoading(false);
    }
  }

  /* ==========================================================
     SELECTED VENTURE
  ========================================================== */

  const selectedVenture =
    useMemo(
      () =>
        ventures.find(
          (venture) =>
            venture.id ===
            selectedVentureId
        ) || null,
      [
        ventures,
        selectedVentureId,
      ]
    );

  /* ==========================================================
     FILTERED PLOTS
  ========================================================== */

  const filteredPlots =
    useMemo(() => {
      const searchValue =
        search
          .trim()
          .toLowerCase();

      return plots.filter(
        (plot) => {
          const searchableText = [
            plot.plot_no,
            plot.plot_size,
            plot.facing,
            plot.road_width,
            plot.rate,
            plot.price,
            plot.status,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

          const matchSearch =
            !searchValue ||
            searchableText.includes(
              searchValue
            );

          const matchStatus =
            statusFilter === "All" ||
            plot.status ===
              statusFilter;

          return (
            matchSearch &&
            matchStatus
          );
        }
      );
    }, [
      plots,
      search,
      statusFilter,
    ]);

  /* ==========================================================
     SELECTION
  ========================================================== */

  function togglePlotSelection(
    plotId
  ) {
    setSelectedPlots(
      (prev) =>
        prev.includes(plotId)
          ? prev.filter(
              (id) =>
                id !== plotId
            )
          : [
              ...prev,
              plotId,
            ]
    );
  }

  function clearSelection() {
    setSelectedPlots([]);
    setSelectionMode(false);
  }

  function selectAllAvailable() {
    setSelectionMode(true);

    const availableIds =
      filteredPlots
        .filter(
          (plot) =>
            plot.status ===
            "Available"
        )
        .map(
          (plot) => plot.id
        );

    setSelectedPlots(
      availableIds
    );
  }

  /* ==========================================================
     SELECTED PLOT OBJECTS
  ========================================================== */

  const selectedPlotObjects =
    useMemo(
      () =>
        plots.filter(
          (plot) =>
            selectedPlots.includes(
              plot.id
            )
        ),
      [
        plots,
        selectedPlots,
      ]
    );

  /* ==========================================================
     SELECTED TOTAL PRICE
  ========================================================== */

  const selectedTotalPrice =
    useMemo(
      () =>
        selectedPlotObjects.reduce(
          (sum, plot) =>
            sum +
            Number(
              plot.price || 0
            ),
          0
        ),
      [selectedPlotObjects]
    );

  /* ==========================================================
     EXPORT EXCEL
  ========================================================== */

  function exportExcel() {
    const rows =
      filteredPlots.map(
        (plot) => ({
          Venture:
            selectedVenture?.village ||
            "",

          Phase:
            selectedVenture?.phase_name ||
            "",

          "Plot No":
            plot.plot_no,

          "Plot Size (Sq.Yds)":
            plot.plot_size,

          Facing:
            plot.facing || "",

          "Road Width":
            plot.road_width || "",

          "Rate / Sq.Yd":
            Number(
              plot.rate || 0
            ),

          "Total Price":
            Number(
              plot.price || 0
            ),

          Status:
            plot.status ||
            "Available",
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
      "Plots"
    );

    const buffer =
      XLSX.write(workbook, {
        bookType: "xlsx",
        type: "array",
      });

    const ventureName =
      selectedVenture?.village ||
      "Plots";

    saveAs(
      new Blob([buffer]),
      `${ventureName}_Phase1_Plots_${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx`
    );
  }

  /* ==========================================================
     DELETE PLOT
  ========================================================== */

  async function deletePlot(
    plot
  ) {
    const result =
      await Swal.fire({
        title: "Delete Plot?",
        text: `Plot No ${plot.plot_no} will be deleted.`,
        icon: "warning",

        showCancelButton: true,

        confirmButtonColor:
          "#dc2626",

        cancelButtonColor:
          "#2563eb",

        confirmButtonText:
          "Delete",
      });

    if (!result.isConfirmed) {
      return;
    }

    const { error } =
      await supabase
        .from("plots")
        .delete()
        .eq("id", plot.id)
        .eq(
          "venture_id",
          selectedVentureId
        );

    if (error) {
      console.error(error);

      toast.error(
        "Unable to delete plot"
      );

      return;
    }

    toast.success(
      "Plot deleted successfully"
    );

    fetchPlots(
      selectedVentureId
    );
  }

  /* ==========================================================
     REFRESH
  ========================================================== */

  function refreshCurrentVenture() {
    if (selectedVentureId) {
      fetchPlots(
        selectedVentureId
      );
    }
  }

  /* ==========================================================
     UI
  ========================================================== */

  return (
    <div className="dashboard">

      <Sidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={
          setSidebarOpen
        }
      />

      <div className="main-content">

        <Topbar
          setSidebarOpen={
            setSidebarOpen
          }
        />

        <div className="plots-page">

          {/* ==================================================
              HEADER
          ================================================== */}

          <div className="plots-header">

            <div>

              <h2>
                Plots Management
              </h2>

              <p>
                {selectedVenture
                  ? `${selectedVenture.village} • ${selectedVenture.phase_name}`
                  : "Select a venture"}

                {" • "}

                Total Plots:{" "}
                {filteredPlots.length}
              </p>

            </div>

            <div className="header-actions">

              {/* VENTURE */}

              <select
                className="venture-filter"
                value={
                  selectedVentureId
                }
                onChange={(e) => {
                  const ventureId =
                    e.target.value;

                  setSelectedVentureId(
                    ventureId
                  );

                  try {
                    localStorage.setItem(
                      SELECTED_VENTURE_STORAGE_KEY,
                      ventureId
                    );
                  } catch {
                    // Ignore storage errors.
                  }
                }}
                disabled={
                  ventureLoading
                }
              >

                <option value="">
                  {ventureLoading
                    ? "Loading ventures..."
                    : "Select Venture"}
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
                      {venture.village} -{" "}
                      {
                        venture.phase_name
                      }
                    </option>
                  )
                )}

              </select>

              {/* SEARCH */}

              <div className="search-box">

                <Search
                  size={18}
                />

                <input
                  type="text"
                  placeholder="Search Plot, Facing, Road..."
                  value={search}
                  onChange={(e) =>
                    setSearch(
                      e.target.value
                    )
                  }
                />

              </div>

              {/* STATUS */}

              <select
                className="status-filter"
                value={
                  statusFilter
                }
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value
                  )
                }
              >

                <option>
                  All
                </option>

                <option>
                  Available
                </option>

                <option>
                  Booked
                </option>

                <option>
                  Sold
                </option>

              </select>

              {/* SELECT */}

              <button
                className="select-btn"
                onClick={() =>
                  setSelectionMode(
                    true
                  )
                }
              >
                Select Plots
              </button>

              {/* EXPORT */}

              <button
                className="export-btn"
                onClick={
                  exportExcel
                }
              >
                <Download
                  size={18}
                />

                Export
              </button>

              {/* ADD */}

              <button
                className="add-btn"
                onClick={() =>
                  setShowAddModal(
                    true
                  )
                }
              >
                <Plus
                  size={18}
                />

                Add Plot
              </button>

            </div>
          </div>

          {/* ==================================================
              SELECTION BAR
          ================================================== */}

          {selectionMode && (
            <div className="selected-bar">

              <div className="selected-left">

                <h3>
                  Selected:{" "}
                  <span>
                    {
                      selectedPlots.length
                    }
                  </span>
                </h3>

                <p>
                  Total Amount: ₹
                  {selectedTotalPrice.toLocaleString(
                    "en-IN"
                  )}
                </p>

              </div>

              <div className="selected-right">

                <button
                  className="select-all-btn"
                  onClick={
                    selectAllAvailable
                  }
                >
                  Select All Available
                </button>

                <button
                  className="clear-btn"
                  onClick={
                    clearSelection
                  }
                >
                  Clear
                </button>

                <button
                  className="book-selected-btn"
                  disabled={
                    selectedPlots.length ===
                    0
                  }
                  onClick={() => {
                    setSelectedPlot(
                      null
                    );

                    setShowBookingModal(
                      true
                    );
                  }}
                >
                  Book Selected Plots
                </button>

              </div>

            </div>
          )}

          {/* ==================================================
              PLOTS
          ================================================== */}

          {loading ? (
            <div className="empty">
              Loading Plots...
            </div>
          ) : (
            <div className="plots-grid">

              {filteredPlots.length ===
              0 ? (
                <div className="empty">

                  No Plots Found

                  {selectedVenture && (
                    <small>
                      {
                        selectedVenture.village
                      }{" "}
                      -{" "}
                      {
                        selectedVenture.phase_name
                      }
                    </small>
                  )}

                </div>
              ) : (
                filteredPlots.map(
                  (plot) => (
                    <PlotCard
                      key={
                        plot.id
                      }

                      plot={plot}

                      selectionMode={
                        selectionMode
                      }

                      checked={selectedPlots.includes(
                        plot.id
                      )}

                      onCheck={() =>
                        togglePlotSelection(
                          plot.id
                        )
                      }

                      onEdit={(
                        plotToEdit
                      ) => {
                        setSelectedPlot(
                          plotToEdit
                        );

                        setShowEditModal(
                          true
                        );
                      }}

                      onBook={(
                        plotToBook
                      ) => {
                        setSelectionMode(
                          false
                        );

                        setSelectedPlots(
                          [plotToBook.id]
                        );

                        setSelectedPlot(
                          plotToBook
                        );

                        setShowBookingModal(
                          true
                        );
                      }}

                      onView={(
                        plotToView
                      ) => {
                        if (
                          !plotToView.customer_id
                        ) {
                          toast.error(
                            "Customer not linked to this plot."
                          );

                          return;
                        }

                        navigate(
                          `/customer/${plotToView.customer_id}`
                        );
                      }}

                      onDelete={
                        deletePlot
                      }
                    />
                  )
                )
              )}

            </div>
          )}

          {/* ==================================================
              ADD PLOT MODAL
          ================================================== */}

          {showAddModal && (
            <AddPlotModal
              onClose={() => {
                setShowAddModal(
                  false
                );

                refreshCurrentVenture();
              }}
            />
          )}

          {/* ==================================================
              EDIT PLOT MODAL
          ================================================== */}

          {showEditModal && (
            <EditPlotModal
              plot={
                selectedPlot
              }
              onClose={() => {
                setShowEditModal(
                  false
                );

                setSelectedPlot(
                  null
                );

                refreshCurrentVenture();
              }}
            />
          )}

          {/* ==================================================
              BOOK PLOT MODAL
          ================================================== */}

          {showBookingModal && (
            <BookPlotModal
              plot={
                selectedPlot
              }

              selectedPlots={
                selectedPlotObjects
              }

              onClose={() => {
                setShowBookingModal(
                  false
                );

                setSelectedPlot(
                  null
                );

                setSelectedPlots(
                  []
                );

                refreshCurrentVenture();
              }}
            />
          )}

        </div>
      </div>
    </div>
  );
}

export default Plots;