import { appState } from "./app.js";
import { formatCurrency, escapeHtml } from "./utils.js";

let activePeriod = "weekly";
let perfChart = null;
let currentFilteredRecords = [];

export function initReportsModule() {
  bindReportEvents();
  refreshReports();
}

export function refreshReports() {
  const operatorFilterEl = document.getElementById("report-operator-filter");
  const operatorFilter = operatorFilterEl ? operatorFilterEl.value : "ALL";
  const now = new Date();

  // Compute start date for Weekly (last 7 days), Monthly (current month), Yearly (current year)
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - 6);
  const weekStartStr = startOfWeek.toISOString().split("T")[0];
  const currentMonthStr = now.toISOString().slice(0, 7);
  const currentYearStr = String(now.getFullYear());

  currentFilteredRecords = appState.customers.filter((c) => {
    if (!c || !c.whenApplied) return false;
    if (appState.isAdmin && operatorFilter !== "ALL" && c.operatorUid !== operatorFilter) {
      return false;
    }
    if (activePeriod === "weekly") return c.whenApplied >= weekStartStr;
    if (activePeriod === "monthly") return (c.appliedMonth || c.whenApplied.slice(0, 7)) === currentMonthStr;
    if (activePeriod === "yearly") return (c.appliedYear || c.whenApplied.slice(0, 4)) === currentYearStr;
    return true;
  });

  // Update KPI Cards
  const totalCount = currentFilteredRecords.length;
  const totalBilled = currentFilteredRecords.reduce((sum, r) => sum + Number(r.totalFee || 0), 0);
  const totalCollected = currentFilteredRecords.reduce((sum, r) => sum + Number(r.amountPaid || 0), 0);
  const totalBalance = currentFilteredRecords.reduce((sum, r) => sum + Number(r.balanceDue || 0), 0);

  document.getElementById("kpi-count").textContent = totalCount;
  document.getElementById("kpi-billed").textContent = formatCurrency(totalBilled);
  document.getElementById("kpi-collected").textContent = formatCurrency(totalCollected);
  document.getElementById("kpi-balance").textContent = formatCurrency(totalBalance);

  renderServiceBreakdown(currentFilteredRecords);
  renderTrendChart(currentFilteredRecords);
}

function renderServiceBreakdown(records) {
  const map = {};
  records.forEach((r) => {
    const key = r.whatApplied || "Other";
    if (!map[key]) map[key] = { count: 0, collected: 0, due: 0 };
    map[key].count += 1;
    map[key].collected += Number(r.amountPaid || 0);
    map[key].due += Number(r.balanceDue || 0);
  });

  const tbody = document.getElementById("service-breakdown-tbody");
  const rows = Object.entries(map).sort((a, b) => b[1].count - a[1].count);

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="4" class="muted text-center">No data in selected period</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map(
      ([srv, stats]) => `
      <tr>
        <td><strong>${escapeHtml(srv)}</strong></td>
        <td>${stats.count}</td>
        <td style="color:var(--success);font-weight:600;">${formatCurrency(stats.collected)}</td>
        <td style="color:${stats.due > 0 ? "var(--danger)" : "inherit"};">${formatCurrency(stats.due)}</td>
      </tr>`
    )
    .join("");
}

function renderTrendChart(records) {
  const ctx = document.getElementById("performance-chart");
  if (!ctx) return;

  if (typeof Chart === "undefined") {
    console.warn("Chart.js is not loaded yet; skipping chart render.");
    return;
  }

  const grouped = {};
  records.forEach((r) => {
    const bucket = activePeriod === "yearly" ? r.whenApplied.slice(0, 7) : r.whenApplied;
    if (!grouped[bucket]) grouped[bucket] = { apps: 0, collected: 0 };
    grouped[bucket].apps += 1;
    grouped[bucket].collected += Number(r.amountPaid || 0);
  });

  const labels = Object.keys(grouped).sort();
  const appCounts = labels.map((k) => grouped[k].apps);
  const collectedData = labels.map((k) => grouped[k].collected);

  if (perfChart) perfChart.destroy();

  perfChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Collected (₹)",
          data: collectedData,
          backgroundColor: "#1a66e5",
          borderRadius: 6,
          yAxisID: "y"
        },
        {
          label: "Applications",
          data: appCounts,
          type: "line",
          borderColor: "#169c46",
          backgroundColor: "#169c46",
          tension: 0.3,
          yAxisID: "y1"
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, position: "left" },
        y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false } }
      }
    }
  });
}

function exportCurrentReportCSV() {
  const headers = ["Date", "Customer Name", "Phone", "Father Name", "Address", "Service", "Total Fee", "Paid", "Balance", "Operator"];
  const lines = [headers.join(",")];

  currentFilteredRecords.forEach((r) => {
    const row = [
      r.whenApplied,
      `"${(r.customerName || "").replace(/"/g, '""')}"`,
      r.phone,
      `"${(r.fatherName || "").replace(/"/g, '""')}"`,
      `"${(r.address || "").replace(/"/g, '""')}"`,
      `"${(r.whatApplied || "").replace(/"/g, '""')}"`,
      r.totalFee,
      r.amountPaid,
      r.balanceDue,
      `"${(r.operatorName || "").replace(/"/g, '""')}"`
    ];
    lines.push(row.join(","));
  });

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `CSC_Report_${activePeriod}_${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
}

let repEventsBound = false;
function bindReportEvents() {
  if (repEventsBound) return;
  repEventsBound = true;

  document.querySelectorAll(".period-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".period-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activePeriod = btn.dataset.period;
      refreshReports();
    });
  });

  document.getElementById("report-operator-filter").addEventListener("change", refreshReports);
  document.getElementById("export-report-csv").addEventListener("click", exportCurrentReportCSV);
}
