l// dashboard.js — updated to support API Analysis sections & exec time detection

let testReport = {};
let llmRadarChart = null;
let modelCompareChart = null;
let endpointPerfChart = null;
let methodPassChart = null;
let assertionsChart = null;
let topFailedChart = null;

// Utility: parse method and endpoint from a test title.
// expects titles like "Customers API GET /customers should ..." or "GET /customers/{id} ..."
// returns { method: 'GET', endpoint: '/customers' } or null if not found.
function parseMethodEndpoint(title) {
  const m = title.match(/\b(GET|POST|PUT|DELETE)\b\s+([^\s(]+)\b/i);
  if (!m) return null;
  return { method: m[1].toUpperCase(), endpoint: m[2] };
}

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

  // For API-specific analytics
  const endpointsMap = {}; // endpoint -> { passed, failed, skipped, durations: [] }
  const methodsMap = {}; // method -> { passed, failed, skipped, durations: [] }
  let collectedDurations = []; // collects any numeric durations found across tests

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

      // examine each test object for method/endpoint and possible duration fields
      (subcat.tests || []).forEach(test => {
        // detect method & endpoint from title
        const parsed = parseMethodEndpoint(test.title || '');
        const method = parsed?.method || 'OTHER';
        const endpoint = parsed?.endpoint || 'UNKNOWN';

        // ensure maps contain entries
        if (!endpointsMap[endpoint]) endpointsMap[endpoint] = { passed:0, failed:0, skipped:0, durations:[] };
        if (!methodsMap[method]) methodsMap[method] = { passed:0, failed:0, skipped:0, durations:[] };

        // increase counters by test.status
        if (test.status === 'passed') {
          endpointsMap[endpoint].passed++;
          methodsMap[method].passed++;
        } else if (test.status === 'failed') {
          endpointsMap[endpoint].failed++;
          methodsMap[method].failed++;
        } else {
          endpointsMap[endpoint].skipped++;
          methodsMap[method].skipped++;
        }

        // look for timing fields attached to test objects (common names)
        const potentialTimeFields = ['duration', 'execTime', 'time', 'elapsed', 'executionTime'];
        let foundNumeric = null;
        for (const f of potentialTimeFields) {
          if (test[f] !== undefined && test[f] !== null && !isNaN(Number(test[f]))) {
            foundNumeric = Number(test[f]);
            break;
          }
        }
        if (foundNumeric !== null) {
          endpointsMap[endpoint].durations.push(foundNumeric);
          methodsMap[method].durations.push(foundNumeric);
          collectedDurations.push(foundNumeric);
        }

        // also inspect failureMessages for assertion counting later (no extra work here)
      });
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

  // TOTAL APIs tested:
  const distinctEndpoints = Object.keys(endpointsMap).filter(e => e !== 'UNKNOWN');
  document.getElementById('totalAPIs').innerText = distinctEndpoints.length || 0;

  // compute avgExec and totalExec if any durations found
  if (collectedDurations.length > 0) {
    const totalExec = collectedDurations.reduce((s,v)=>s+v,0);
    const avgExec = totalExec / collectedDurations.length;
    document.getElementById('avgExec').innerText = Math.round(avgExec) + " ms";
    document.getElementById('totalExec').innerText = Math.round(totalExec) + " ms";
  } else {
    // no timing information found in the test JSON -> show placeholder
    document.getElementById('avgExec').innerText = "--";
    document.getElementById('totalExec').innerText = "--";
  }

  // --- Populate Filters ---
  const categoryFilter = document.getElementById("categoryFilter");
  if (categoryFilter) {
    categoryFilter.innerHTML = '<option value="All">All</option>';
    categories.forEach(cat => {
      const option = document.createElement("option");
      option.value = cat;
      option.innerText = cat;
      categoryFilter.appendChild(option);
    });
  }

  applyFilters(report);

  // --- LLM and Multi-Model Charts ---
  setupLLMEvaluation(report);
  renderModelComparison(report);

  // --- Hook API Analysis section building ---
  buildAPIAnalysisSections(report, endpointsMap, methodsMap);

  // --- Filter Event Listeners ---
  if (document.getElementById("categoryFilter")) {
    document.getElementById("categoryFilter").addEventListener("change", () => applyFilters(report));
  }
  if (document.getElementById("statusFilter")) {
    document.getElementById("statusFilter").addEventListener("change", () => applyFilters(report));
  }
  if (document.getElementById("resetFilter")) {
    document.getElementById("resetFilter").addEventListener("click", () => {
      document.getElementById("categoryFilter").value = "All";
      document.getElementById("statusFilter").value = "All";
      applyFilters(report);
    });
  }

  // API Analysis selector
  const apiSelector = document.getElementById('apiSectionSelect');
  if (apiSelector) {
    apiSelector.addEventListener('change', (e) => {
      showAPISection(e.target.value);
    });
  }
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
  const categoryFilterVal = document.getElementById("categoryFilter") ? document.getElementById("categoryFilter").value : "All";
  const statusFilter = document.getElementById("statusFilter") ? document.getElementById("statusFilter").value : "All";

  const table = document.getElementById("testTable");
  table.innerHTML = "";

  let filteredTests = [];

  Object.entries(report).forEach(([cat, subcats]) => {
    if (categoryFilterVal !== "All" && cat !== categoryFilterVal) return;
    Object.entries(subcats).forEach(([subcat, details]) => {
      (details.tests || []).forEach(test => {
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

  document.getElementById('shownCount').innerText = filteredTests.length;
  updateSummaryCards(filteredTests);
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
// --- API Analysis Section Builder ---
// -------------------------
function buildAPIAnalysisSections(report, endpointsMap, methodsMap) {
  // Section 1 is the existing table; we keep it as-is.

  // Section 2: Endpoint-wise Performance Comparison
  buildEndpointPerformance(endpointsMap);

  // Section 3: Method Type pass rate
  buildMethodTypePassRate(methodsMap);

  // Section 4: Assertions (Passed vs Failed) based on failureMessages presence
  buildAssertionsChart(report);

  // Section 5: Top Failed Endpoints
  buildTopFailedEndpoints(endpointsMap);

  // default show API summary
  showAPISection('apiSummary');
}

function showAPISection(key) {
  const sections = {
    apiSummary: 'apiSummarySection',
    endpointPerf: 'endpointPerfSection',
    methodPassRate: 'methodPassRateSection',
    assertions: 'assertionsSection',
    topFailed: 'topFailedSection'
  };
  Object.values(sections).forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  const sel = sections[key] || sections['apiSummary'];
  const showEl = document.getElementById(sel);
  if (showEl) showEl.style.display = 'block';
}

// --- Section 2: endpoint performance chart (uses durations if available, else falls back to pass rate) ---
function buildEndpointPerformance(endpointsMap) {
  const labels = [];
  const avgDurations = [];
  const passRates = [];

  Object.entries(endpointsMap).forEach(([ep, data]) => {
    labels.push(ep);
    if (data.durations && data.durations.length > 0) {
      const avg = data.durations.reduce((s,v)=>s+v,0) / data.durations.length;
      avgDurations.push(Math.round(avg));
      passRates.push(null);
    } else {
      avgDurations.push(null); // no timing data
      const total = data.passed + data.failed + data.skipped;
      const pr = total > 0 ? Math.round((data.passed / total) * 100) : 0;
      passRates.push(pr);
    }
  });

  const ctx = document.getElementById('endpointPerfChart').getContext('2d');
  if (endpointPerfChart) endpointPerfChart.destroy();
  endpointPerfChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Avg duration (ms)', data: avgDurations, backgroundColor: '#4CAF50' },
        { label: 'Pass rate (%)', data: passRates, backgroundColor: '#2196F3' }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { position: 'top' } },
      scales: {
        y: { beginAtZero: true }
      }
    }
  });
}

// --- Section 3: method type pass rate (GET/POST/PUT/DELETE) ---
function buildMethodTypePassRate(methodsMap) {
  // focus ordering: GET/POST/PUT/DELETE, include OTHER if present
  const order = ['GET','POST','PUT','DELETE','OTHER'];
  const labels = [];
  const passPercents = [];
  const passCounts = [];
  const failCounts = [];

  order.forEach(m => {
    if (methodsMap[m]) {
      const d = methodsMap[m];
      const total = d.passed + d.failed + d.skipped;
      const pr = total > 0 ? Math.round((d.passed / total) * 100) : 0;
      labels.push(m);
      passPercents.push(pr);
      passCounts.push(d.passed);
      failCounts.push(d.failed);
    }
  });

  const ctx = document.getElementById('methodPassChart').getContext('2d');
  if (methodPassChart) methodPassChart.destroy();
  methodPassChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{ label: 'Pass Rate (%)', data: passPercents, backgroundColor: '#673ab7' }]
    },
    options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, max:100 } } }
  });

  // Populate counts list
  const listDiv = document.getElementById('methodCountsList');
  listDiv.innerHTML = '';
  labels.forEach((m, i) => {
    const el = document.createElement('div');
    el.style.marginBottom = '8px';
    el.innerHTML = `<strong>${m}</strong> — Pass: ${passCounts[i]} • Fail: ${failCounts[i]} • Pass rate: ${passPercents[i]}%`;
    listDiv.appendChild(el);
  });
}

