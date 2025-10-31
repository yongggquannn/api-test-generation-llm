let testReport = {};
let llmRadarChart = null;
let modelCompareChart = null;

// -------------------------
// --- Load Dashboard Data ---
// -------------------------
async function loadDashboard() {
  try {
    const response = await fetch('./testreport.json');
    testReport = await response.json();
    renderDashboard(testReport);
  } catch (err) {
    console.error('Error loading test report:', err);
    alert('Failed to load test report. Make sure you are running a local server.');
  }
}

// -------------------------
// --- Render Full Dashboard ---
// -------------------------
function renderDashboard(report) {
  const categories = Object.keys(report);

  // --- Compute Totals for Overview ---
  let totalPassed = 0, totalFailed = 0, totalSkipped = 0, totalTests = 0;
  const passedCounts = [], failedCounts = [], skippedCounts = [];

  categories.forEach(cat => {
    let catPassed = 0, catFailed = 0, catSkipped = 0;

    Object.values(report[cat]).forEach(subcat => {
      catPassed += subcat.passed;
      catFailed += subcat.failed;
      catSkipped += subcat.skipped;

      totalPassed += subcat.passed;
      totalFailed += subcat.failed;
      totalSkipped += subcat.skipped;
      totalTests += subcat.passed + subcat.failed + subcat.skipped;
    });

    passedCounts.push(catPassed);
    failedCounts.push(catFailed);
    skippedCounts.push(catSkipped);
  });

  // --- Update Overview Cards ---
  const accuracy = totalTests > 0 ? ((totalPassed / totalTests) * 100).toFixed(2) : 0;
  document.getElementById("accuracyVal").innerText = accuracy + "%";
  document.getElementById("passVal").innerText = totalPassed;
  document.getElementById("failVal").innerText = totalFailed;
  document.getElementById("skipVal").innerText = totalSkipped;
  document.getElementById("coverageVal").innerText = totalTests;

  const perfScore = ((accuracy * 0.7) + ((totalTests > 0 ? (totalPassed / totalTests * 100) : 0) * 0.3)).toFixed(1);
  document.getElementById("perfScore").innerText = perfScore + "%";

  renderOverviewChart(categories, passedCounts, failedCounts, skippedCounts);

  // --- Populate Filters ---
  const categoryFilter = document.getElementById("categoryFilter");
  categoryFilter.innerHTML = '<option value="All">All</option>';
  categories.forEach(cat => {
    const option = document.createElement("option");
    option.value = cat;
    option.innerText = cat;
    categoryFilter.appendChild(option);
  });

  applyFilters(report);

  // --- LLM and Multi-Model Charts ---
  setupLLMEvaluation(report);
  renderModelComparison(report);

  // --- Filter Event Listeners ---
  document.getElementById("categoryFilter").addEventListener("change", () => applyFilters(report));
  document.getElementById("statusFilter").addEventListener("change", () => applyFilters(report));
  document.getElementById("resetFilter").addEventListener("click", () => {
    document.getElementById("categoryFilter").value = "All";
    document.getElementById("statusFilter").value = "All";
    applyFilters(report);
  });
  renderErrorInsights(report);
}

// -------------------------
// --- Overview Chart ---
// -------------------------
function renderOverviewChart(categories, passed, failed, skipped) {
  const ctx = document.getElementById("testChart").getContext("2d");
  new Chart(ctx, {
    type: "bar",
    data: {
      labels: categories,
      datasets: [
        { label: "Passed", data: passed, backgroundColor: "green" },
        { label: "Failed", data: failed, backgroundColor: "red" },
        { label: "Skipped", data: skipped, backgroundColor: "orange" }
      ]
    },
    options: { responsive: true, plugins: { legend: { position: "top" } } }
  });
}

