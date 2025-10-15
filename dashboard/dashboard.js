// === dashboard.js ===
// Builds upon the previous version with added LLM Evaluation (multi-model + combined view)

let testReport = {}; // Global JSON data
let llmRadarChart = null;
let modelCompareChart = null;

// --- Load Dashboard Data ---
async function loadDashboard() {
  const response = await fetch('./testreport.json');
  testReport = await response.json();

  const categories = Object.keys(testReport);
  const passedCounts = [], failedCounts = [], skippedCounts = [];
  let totalPassed = 0, totalFailed = 0, totalSkipped = 0, totalTests = 0;

  categories.forEach(cat => {
    let passed = 0, failed = 0, skipped = 0;
    Object.values(testReport[cat]).forEach(subcat => {
      passed += subcat.passed;
      failed += subcat.failed;
      skipped += subcat.skipped;
      totalPassed += subcat.passed;
      totalFailed += subcat.failed;
      totalSkipped += subcat.skipped;
      totalTests += (subcat.passed + subcat.failed + subcat.skipped);
    });
    passedCounts.push(passed);
    failedCounts.push(failed);
    skippedCounts.push(skipped);
  });

  // --- Overview Cards ---
  const accuracy = totalTests > 0 ? ((totalPassed / totalTests) * 100).toFixed(2) : 0;
  document.getElementById("accuracyVal").innerText = accuracy + "%";
  document.getElementById("passVal").innerText = totalPassed;
  document.getElementById("failVal").innerText = totalFailed;
  document.getElementById("skipVal").innerText = totalSkipped;
  document.getElementById("coverageVal").innerText = totalTests;

  const perfScore = ((accuracy * 0.7) + ((totalTests > 0 ? (totalPassed / totalTests * 100) : 0) * 0.3)).toFixed(1);
  document.getElementById("perfScore").innerText = perfScore + "%";

  // --- Overview Category Chart ---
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

  applyFilters(testReport);

  // --- LLM Evaluation ---
  setupLLMEvaluation();

  // --- Model Comparison ---
  renderModelComparison();

  // --- Filter Event Listeners ---
  document.getElementById("categoryFilter").addEventListener("change", () => applyFilters(testReport));
  document.getElementById("statusFilter").addEventListener("change", () => applyFilters(testReport));
  document.getElementById("resetFilter").addEventListener("click", () => {
    document.getElementById("categoryFilter").value = "All";
    document.getElementById("statusFilter").value = "All";
    applyFilters(testReport);
  });
}

// --- Overview Bar Chart ---
function renderOverviewChart(categories, passed, failed, skipped) {
  const ctx = document.getElementById("testChart").getContext("2d");
  new window.Chart(ctx, {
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

// --- Filter Logic ---
function applyFilters(report) {
  const categoryFilter = document.getElementById("categoryFilter").value;
  const statusFilter = document.getElementById("statusFilter").value;

  const table = document.getElementById("testTable");
  table.innerHTML = "";

  let filteredTests = [];

  Object.entries(report).forEach(([cat, subcats]) => {
    if (categoryFilter !== "All" && cat !== categoryFilter) return;
    Object.entries(subcats).forEach(([subcat, details]) => {
      details.tests.forEach(test => {
        if (statusFilter !== "All" && test.status !== statusFilter) return;
        filteredTests.push(test);

        const row = document.createElement("tr");
        row.innerHTML = `
          <td>${cat}</td>
          <td>${subcat}</td>
          <td>${test.title}</td>
          <td style="color:${test.status === "passed" ? "green" : test.status === "failed" ? "red" : "gray"}">
            ${test.status}
          </td>`;
        table.appendChild(row);
      });
    });
  });

  updateSummaryCards(filteredTests);
}

// --- Summary Cards ---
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

// === LLM EVALUATION ===
function setupLLMEvaluation() {
  const llmCtx = document.getElementById("llmRadarChart").getContext("2d");
  const modelSelector = document.getElementById("llmModelSelect");
  const viewToggle = document.getElementById("llmViewToggle");

  // Example LLM evaluation data
  const llmEvalData = {
    "Model A": [85, 90, 88, 80, 84, 87],
    "Model B": [78, 85, 90, 83, 82, 79],
    "Model C": [88, 92, 86, 85, 89, 90]
  };

  const metrics = ["Helpfulness", "Alignment", "Safety", "Factual Accuracy", "Robustness", "Completeness"];

  // Populate dropdown
  modelSelector.innerHTML = Object.keys(llmEvalData)
    .map(m => `<option value="${m}">${m}</option>`)
    .join("");

  // Default chart (Model A)
  llmRadarChart = createRadarChart(llmCtx, metrics, "Model A", llmEvalData["Model A"]);

  // Handle model change
  modelSelector.addEventListener("change", () => {
    const selected = modelSelector.value;
    updateRadarChart(llmRadarChart, metrics, selected, llmEvalData[selected]);
  });

  // Handle combined toggle
  viewToggle.addEventListener("change", (e) => {
    if (e.target.checked) {
      const combined = metrics.map((_, i) =>
        (llmEvalData["Model A"][i] + llmEvalData["Model B"][i] + llmEvalData["Model C"][i]) / 3
      );
      updateRadarChart(llmRadarChart, metrics, "Combined (All Models)", combined);
    } else {
      const selected = modelSelector.value;
      updateRadarChart(llmRadarChart, metrics, selected, llmEvalData[selected]);
    }
  });
}

function createRadarChart(ctx, labels, label, data) {
  return new window.Chart(ctx, {
    type: "radar",
    data: {
      labels,
      datasets: [{
        label,
        data,
        backgroundColor: "rgba(33, 150, 243, 0.2)",
        borderColor: "#2196F3",
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      scales: { r: { suggestedMin: 0, suggestedMax: 100 } },
      plugins: { legend: { position: "top" } }
    }
  });
}

function updateRadarChart(chart, labels, label, data) {
  chart.data.labels = labels;
  chart.data.datasets[0].label = label;
  chart.data.datasets[0].data = data;
  chart.update();
}

// === MODEL COMPARISON ===
function renderModelComparison() {
  const ctx = document.getElementById("modelCompareChart").getContext("2d");

  const models = ["Model A", "Model B", "Model C"];
  const scores = [78, 82, 75];
  const accuracies = [91, 88, 84];

  modelCompareChart = new window.Chart(ctx, {
    type: "bar",
    data: {
      labels: models,
      datasets: [
        {
          label: "Performance Score",
          data: scores,
          backgroundColor: "#2196F3"
        },
        {
          label: "Accuracy (%)",
          data: accuracies,
          backgroundColor: "#4CAF50"
        }
      ]
    }, 
    options: {
      responsive: true,
      plugins: {
        legend: { display: true, position: "top" }
      },
      scales: {
        y: { beginAtZero: true, max: 100 }
      }
    }
  });
}

loadDashboard();

