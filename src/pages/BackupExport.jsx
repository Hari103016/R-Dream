import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Archive,
  BellRing,
  Building2,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  FileSpreadsheet,
  HardDriveDownload,
  Loader2,
  MapPinned,
  RefreshCw,
  ShieldCheck,
  Table2,
  Users,
  X,
} from "lucide-react";

import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

import { supabase } from "../services/supabase";

import "./BackupExport.css";


/* =========================================================
   EXPORT DATASETS
   ========================================================= */

const DATASETS = [
  {
    key: "customers",
    table: "customers",
    title: "Customers",
    description: "Customer and booking records",
    icon: Users,
    tone: "blue",
  },
  {
    key: "plots",
    table: "plots",
    title: "Plots",
    description: "Plot inventory and pricing",
    icon: MapPinned,
    tone: "green",
  },
  {
    key: "payments",
    table: "payments",
    title: "Payments",
    description: "Customer payment records",
    icon: CreditCard,
    tone: "purple",
  },
  {
    key: "registrations",
    table: null,
    title: "Registrations",
    description: "Registration status records",
    icon: ShieldCheck,
    tone: "cyan",
  },
  {
    key: "site_visits",
    table: "site_visits",
    title: "Site Visits",
    description: "Customer site visit records",
    icon: CalendarDays,
    tone: "orange",
  },
  {
    key: "follow_ups",
    table: "follow_ups",
    title: "Follow-ups",
    description: "Customer follow-up records",
    icon: BellRing,
    tone: "pink",
  },
  {
    key: "ventures",
    table: "ventures",
    title: "Ventures",
    description: "Venture and phase records",
    icon: Building2,
    tone: "teal",
  },
];


/* =========================================================
   CONSTANTS
   ========================================================= */

const PAGE_SIZE = 1000;

const EXCEL_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";


/* =========================================================
   HELPERS
   ========================================================= */

function safeValue(value) {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  return value;
}


function normalizeRows(rows) {
  return (rows || []).map((row) => {
    const output = {};

    Object.keys(row || {}).forEach((key) => {
      output[key] = safeValue(row[key]);
    });

    return output;
  });
}


function getColumnWidths(rows) {
  if (!rows.length) {
    return [];
  }

  const keys = Object.keys(rows[0]);

  return keys.map((key) => {
    let maxLength = key.length;

    rows.slice(0, 500).forEach((row) => {
      const value = String(row[key] ?? "");

      if (value.length > maxLength) {
        maxLength = value.length;
      }
    });

    return {
      wch: Math.min(Math.max(maxLength + 2, 12), 38),
    };
  });
}


function createWorksheet(rows) {
  const safeRows = normalizeRows(rows);

  if (safeRows.length === 0) {
    const worksheet = XLSX.utils.json_to_sheet([
      {
        Message: "No records found",
      },
    ]);

    worksheet["!cols"] = [
      {
        wch: 30,
      },
    ];

    return worksheet;
  }

  const worksheet = XLSX.utils.json_to_sheet(safeRows);

  worksheet["!cols"] = getColumnWidths(safeRows);

  return worksheet;
}


function createWorkbook(sheets) {
  const workbook = XLSX.utils.book_new();

  Object.entries(sheets).forEach(([sheetName, rows]) => {
    const worksheet = createWorksheet(rows);

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      sheetName.slice(0, 31)
    );
  });

  workbook.Props = {
    Title: "R Dream Infra Developers - CRM Backup",
    Subject: "CRM Data Backup and Export",
    Author: "R Dream Infra Developers",
    Company: "R Dream Infra Developers",
    Category: "Real Estate CRM",
    Keywords:
      "R Dream, Customers, Plots, Payments, Registration, Site Visits, Follow-ups",
  };

  return workbook;
}


function downloadWorkbook(workbook, filename) {
  const buffer = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
    cellStyles: true,
  });

  const blob = new Blob([buffer], {
    type: EXCEL_MIME,
  });

  saveAs(blob, filename);
}