// -------------------------
// --- Filters & Table ---
// -------------------------
function applyFilters(report) {
  const categoryFilter = document.getElementById("categoryFilter").value;
  const statusFilter = document.getElementById("statusFilter").value;
  const table = document.getElementById("testTable");
  const shownCount = document.getElementById("shownCount");
  table.innerHTML = "";

  let filteredTests = [];

  Object.entries(report).forEach(([cat, subcats]) => {
    if (categoryFilter !== "All" && cat !== categoryFilter) return;
    Object.entries(subcats).forEach(([subcat, details]) => {
      details.tests.forEach(test => {
        if (statusFilter !== "All" && test.status !== statusFilter) return;
        filteredTests.push({ ...test, category: cat, subcategory: subcat });

        const row = document.createElement("tr");
        row.innerHTML = `
          <td>${cat}</td>
          <td>${subcat}</td>
          <td>${test.title}</td>
          <td style="color:${test.status === "passed" ? "green" : test.status === "failed" ? "red" : "gray"}">
            ${test.status}
          </td>
          <td>
            <button class="view-btn" data-test-id="${test.id || test.title}">View</button>
          </td>
        `;
        table.appendChild(row);
      });
    });
  });

  shownCount.textContent = filteredTests.length;

  document.querySelectorAll(".view-btn").forEach(btn => {
    btn.addEventListener("click", e => {
      const testId = e.target.getAttribute("data-test-id");
      const test = filteredTests.find(t => (t.id || t.title) === testId);
      showSummaryPanel(test);
    });
  });

  updateSummaryCards(filteredTests);

}

function showSummaryPanel(test) {
  const panel = document.getElementById("summaryModal");
  const details = document.getElementById("summaryDetails");
  const title = document.getElementById("modalTitle");
  const closeBtn = document.getElementById("closeModal");

  title.textContent = test.title;
  details.innerHTML = `
    <p><b>Status:</b> <span style="color:${test.status === "passed" ? "green" : test.status === "failed" ? "red" : "gray"}">${test.status}</span></p>
    <p><b>Category:</b> ${test.category}</p>
    <p><b>Subcategory:</b> ${test.subcategory}</p>
    <p><b>Description:</b> ${test.description || "No additional details provided."}</p>
  `;

  panel.style.display = "block";
  closeBtn.onclick = () => (panel.style.display = "none");
}



function updateSummaryCards(filteredTests) {
  let passed = 0, failed = 0, skipped = 0;
  filteredTests.forEach(test => {
    if (test.status === "passed") passed++;
    else if (test.status === "failed") failed++;
    else skipped++;
  });
  document.getElementById("totalPassed").innerText = passed;
  document.getElementById("totalFailed").innerText = failed;
  document.getElementById("totalSkipped").innerText = skipped;
}

// -------------------------
// --- LLM Evaluation ---
// -------------------------
function setupLLMEvaluation(report) {
  const llmCtx = document.getElementById("llmRadarChart").getContext("2d");
  const modelSelector = document.getElementById("llmModelSelect");
  const viewToggle = document.getElementById("llmViewToggle");

  // --- Example: Extract models dynamically if available in JSON ---
  const llmEvalData = report.LLM_Evaluation || {
    "Model A": [85, 90, 88, 80, 84, 87],
    "Model B": [78, 85, 90, 83, 82, 79],
    "Model C": [88, 92, 86, 85, 89, 90]
  };
  const metrics = ["Helpfulness", "Alignment", "Safety", "Factual Accuracy", "Robustness", "Completeness"];
  const modelColors = {
    "Model A": { bg: "rgba(33, 150, 243, 0.2)", border: "rgba(33, 150, 243, 1)" },
    "Model B": { bg: "rgba(76, 175, 80, 0.2)", border: "rgba(76, 175, 80, 1)" },
    "Model C": { bg: "rgba(255, 99, 132, 0.2)", border: "rgba(255, 99, 132, 1)" }
  };

  modelSelector.innerHTML = Object.keys(llmEvalData).map(m => `<option value="${m}">${m}</option>`).join("");
  llmRadarChart = createRadarChart(llmCtx, metrics, "Model A", llmEvalData["Model A"], modelColors["Model A"]);

  modelSelector.addEventListener("change", () => {
    if (!viewToggle.checked) {
      const selected = modelSelector.value;
      updateRadarChartMulti(llmRadarChart, metrics, [{
        label: selected,
        data: llmEvalData[selected],
        backgroundColor: modelColors[selected].bg,
        borderColor: modelColors[selected].border,
        borderWidth: 2,
        fill: true
      }]);
    }
  });

  viewToggle.addEventListener("change", (e) => {
    if (e.target.checked) {
      const datasets = Object.entries(llmEvalData).map(([model, values]) => ({
        label: model,
        data: values,
        fill: true,
        backgroundColor: modelColors[model]?.bg || "rgba(0,0,0,0.1)",
        borderColor: modelColors[model]?.border || "rgba(0,0,0,0.5)",
        borderWidth: 2
      }));
      updateRadarChartMulti(llmRadarChart, metrics, datasets);
    } else {
      const selected = modelSelector.value;
      updateRadarChartMulti(llmRadarChart, metrics, [{
        label: selected,
        data: llmEvalData[selected],
        backgroundColor: modelColors[selected].bg,
        borderColor: modelColors[selected].border,
        borderWidth: 2,
        fill: true
      }]);
    }
  });
}