// --- Section 4: Assertions (Passed vs Failed) using failureMessages presence ---
function buildAssertionsChart(report) {
  let assertionPassed = 0, assertionFailed = 0;

  Object.values(report).forEach(subcats => {
    Object.values(subcats).forEach(group => {
      (group.tests || []).forEach(test => {
        if (Array.isArray(test.failureMessages) && test.failureMessages.length > 0) {
          assertionFailed++;
        } else {
          assertionPassed++;
        }
      });
    });
  });

  const ctx = document.getElementById('assertionsChart').getContext('2d');
  if (assertionsChart) assertionsChart.destroy();
  assertionsChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Passed Assertions', 'Failed Assertions'],
      datasets: [{ data: [assertionPassed, assertionFailed], backgroundColor: ['#16a34a', '#ef4444'] }]
    },
    options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
  });
}

// --- Section 5: Top failed endpoints ---
function buildTopFailedEndpoints(endpointsMap) {
  const ranks = Object.entries(endpointsMap)
    .map(([ep, d]) => ({ ep, failures: d.failed || 0 }))
    .sort((a,b) => b.failures - a.failures)
    .slice(0, 10);

  const labels = ranks.map(r => r.ep);
  const values = ranks.map(r => r.failures);

  const ctx = document.getElementById('topFailedChart').getContext('2d');
  if (topFailedChart) topFailedChart.destroy();
  topFailedChart = new Chart(ctx, {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Failure Count', data: values, backgroundColor: '#ef4444' }] },
    options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
  });
}