function getFileDate() {
  return new Date()
    .toLocaleDateString("en-IN")
    .replace(/\//g, "-");
}


/* =========================================================
   COMPONENT
   ========================================================= */

function BackupExport() {
  const navigate = useNavigate();

  const [loadingKey, setLoadingKey] = useState("");
  const [backupLoading, setBackupLoading] = useState(false);

  const [notice, setNotice] = useState({
    open: false,
    type: "success",
    title: "",
    message: "",
  });


  /* =======================================================
     NOTICE
     ======================================================= */

  function showNotice(type, title, message) {
    setNotice({
      open: true,
      type,
      title,
      message,
    });
  }


  function closeNotice() {
    setNotice((previous) => ({
      ...previous,
      open: false,
    }));
  }


  /* =======================================================
     FETCH ALL ROWS
     
     Supabase can return a maximum number of rows per request.
     This function reads the table in pages of 1000 records.
     ======================================================= */

  async function fetchAllRows(tableName) {
    let allRows = [];
    let from = 0;

    while (true) {
      const to = from + PAGE_SIZE - 1;

      const {
        data,
        error,
      } = await supabase
        .from(tableName)
        .select("*")
        .range(from, to);

      if (error) {
        throw error;
      }

      const page = Array.isArray(data) ? data : [];

      allRows = [
        ...allRows,
        ...page,
      ];

      if (page.length < PAGE_SIZE) {
        break;
      }

      from += PAGE_SIZE;
    }

    return allRows;
  }


  /* =======================================================
     REGISTRATION DATA
     
     Registration is intentionally derived from customers.
     It does NOT use payment completion to mark registration.
     ======================================================= */

  async function fetchRegistrationRows() {
    const customers = await fetchAllRows("customers");

    return customers.map((customer, index) => ({
      "S.No": index + 1,

      "Customer ID":
        customer?.id ?? "",

      "Customer Name":
        customer?.name ?? "",

      Mobile:
        customer?.mobile ?? "",

      "Plot No":
        customer?.plot_no ?? "",

      "Plot Size":
        customer?.plot_size ?? "",

      Facing:
        customer?.facing ?? "",

      "Booking Date":
        customer?.booking_date ?? "",

      Status:
        customer?.status ?? "",

      "Registration Status":
        customer?.registration_status || "Pending",

      "Total Amount":
        customer?.total_amount ?? 0,

      "Amount Paid":
        customer?.amount_paid ?? 0,

      Balance:
        customer?.balance ?? 0,

      "Venture ID":
        customer?.venture_id ?? "",
    }));
  }


  /* =======================================================
     LOAD DATASET
     ======================================================= */

  async function loadDataset(dataset) {
    if (dataset.key === "registrations") {
      return fetchRegistrationRows();
    }

    return fetchAllRows(dataset.table);
  }


  /* =======================================================
     EXPORT ONE DATASET
     ======================================================= */

  async function exportDataset(dataset) {
    if (loadingKey || backupLoading) {
      return;
    }

    setLoadingKey(dataset.key);

    try {
      const rows = await loadDataset(dataset);

      const workbook = createWorkbook({
        [dataset.title]: rows,
      });

      const filename =
        `R_Dream_${dataset.title.replace(
          /\s+/g,
          "_"
        )}_${getFileDate()}.xlsx`;

      downloadWorkbook(
        workbook,
        filename
      );

      showNotice(
        "success",
        `${dataset.title} Exported`,
        `${rows.length.toLocaleString(
          "en-IN"
        )} record(s) were exported successfully.`
      );
    } catch (error) {
      console.error(
        `Export ${dataset.title} error:`,
        error
      );

      showNotice(
        "error",
        "Export Failed",
        error?.message ||
          `Unable to export ${dataset.title}.`
      );
    } finally {
      setLoadingKey("");
    }
  }


  /* =======================================================
     COMPLETE CRM BACKUP
     ======================================================= */

  async function exportFullBackup() {
    if (backupLoading || loadingKey) {
      return;
    }

    setBackupLoading(true);

    const sheets = {};

    const failed = [];

    try {
      for (const dataset of DATASETS) {
        try {
          const rows = await loadDataset(dataset);

          sheets[dataset.title] = rows;
        } catch (error) {
          console.error(
            `Backup ${dataset.title} error:`,
            error
          );

          failed.push(
            `${dataset.title}: ${
              error?.message || "Unable to read data"
            }`
          );
        }
      }

      const sheetCount =
        Object.keys(sheets).length;

      if (sheetCount === 0) {
        throw new Error(
          "No CRM data could be exported."
        );
      }

      const workbook = createWorkbook(
        sheets
      );

      const filename =
        `R_Dream_CRM_Backup_${getFileDate()}.xlsx`;

      downloadWorkbook(
        workbook,
        filename
      );

      if (failed.length > 0) {
        showNotice(
          "warning",
          "Backup Downloaded With Warnings",
          `The backup was created with ${sheetCount} sheet(s). ${
            failed.length
          } dataset(s) could not be exported: ${failed.join(
            " | "
          )}`
        );
      } else {
        showNotice(
          "success",
          "CRM Backup Completed",
          `Your R Dream CRM backup contains ${sheetCount} data sheet(s) and has been downloaded successfully.`
        );
      }
    } catch (error) {
      console.error(
        "Full CRM backup error:",
        error
      );

      showNotice(
        "error",
        "Backup Failed",
        error?.message ||
          "Unable to create the CRM backup."
      );
    } finally {
      setBackupLoading(false);
    }
  }


  /* =======================================================
     TOTAL DATASETS
     ======================================================= */

  const datasetCount = useMemo(
    () => DATASETS.length,
    []
  );


  /* =======================================================
     UI
     ======================================================= */

  return (
    <div className="backup-page">

      {/* ===================================================
          BACK
      =================================================== */}

      <button
        type="button"
        className="backup-back-button"
        onClick={() => navigate(-1)}
      >
        <ArrowLeft size={17} />
        Back
      </button>


      {/* ===================================================
          HERO
      =================================================== */}

      <section className="backup-hero">

        <div className="backup-hero-content">

          <div className="backup-kicker">
            R DREAM INFRA DEVELOPERS
          </div>

          <h1>
            Backup & Export
          </h1>

          <p>
            Safely export your CRM records and
            keep an offline copy of your
            business data.
          </p>

          <div className="backup-hero-meta">

            <span>
              <ShieldCheck size={15} />
              CRM data protection
            </span>

            <span className="backup-meta-divider" />

            <span>
              {datasetCount} export categories
            </span>

          </div>

        </div>


        <div className="backup-hero-icon">

          <HardDriveDownload
            size={38}
            strokeWidth={1.6}
          />

        </div>

      </section>


      {/* ===================================================
          FULL BACKUP
      =================================================== */}

      <section className="backup-full-card">

        <div className="backup-full-icon">
          <Archive size={27} />
        </div>

        <div className="backup-full-content">

          <div className="backup-full-label">
            COMPLETE CRM BACKUP
          </div>

          <h2>
            Download Full CRM Backup
          </h2>

          <p>
            Creates one Excel workbook containing
            Customers, Plots, Payments, Registrations,
            Site Visits, Follow-ups and Ventures.
          </p>

          <div className="backup-full-note">
            <ShieldCheck size={14} />
            Read-only export — your Supabase data
            is not modified.
          </div>

        </div>

        <button
          type="button"
          className="backup-main-button"
          onClick={exportFullBackup}
          disabled={backupLoading || Boolean(loadingKey)}
        >

          {backupLoading ? (
            <>
              <Loader2
                size={18}
                className="backup-spin"
              />
              Creating Backup...
            </>
          ) : (
            <>
              <Download size={18} />
              Download Full Backup
            </>
          )}

        </button>

      </section>


      {/* ===================================================
          EXPORT GRID
      =================================================== */}

      <section className="backup-section">

        <div className="backup-section-header">

          <div>
            <div className="backup-section-kicker">
              DATA EXPORT
            </div>

            <h2>
              Export Individual Records
            </h2>

            <p>
              Download only the information you
              need.
            </p>
          </div>

          <div className="backup-section-badge">
            <FileSpreadsheet size={16} />
            Excel
          </div>

        </div>


        <div className="backup-grid">

          {DATASETS.map((dataset) => {

            const Icon = dataset.icon;

            const isLoading =
              loadingKey === dataset.key;

            return (
              <div
                className="backup-data-card"
                key={dataset.key}
              >

                <div className="backup-card-top">

                  <div
                    className={`backup-data-icon ${dataset.tone}`}
                  >
                    <Icon size={21} />
                  </div>

                  <span className="backup-card-format">
                    XLSX
                  </span>

                </div>


                <h3>
                  {dataset.title}
                </h3>

                <p>
                  {dataset.description}
                </p>


                <div className="backup-card-footer">

                  <div className="backup-card-table">
                    <Table2 size={14} />
                    CRM data
                  </div>

                  <button
                    type="button"
                    className="backup-export-button"
                    onClick={() =>
                      exportDataset(dataset)
                    }
                    disabled={
                      isLoading ||
                      backupLoading
                    }
                  >

                    {isLoading ? (
                      <Loader2
                        size={16}
                        className="backup-spin"
                      />
                    ) : (
                      <Download size={16} />
                    )}

                    {isLoading
                      ? "Exporting..."
                      : "Export"}

                  </button>

                </div>

              </div>
            );

          })}

        </div>

      </section>


      {/* ===================================================
          INFORMATION
      =================================================== */}

      <section className="backup-info-grid">

        <div className="backup-info-card">

          <div className="backup-info-icon blue">
            <Database size={19} />
          </div>

          <div>
            <h3>
              Supabase Data
            </h3>

            <p>
              Exports are generated directly
              from your current CRM data.
            </p>
          </div>

        </div>


        <div className="backup-info-card">

          <div className="backup-info-icon green">
            <ShieldCheck size={19} />
          </div>

          <div>
            <h3>
              Read Only
            </h3>

            <p>
              Exporting does not update,
              delete or modify CRM records.
            </p>
          </div>

        </div>


        <div className="backup-info-card">

          <div className="backup-info-icon purple">
            <FileSpreadsheet size={19} />
          </div>

          <div>
            <h3>
              Excel Format
            </h3>

            <p>
              Files open directly in Microsoft
              Excel or compatible spreadsheet apps.
            </p>
          </div>

        </div>

      </section>


      {/* ===================================================
          NOTICE
      =================================================== */}

      {notice.open && (
        <div
          className="backup-notice-overlay"
          onMouseDown={closeNotice}
        >

          <div
            className={`backup-notice ${notice.type}`}
            onMouseDown={(event) =>
              event.stopPropagation()
            }
          >

            <button
              type="button"
              className="backup-notice-close"
              onClick={closeNotice}
            >
              <X size={17} />
            </button>


            <div className="backup-notice-icon">

              {notice.type === "success" && (
                <CheckCircle2 size={28} />
              )}

              {notice.type === "warning" && (
                <RefreshCw size={28} />
              )}

              {notice.type === "error" && (
                <X size={28} />
              )}

            </div>


            <div className="backup-notice-label">
              {notice.type === "success"
                ? "R DREAM CRM"
                : notice.type === "warning"
                ? "BACKUP WARNING"
                : "EXPORT ERROR"}
            </div>

            <h3>
              {notice.title}
            </h3>

            <p>
              {notice.message}
            </p>


            <button
              type="button"
              className="backup-notice-button"
              onClick={closeNotice}
            >
              Continue
            </button>

          </div>

        </div>
      )}

    </div>
  );
}


export default BackupExport;