function createRadarChart(ctx, labels, label, data, colors) {
  return new Chart(ctx, {
    type: "radar",
    data: { labels, datasets: [{ label, data, backgroundColor: colors.bg, borderColor: colors.border, borderWidth: 2, fill: true }] },
    options: { responsive: true, scales: { r: { suggestedMin: 0, suggestedMax: 100 } }, plugins: { legend: { position: "top" } } }
  });
}

function updateRadarChartMulti(chart, labels, datasets) {
  chart.data.labels = labels;
  chart.data.datasets = datasets;
  chart.update();
}

// -------------------------
// --- Model Comparison ---
// -------------------------
function renderModelComparison(report) {
  const ctx = document.getElementById("modelCompareChart").getContext("2d");

  // Example: Dynamically extract models & metrics if provided
  const models = report.Model_Comparison?.models || ["Model A", "Model B", "Model C"];
  const scores = report.Model_Comparison?.scores || [78, 82, 75];
  const accuracies = report.Model_Comparison?.accuracies || [91, 88, 84];

  modelCompareChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: models,
      datasets: [
        { label: "Performance Score", data: scores, backgroundColor: "#2196F3" },
        { label: "Accuracy (%)", data: accuracies, backgroundColor: "#4CAF50" }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: true, position: "top" } },
      scales: { y: { beginAtZero: true, max: 100 } }
    }
  });
}

// -------------------------
// --- Error Insights ---
// -------------------------
function renderErrorInsights(report) {
  const totalPassed = Object.values(report).flatMap(cat =>
    Object.values(cat).flatMap(sub => sub.tests.filter(t => t.status === 'passed'))
  ).length;
  const totalFailed = Object.values(report).flatMap(cat =>
    Object.values(cat).flatMap(sub => sub.tests.filter(t => t.status === 'failed'))
  ).length;
  const totalTests = totalPassed + totalFailed;
  const errorRate = totalTests > 0 ? ((totalFailed / totalTests) * 100).toFixed(2) : 0;
  document.getElementById("errorRateVal").innerText = errorRate + "%";

  const errorTypes = ["Validation Error", "Auth Error", "Timeout", "Server Error", "Unknown"];
  const errorCounts = [3, 5, 1, 2, 1]; // simulated

  const ctx1 = document.getElementById("errorTypeChart")?.getContext("2d");
  const ctx2 = document.getElementById("failedEndpointsChart")?.getContext("2d");
  const ctx3 = document.getElementById("trendChart")?.getContext("2d");

  if (ctx1) new Chart(ctx1, {
    type: "bar",
    data: { labels: errorTypes, datasets: [{ label: "Failures", data: errorCounts, backgroundColor: "#ef4444" }] },
    options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
  });

  if (ctx2) new Chart(ctx2, {
    type: "bar",
    data: {
      labels: ["GET /customers", "POST /customers", "PUT /customers/{id}", "DELETE /customers/{id}"],
      datasets: [{ label: "Failure Count", data: [2, 1, 3, 2], backgroundColor: "#f59e0b" }]
    },
    options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
  });

  if (ctx3) new Chart(ctx3, {
    type: "line",
    data: {
      labels: ["Run 1", "Run 2", "Run 3", "Run 4", "Run 5"],
      datasets: [
        { label: "Passed", data: [50, 60, 58, 65, 70], borderColor: "#16a34a", fill: false },
        { label: "Failed", data: [10, 8, 12, 9, 6], borderColor: "#ef4444", fill: false }
      ]
    },
    options: { plugins: { legend: { position: "top" } }, scales: { y: { beginAtZero: true } } }
  });
}

// -------------------------
// --- Initialize ---
// -------------------------
loadDashboard();