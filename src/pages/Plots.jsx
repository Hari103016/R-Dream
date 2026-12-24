import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, Download, Layers, CheckCircle, Calendar, ShieldCheck, CheckSquare, RefreshCw, FilterX, CalendarClock } from "lucide-react";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import Swal from "sweetalert2";
import { useActionPopup } from "../context/ActionPopupContext";

import { supabase } from "../services/supabase";

import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";
import PlotCard from "../components/PlotCard";
import AddPlotModal from "../components/AddPlotModal";
import EditPlotModal from "../components/EditPlotModal";
import BookPlotModal from "../components/BookPlotModal";
import PlotReservationModal from "../components/PlotReservationModal";
import { listPlotReservations } from "../services/plotReservationService";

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
  const showPopup = useActionPopup();
  const [page, setPage] = useState(1);
  const [facingFilter, setFacingFilter] = useState("");
  const [sortBy, setSortBy] = useState("number");
  const [viewMode, setViewMode] = useState("grid");

  /* ==========================================================
     STATE
  ========================================================== */

  const [customers, setCustomers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [plots, setPlots] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [reservationTarget, setReservationTarget] = useState(null);
  const [bookingReservation, setBookingReservation] = useState(null);
  const requestSequence = useRef(0);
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
      setReservations([]);
      requestSequence.current++;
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

      showPopup("error", 
        "Unable to load ventures"
      );
    } finally {
      setVentureLoading(false);
    }
  }

  /* ==========================================================
     FETCH PLOTS
  ========================================================== */

  async function fetchPlots(ventureId, background = false) {
    const requestId = ++requestSequence.current;
    if (!background) setLoading(true);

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
        reservationData,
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
        listPlotReservations(ventureId),
      ]);
      if (requestId !== requestSequence.current) return;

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

      const normalizedPlots = (plotData || []).map(plot => ({
        ...plot, status: plot.status || "Available"
      }));

      setCustomers(
        customerData || []
      );

      setPayments(
        paymentData || []
      );

      setPlots(normalizedPlots);
      setReservations(reservationData || []);
      setSelectedPlots(previous => previous.filter(id =>
        normalizedPlots.some(p => p.id === id && p.status === "Available" && !p.customer_id)
      ));
    } catch (error) {
      if (requestId !== requestSequence.current) return;
      if (background) { console.warn("Reservation refresh failed", error); return; }
      console.error(
        "Unable to load plots:",
        error
      );

      showPopup("error", 
        "Unable to load plots"
      );

      setPlots([]);
      setReservations([]);
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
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
            String(venture.id) ===
            String(selectedVentureId)
        ) || null,
      [
        ventures,
        selectedVentureId,
      ]
    );

  /* ==========================================================
     FILTERED PLOTS
  ========================================================== */

  const facings = useMemo(() => [...new Set(plots.map(p => p.facing).filter(Boolean))].sort(), [plots]);
  const filteredPlots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plots.filter(p => {
      const text = [p.plot_no,p.plot_size,p.facing,p.road_width,p.rate,p.price,p.status].join(" ").toLowerCase();
      return text.includes(q) && (statusFilter === "All" || p.status === statusFilter) && (!facingFilter || p.facing === facingFilter);
    }).sort((a,b) => {
      if (sortBy === "price-low") return Number(a.price || 0)-Number(b.price || 0);
      if (sortBy === "price-high") return Number(b.price || 0)-Number(a.price || 0);
      if (sortBy === "size") return Number(a.plot_size || 0)-Number(b.plot_size || 0);
      return String(a.plot_no).localeCompare(String(b.plot_no), undefined, {numeric:true});
    });
  }, [plots,search,statusFilter,facingFilter,sortBy]);
  function clearFilters() { setSearch(""); setStatusFilter("All"); setFacingFilter(""); setSortBy("number"); setPage(1); }
  useEffect(() => { setFacingFilter(""); }, [selectedVentureId]);

  const pageSize = 12;
  const pageCount = Math.max(1, Math.ceil(filteredPlots.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visiblePlots = filteredPlots.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => { setPage(1); }, [search, statusFilter, facingFilter, sortBy, selectedVentureId]);
  const reservationMap = useMemo(() => new Map(reservations.map(r => [String(r.plot_id), r])), [reservations]);
  useEffect(() => {
    if (!selectedVentureId || loading || reservationTarget || showBookingModal || showEditModal || showAddModal) return;
    const interval = window.setInterval(() => fetchPlots(selectedVentureId, true), 30000);
    return () => window.clearInterval(interval);
  }, [selectedVentureId, loading, reservationTarget, showBookingModal, showEditModal, showAddModal]);
  function reservationChanged(type, message) {
    setReservationTarget(null);
    showPopup(type, {
      title: type === "delete" ? "Reservation Cancelled!" : type === "update" ? "Reservation Extended!" : "Plot Reserved!",
      message
    });
    refreshCurrentVenture();
  }
  function convertReservation(plot, reservation) {
    setReservationTarget(null);
    setSelectionMode(false);
    setSelectedPlots([]);
    setSelectedPlot(plot);
    setBookingReservation(reservation);
    setShowBookingModal(true);
  }
  const metrics = [
    { label: "Total Plots", count: plots.length, Icon: Layers, tone: "total" },
    { label: "Available", count: plots.filter(p => p.status === "Available").length, Icon: CheckCircle, tone: "available" },
    { label: "Reserved", count: plots.filter(p => p.status === "Reserved").length, Icon: CalendarClock, tone: "reserved" },
    { label: "Booked", count: plots.filter(p => p.status === "Booked").length, Icon: Calendar, tone: "booked" },
    { label: "Sold", count: plots.filter(p => p.status === "Sold").length, Icon: ShieldCheck, tone: "sold" },
  ];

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
            ) && plot.status === "Available" && !plot.customer_id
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
      `${ventureName}_${selectedVenture?.phase_name || "Phase"}_Plots_${new Date()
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
        text: `Plot No ${plot.plot_no} will be deleted. Customer payments will be retained; review the customer account afterward.`,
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

    const { error } = await supabase.rpc("admin_plot_control", {
      p_id: plot.id, p_data: {}, p_delete: true
    });

    if (error) {
      console.error(error);

      showPopup("error", 
        "Unable to delete plot"
      );

      return;
    }

    showPopup("delete", 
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
    <div className="dashboard rd-plots-dashboard">

      <div className="rd-plots-header-shell">
        <Topbar setSidebarOpen={setSidebarOpen} />
        <Sidebar
          sidebarOpen={sidebarOpen}
          setSidebarOpen={setSidebarOpen}
        />
      </div>

      <div className="main-content">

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


              </p>

            </div>

            <div className="header-actions">

              {/* SELECT */}

              <button
                className="select-btn"
                onClick={() =>
                  setSelectionMode(
                    true
                  )
                }
              >
                <CheckSquare size={18}/> Select Plots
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

                Add New Plot
              </button>

            </div>
          </div>

          <div className="rd-plot-metrics">
            {metrics.map(({label, count, Icon, tone}) => (
              <button type="button" key={label} className={`rd-plot-metric ${tone}`} aria-pressed={statusFilter === (tone === "total" ? "All" : label)} onClick={()=>setStatusFilter(tone === "total" ? "All" : label)}>
                <span className="rd-metric-icon"><Icon size={25}/></span>
                <div><span>{label}</span><strong>{loading ? "—" : count}</strong></div>
              </button>
            ))}
          </div>

          <div className="rd-plot-filters">
              {/* VENTURE */}

              <label className="rd-filter-field">Venture / Phase<select
                className="venture-filter" aria-label="Venture and phase"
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

              </select></label>

              {/* SEARCH */}

              <div className="search-box">

                <Search
                  size={18}
                />

                <input
                  type="text"
                  placeholder="Search plot number, facing, road width..." aria-label="Search plots"
                  value={search}
                  onChange={(e) =>
                    setSearch(
                      e.target.value
                    )
                  }
                />

              </div>

              {/* STATUS */}

              <label className="rd-filter-field">Plot Status<select
                className="status-filter" aria-label="Plot status"
                value={
                  statusFilter
                }
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value
                  )
                }
              >

                <option value="All">All Statuses</option>

                <option>
                  Available
                </option>

                <option value="Reserved">Reserved</option>
                <option>
                  Booked
                </option>

                <option>
                  Sold
                </option>

              </select></label>


            <label className="rd-filter-field">Facing <select value={facingFilter} onChange={e=>setFacingFilter(e.target.value)}><option value="">All Facings</option>{facings.map(f=><option key={f}>{f}</option>)}</select></label>
            <label className="rd-filter-field">Sort By <select value={sortBy} onChange={e=>setSortBy(e.target.value)}><option value="number">Plot number</option><option value="size">Size: low to high</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
            <button type="button" disabled={loading || !selectedVentureId} onClick={refreshCurrentVenture}><RefreshCw size={15}/> Refresh</button>
            <button type="button" onClick={clearFilters}><FilterX size={15}/> Clear Filters</button>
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
                    selectedPlotObjects.length ===
                    0
                  }
                  onClick={() => {
                    setBookingReservation(null);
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
                visiblePlots.map(
                  (plot) => (
                    <PlotCard
                      key={
                        plot.id
                      }

                      plot={plot}
                      reservation={reservationMap.get(String(plot.id))}
                      onReserve={p => setReservationTarget({plot:p,reservation:null})}
                      onManageReservation={(p,r) => setReservationTarget({plot:p,reservation:r})}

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
                        setBookingReservation(null);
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
                          showPopup("error", 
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

          {!loading && filteredPlots.length > 0 && (
            <div className="rd-plot-pagination">
              <span>Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredPlots.length)} of {filteredPlots.length} plots</span>
              <div>
                <button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>‹ Previous</button>
                <span>Page {currentPage} of {pageCount}</span>
                <button disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next ›</button>
              </div>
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

          {showEditModal && selectedPlot && (
            <EditPlotModal
              plot={selectedPlot}
              onClose={() => {
                setShowEditModal(false);
                setSelectedPlot(null);
              }}
              onSuccess={(type) => {
                setShowEditModal(false);
                setSelectedPlot(null);
                showPopup(type, {
                  title: type === "delete" ? "Plot Deleted Successfully!" : "Plot Updated Successfully!",
                  message: type === "delete" ? "The plot has been deleted successfully." : "The plot details have been updated successfully."
                });
                refreshCurrentVenture();
              }}
            />
          )}

          {/* ==================================================
              BOOK PLOT MODAL
          ================================================== */}

          {reservationTarget && <PlotReservationModal
            key={reservationTarget.reservation?.id || reservationTarget.plot.id}
            plot={reservationTarget.plot}
            reservation={reservationTarget.reservation}
            onClose={() => setReservationTarget(null)}
            onChanged={reservationChanged}
            onConvert={convertReservation}
          />}
          {showBookingModal && (
            <BookPlotModal
              reservation={bookingReservation}
              plot={
                selectedPlot
              }

              selectedPlots={
                selectedPlotObjects
              }

              onClose={() => {
                setBookingReservation(null);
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