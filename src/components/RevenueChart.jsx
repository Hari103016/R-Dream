
import { useEffect, useMemo, useState } from "react";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from "chart.js";

import { Bar } from "react-chartjs-2";

import { IndianRupee } from "lucide-react";

import { supabase } from "../services/supabase";

import "./RevenueChart.css";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend
);

/* =========================================
   REVENUE CHART COMPONENT
========================================= */

export default function RevenueChart({
  ventureId = "all",
  customerIds = [],
  ventureLabel = "All ventures",
} = {}) {

  const currentYear = new Date().getFullYear();

  const [year, setYear] = useState(currentYear);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  /* =========================================
     FETCH VENTURE PAYMENTS
  ========================================= */

  useEffect(() => {

    let active = true;

    async function loadRevenue() {

      setLoading(true);
      setError("");

      try {

        let query = supabase
          .from("payments")
          .select("amount,payment_date")
          .order("payment_date", {
            ascending: true,
          });

        /* No customers in selected venture */

        if (
          ventureId !== "all" &&
          !customerIds.length
        ) {

          if (active) {
            setPayments([]);
          }

          return;
        }

        /* Filter payments by selected venture */

        if (ventureId !== "all") {

          query = query.in(
            "customer_id",
            customerIds
          );

        }

        const { data, error } = await query;

        if (error) throw error;

        if (active) {
          setPayments(data || []);
        }

      } catch (error) {

        console.error(
          "Revenue Chart Error:",
          error
        );

        if (active) {
          setError(error.message);
        }

      } finally {

        if (active) {
          setLoading(false);
        }

      }

    }

    loadRevenue();

    return () => {
      active = false;
    };

  }, [
    ventureId,
    JSON.stringify(customerIds),
  ]);

  /* =========================================
     AVAILABLE YEARS
  ========================================= */

  const years = useMemo(() => {

    return [
      ...new Set([
        currentYear,

        ...payments
          .map((payment) =>
            Number(
              String(
                payment.payment_date || ""
              ).slice(0, 4)
            )
          )
          .filter((y) => y > 1900),
      ]),
    ].sort((a, b) => b - a);

  }, [payments, currentYear]);

  /* Reset unavailable year */

  useEffect(() => {

    if (!years.includes(year)) {
      setYear(currentYear);
    }

  }, [years, year, currentYear]);

  /* =========================================
     MONTHLY COLLECTION CALCULATIONS
  ========================================= */

  const monthlyRevenue = useMemo(() => {

    const values = new Array(12).fill(0);

    payments.forEach((payment) => {

      const [paymentYear, paymentMonth] =
        String(payment.payment_date || "")
          .split("-")
          .map(Number);

      if (
        paymentYear === year &&
        paymentMonth >= 1 &&
        paymentMonth <= 12
      ) {

        values[paymentMonth - 1] +=
          Number(payment.amount) || 0;

      }

    });

    return values;

  }, [payments, year]);

  /* =========================================
     CHART DATA
  ========================================= */

  const chartData = {

    labels: [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ],

    datasets: [

      {
        label: "Collected Amount",

        data: monthlyRevenue,

        backgroundColor: "#3186ff",

        hoverBackgroundColor: "#60a5fa",

        borderRadius: 5,

        borderSkipped: false,

        maxBarThickness: 24,

        categoryPercentage: 0.8,

        barPercentage: 0.75,
      },

    ],

  };

  /* =========================================
     CHART OPTIONS
  ========================================= */

  const chartOptions = {

    responsive: true,

    maintainAspectRatio: false,

    interaction: {
      mode: "index",
      intersect: false,
    },

    plugins: {

      legend: {
        display: false,
      },

      tooltip: {

        backgroundColor: "#111827",

        borderColor: "#3478f6",

        borderWidth: 1,

        padding: 10,

        titleColor: "#ffffff",

        bodyColor: "#dbeafe",

        displayColors: false,

        callbacks: {

          label(context) {

            return (
              "Collected: ₹" +
              Number(
                context.raw
              ).toLocaleString("en-IN")
            );

          },

        },

      },

    },

    scales: {

      x: {

        grid: {
          display: false,
        },

        ticks: {

          color: "#a9bdd8",

          font: {
            size: 10,
          },

          maxRotation: 0,

          minRotation: 0,

          autoSkip: true,

          maxTicksLimit: 12,

        },

      },

      y: {

        beginAtZero: true,

        grid: {
          color: "#203653",
        },

        ticks: {

          color: "#a9bdd8",

          maxTicksLimit: 5,

          font: {
            size: 10,
          },

          callback(value) {

            const amount = Number(value);

            if (amount >= 100000) {

              return (
                "₹" +
                (amount / 100000).toFixed(1) +
                "L"
              );

            }

            if (amount >= 1000) {

              return (
                "₹" +
                (amount / 1000).toFixed(0) +
                "K"
              );

            }

            return "₹" + amount;

          },

        },

      },

    },

  };

  /* =========================================
     COMPONENT UI
  ========================================= */

  return (

    <section className="rd-panel rd-revenue">

      {/* HEADER */}

      <h2>

        <IndianRupee size={19} />

        Revenue Collection Trend

        <select
          aria-label="Revenue year"
          value={year}
          onChange={(event) =>
            setYear(Number(event.target.value))
          }
        >

          {years.map((item) => (

            <option
              key={item}
              value={item}
            >
              {item}
            </option>

          ))}

        </select>

      </h2>

      {/* SELECTED VENTURE */}

      <p className="rd-chart-caption">

        {ventureLabel} · Collected payments

      </p>

      {/* CHART */}

      <div className="rd-chart-box">

        {loading ? (

          <div className="chart-loading">

            Loading revenue...

          </div>

        ) : error ? (

          <div
            className="chart-loading"
            role="alert"
          >

            Unable to load revenue: {error}

          </div>

        ) : (

          <Bar
            data={chartData}
            options={chartOptions}
          />

        )}

      </div>

    </section>

  );

}