// -------------------------
// --- LLM Evaluation --- (unchanged except minor safety)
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
  if (llmRadarChart) llmRadarChart.destroy();
  llmRadarChart = createRadarChart(llmCtx, metrics, Object.keys(llmEvalData)[0], llmEvalData[Object.keys(llmEvalData)[0]], modelColors[Object.keys(llmEvalData)[0]] || {bg:'rgba(0,0,0,0.1)',border:'rgba(0,0,0,0.5)'});

  modelSelector.addEventListener("change", () => {
    if (!viewToggle.checked) {
      const selected = modelSelector.value;
      updateRadarChartMulti(llmRadarChart, metrics, [{
        label: selected,
        data: llmEvalData[selected],
        backgroundColor: modelColors[selected]?.bg || "rgba(0,0,0,0.1)",
        borderColor: modelColors[selected]?.border || "rgba(0,0,0,0.5)",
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
        backgroundColor: modelColors[selected]?.bg || "rgba(0,0,0,0.1)",
        borderColor: modelColors[selected]?.border || "rgba(0,0,0,0.5)",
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
// --- Model Comparison --- (unchanged)
function renderModelComparison(report) {
  const ctx = document.getElementById("modelCompareChart").getContext("2d");

  // Example: Dynamically extract models & metrics if provided
  const models = report.Model_Comparison?.models || ["Model A", "Model B", "Model C"];
  const scores = report.Model_Comparison?.scores || [78, 82, 75];
  const accuracies = report.Model_Comparison?.accuracies || [91, 88, 84];

  if (modelCompareChart) modelCompareChart.destroy();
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
// --- Initialize ---
// -------------------------
loadDashboard();