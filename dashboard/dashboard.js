let testReport = {};
let llmRadarChart = null;
let modelCompareChart = null;
let endpointPerfChart = null;
let methodPassChart = null;
let assertionsChart = null;
let topFailedChart = null;
// === Enable Data Labels globally for all bar charts ===
Chart.register(ChartDataLabels);

Chart.defaults.set('plugins.datalabels', {
  color: ctx => {
    const color = ctx.dataset.backgroundColor;
    return color && color[ctx.dataIndex] === '#ef4444' ? '#ffffff' : '#1e293b';
  },
  anchor: 'end',
  align: ctx => {
    // ✅ safely handle charts that don't have a 'y' scale
    const yScale = ctx.chart.scales?.y;
    if (!yScale || typeof yScale.max === "undefined") return 'end';
    
    const value = ctx.dataset.data[ctx.dataIndex];
    return value > yScale.max * 0.9 ? 'start' : 'end';
  },
  offset: 4,
  font: { weight: '600', size: 11 },
  formatter: value => (value === 0 ? '' : value)
});

Chart.defaults.set('layout', { padding: { top: 20 } });
// === Global defaults for all bar charts ===
Chart.defaults.elements.bar.borderRadius = 6;
Chart.defaults.elements.bar.borderSkipped = false; // round both ends


//load dashboard
async function loadDashboard() {
  try {
    const response = await fetch('./outputs/4.1.testreport.json');
    testReport = await response.json();
    renderDashboard(testReport);
    
  } catch (err) {
    console.error('Error loading test report:', err);
    alert('Check console log for specific error');
  }
}


// parse endpoints helper function
function parseMethodEndpoint(title) {
  const m = title.match(/\b(GET|POST|PUT|DELETE)\b\s+([^\s(]+)\b/i);
  if (!m) return null;
  return { method: m[1].toUpperCase(), endpoint: m[2] };
}


// API analysis helper function
function analyzeAPITests(report) {
  const endpointsMap = {};  // endpoint -> { passed, failed, skipped, durations: [] }
  const methodsMap = {};    // method -> { passed, failed, skipped, durations: [] }
  const collectedDurations = []; // aggregate durations for avg computation

  Object.values(report).forEach(subcats => {
    Object.values(subcats).forEach(subcat => {
      // examine each test object for method/endpoint and possible duration fields
      (subcat.tests || []).forEach(test => {
        // detect method & endpoint from title
        const parsed = parseMethodEndpoint(test.title || '');
        const method = parsed?.method || 'OTHER';
        const endpoint = parsed?.endpoint || 'UNKNOWN';

        // ensure maps contain entries
        if (!endpointsMap[endpoint]) endpointsMap[endpoint] = { passed: 0, failed: 0, skipped: 0, durations: [] };
        if (!methodsMap[method]) methodsMap[method] = { passed: 0, failed: 0, skipped: 0, durations: [] };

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

        // store durations if available
        if (foundNumeric !== null) {
          endpointsMap[endpoint].durations.push(foundNumeric);
          methodsMap[method].durations.push(foundNumeric);
          collectedDurations.push(foundNumeric);
        }

        // (Failure message inspection handled later in assertion analysis)
      });
    });
  });

  return { endpointsMap, methodsMap, collectedDurations };
}



// main dashboard function
function renderDashboard(report) {
  // split into categories 
  const categories = report.categories || {};
  const categoryNames = Object.keys(categories);

  // --- Compute Totals for Overview ---
  let totalPassed = 0, totalFailed = 0, totalSkipped = 0, totalTests = 0;
  const passedCounts = [], failedCounts = [], skippedCounts = [];

  categoryNames.forEach(cat => {
    const subcats = categories[cat];
    let catPassed = 0, catFailed = 0, catSkipped = 0;

    Object.values(subcats).forEach(subcat => {
      const p = subcat.passed || 0;
      const f = subcat.failed || 0;
      const s = subcat.skipped || 0;

      catPassed += p;
      catFailed += f;
      catSkipped += s;

      totalPassed += p;
      totalFailed += f;
      totalSkipped += s;
      totalTests += p + f + s;
    });

    passedCounts.push(catPassed);
    failedCounts.push(catFailed);
    skippedCounts.push(catSkipped);
  });

  // --- Update Overview Cards ---
  const accuracy = totalTests > 0 ? ((totalPassed / totalTests) * 100).toFixed(2) : "0.00";
  const totalTestsLabel = document.getElementById("totalTests");
  if (totalTestsLabel) {
    totalTestsLabel.innerText = totalTests;
  }
  document.getElementById("accuracyVal").innerText = accuracy + "%";
  document.getElementById("passVal").innerText = totalPassed;
  document.getElementById("failVal").innerText = totalFailed;
  document.getElementById("skipVal").innerText = totalSkipped;
  document.getElementById("coverageVal").innerText = totalTests;

  // Performance score is a weighted metric (70% accuracy, 30% pass ratio)
  const perfScore = ((accuracy * 0.7) + ((totalTests > 0 ? (totalPassed / totalTests * 100) : 0) * 0.3)).toFixed(1);
  document.getElementById("perfScore").innerText = perfScore + "%";

  // --- Overview Chart ---
  renderOverviewChart(categoryNames, passedCounts, failedCounts, skippedCounts);

  // --- Populate Filters ---
  const categoryFilter = document.getElementById("categoryFilter");
  categoryFilter.innerHTML = '<option value="All">All</option>';
  categoryNames.forEach(cat => {
    const option = document.createElement("option");
    option.value = cat;
    option.innerText = cat;
    categoryFilter.appendChild(option);
  });

  // --- Initialize Table & Summary ---
  applyFilters(categories);

  // LLM Eval 
  fetchLLMEvaluation();

  if (report.summary) {
    updateSummaryCards(report.summary);
  } else { // in case test report does not have a summary 
    updateSummaryCards({
      passed: totalPassed,
      failed: totalFailed,
      skipped: totalSkipped
    });
  }

  
  // API analysis
  const { endpointsMap, methodsMap, collectedDurations } = analyzeAPITests(categories);

  //Update overview metrics 
  const totalEndpoints = Object.keys(endpointsMap).filter(ep => ep !== "UNKNOWN").length;
  document.getElementById("totalAPIs").innerText = totalEndpoints || 0;

  if (collectedDurations.length > 0) {
    const totalExec = collectedDurations.reduce((sum, val) => sum + val, 0);
    const avgExec = totalExec / collectedDurations.length;

    document.getElementById("avgExec").innerText = Math.round(avgExec) + " ms";
    document.getElementById("totalExec").innerText = Math.round(totalExec) + " ms";
  } else {
    document.getElementById("avgExec").innerText = "-- ms";
    document.getElementById("totalExec").innerText = "-- ms";
  }


  // Optionally display these results in dedicated charts/sections
  if (typeof buildAPIAnalysisSections === "function") {
    buildAPIAnalysisSections(report, endpointsMap, methodsMap);
  }

  renderPerformanceMetrics(testReport);

  // --- Filter Event Listeners ---
  document.getElementById("categoryFilter").addEventListener("change", () => applyFilters(categories));
  document.getElementById("statusFilter").addEventListener("change", () => applyFilters(categories));
  document.getElementById("resetFilter").addEventListener("click", () => {
    document.getElementById("categoryFilter").value = "All";
    document.getElementById("statusFilter").value = "All";
    applyFilters(categories);
  });

  // API analysis selector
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
function applyFilters(categories) {
  const categoryFilter = document.getElementById("categoryFilter").value;
  const statusFilter = document.getElementById("statusFilter").value;
  const table = document.getElementById("testTable");
  const shownCount = document.getElementById("shownCount");
  table.innerHTML = "";

  let filteredTests = [];
  let passed = 0, failed = 0, skipped = 0;

  Object.entries(categories).forEach(([cat, subcats]) => {
    if (categoryFilter !== "All" && cat !== categoryFilter) return;

    Object.entries(subcats).forEach(([subcat, details]) => {
      const tests = Array.isArray(details.tests) ? details.tests : [];
      tests.forEach(test => {
        if (statusFilter !== "All" && test.status !== statusFilter) return;

        filteredTests.push({ ...test, category: cat, subcategory: subcat });
        if (test.status === "passed") passed++;
        else if (test.status === "failed") failed++;
        else skipped++;

        const row = document.createElement("tr");
        row.innerHTML = `
          <td>${cat}</td>
          <td>${subcat}</td>
          <td>${test.title}</td>
          <td style="color:${test.status === "passed" ? "green" : test.status === "failed" ? "red" : "gray"}">
            ${test.status}
          </td>
          <td><button class="view-btn" data-test-id="${test.id || test.title}">View</button></td>
        `;
        table.appendChild(row);
      });
    });
  });

  shownCount.textContent = filteredTests.length;

  // Update right summary cards based on filtered results
  updateSummaryCards({ passed, failed, skipped });

  // Add View Summary buttons
  document.querySelectorAll(".view-btn").forEach(btn => {
    btn.addEventListener("click", e => {
      const testId = e.target.getAttribute("data-test-id");
      const test = filteredTests.find(t => (t.id || t.title) === testId);
      showSummaryPanel(test);
    });
  });
}

//summary panel for indiv test cases 
function showSummaryPanel(test) {
  const panel = document.getElementById("summaryModal");
  const details = document.getElementById("summaryDetails");
  const title = document.getElementById("modalTitle");
  const closeBtn = document.getElementById("closeModal");

  const safe = (val, suffix = "") =>
    val !== undefined && val !== null && val !== "" ? `${val}${suffix}` : "N/A";

  // Derived metrics
  const assertionCount = Array.isArray(test.failureMessages)
    ? test.failureMessages.length
    : 0;
  const assertionSummary =
    test.status === "passed"
      ? `All assertions passed`
      : assertionCount > 0
      ? `${assertionCount} assertion${assertionCount > 1 ? "s" : ""} failed`
      : `N/A`;

  // Extract first failure summary (if any)
  const failureSnippet =
    Array.isArray(test.failureMessages) && test.failureMessages.length > 0
      ? test.failureMessages[0]
          .split(" at ")[0]
          .replace("Error:", "")
          .trim()
      : "—";

  // Extract expected vs received if present
  let expectedReceivedHTML = "";
  if (Array.isArray(test.failureMessages) && test.failureMessages.length > 0) {
    const regex = /Expected:\s*(.*)\s*Received:\s*(.*)/i;
    const match = regex.exec(test.failureMessages[0]);
    if (match) {
      expectedReceivedHTML = `
        <p><b>Expected:</b> ${match[1]}</p>
        <p><b>Received:</b> ${match[2]}</p>
      `;
    }
  }

  // Build modal content dynamically
  const metadataHTML = `
    <p><b>Status:</b> <span style="color:${test.status === "passed" ? "green" : test.status === "failed" ? "red" : "gray"}">${safe(test.status)}</span></p>
    <p><b>Category:</b> ${safe(test.category)}</p>
    <p><b>Subcategory:</b> ${safe(test.subcategory)}</p>
    <p><b>Duration:</b> ${safe(test.duration, " ms")}</p>
    <p><b>Assertions:</b> ${assertionSummary}</p>
  `;

  const failureHTML = `
    <details ${test.status === "failed" ? "open" : ""}>
      <summary><b>Failure Details</b></summary>
      ${expectedReceivedHTML}
      ${
        test.status === "failed"
          ? test.failureMessages
              .map(
                (msg, i) =>
                  `<pre style="white-space:pre-wrap;background:#fef2f2;color:#b91c1c;padding:6px;border-radius:6px;">${i + 1}. ${msg}</pre>`
              )
              .join("")
          : "<p>No errors recorded.</p>"
      }
    </details>
  `;

  const performanceHTML = `
    <details>
      <summary><b>Performance Metrics</b></summary>
      <p><b>Total Duration:</b> ${safe(test.duration, " ms")}</p>
      <p><b>Average Duration (Category):</b> ${safe(test.avgDuration, " ms")}</p>
    </details>
  `;

  title.textContent = test.title || "Test Summary";
  details.innerHTML = metadataHTML + failureHTML + performanceHTML;

  panel.style.display = "block";
  closeBtn.onclick = () => (panel.style.display = "none");

}


// basic summary 
function updateSummaryCards(summary = {}) {
  const passed = summary.passed ?? 0;
  const failed = summary.failed ?? 0;
  const skipped = summary.skipped ?? 0;

  document.getElementById("totalPassed").textContent = passed;
  document.getElementById("totalFailed").textContent = failed;
  document.getElementById("totalSkipped").textContent = skipped;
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
  buildAssertionsChart(report.categories);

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
  if (showEl) {
    showEl.style.display = 'block';
    if (key === 'assertions') {
      // force rebuild once section is visible
      buildAssertionsChart(testReport.categories);
    }
  }
  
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
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { top: 10, bottom: 10 }
      },
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            boxWidth: 14,
            color: "#1e293b",
            font: { size: 13, weight: "500" },
            padding: 18
          }
        },
        datalabels: {
          color: "#1e293b",
          font: { weight: "600", size: 11 },
          align: "end",
          anchor: "end",
          offset: 6,
          formatter: (value, ctx) => {
            const total = ctx.chart.data.datasets[0].data.reduce((a, b) => a + b, 0);
            const pct = total ? ((value / total) * 100).toFixed(1) + "%" : "";
            return value > 0 ? `${value} (${pct})` : "";
          }
        }
      },
      cutout: "75%",
      radius: "85%"
    }    
    
  });
}

console.log("Assertions canvas:", document.getElementById("assertionsChart"));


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


// Performance Insights
function renderPerformanceMetrics(report) {
  const detailsDiv = document.getElementById("errorDetails");

  const categories = report.categories || report;

  // --- Count ofStatus Code Breakdown ---
  const statusCounts = { "2xx": 0, "4xx": 0, "5xx": 0 };

  Object.values(categories).forEach(subcats => {
    Object.values(subcats).forEach(subcat => {
      (subcat.tests || []).forEach(test => {
        (test.failureMessages || []).forEach(msg => {
          const m = msg.match(/\b(\d{3})\b/);
          if (m) {
            const code = parseInt(m[1]);
            if (code >= 200 && code < 300) statusCounts["2xx"]++;
            else if (code >= 400 && code < 500) statusCounts["4xx"]++;
            else if (code >= 500 && code < 600) statusCounts["5xx"]++;
          }
        });
      });
    });
  });

  const ctxStatus = document.getElementById("statusCodeChart")?.getContext("2d");
  if (ctxStatus) {
    new Chart(ctxStatus, {
      type: "bar",
      data: {
        labels: Object.keys(statusCounts),
        datasets: [{
          label: "Responses",
          data: Object.values(statusCounts),
          backgroundColor: ["#22c55e", "#eab308", "#dc2626"], 
          borderRadius: 6
        }]
      },
      options: {
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, title: { display: true, text: "Count" } } }
      }
    });
  }

  // --- Response Time Distribution ---
  const durations = [];
  Object.values(categories).forEach(subcats => {
    Object.values(subcats).forEach(subcat => {
      (subcat.tests || []).forEach(test => {
        if (typeof test.duration === "number") durations.push(test.duration);
      });
    });
  });

  if (durations.length) {
    const sorted = [...durations].sort((a, b) => a - b);
    const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const p95 = sorted[Math.floor(sorted.length * 0.95)];

    const ctxResp = document.getElementById("responseTimeChart")?.getContext("2d");
    if (ctxResp) {
      new Chart(ctxResp, {
        type: "bar",
        data: {
          labels: ["Min", "Average", "95th Percentile", "Max"],
          datasets: [{
            label: "Response Time (ms)",
            data: [min, avg.toFixed(1), p95, max],
            backgroundColor: ["#22c55e", "#3b82f6", "#f59e0b", "#ef4444"],
            borderRadius: 6
          }]
        },
        options: {
          responsive: true,
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: ctx => `${ctx.label}: ${ctx.raw} ms` } }
          },
          scales: {
            y: { beginAtZero: true, title: { display: true, text: "Milliseconds (ms)" } }
          }
        }
      });
    }
  }

  // --- Error & Failure Insights ---
  const reasonCounts = { "Assertion Failed": 0, "Invalid Response": 0, "Schema Validation Failed": 0 };
  const errorCodes = { 400: 0, 401: 0, 403: 0, 404: 0, 422: 0, 500: 0 };
  const reasonToTests = {}, codeToTests = {};

  Object.values(categories).forEach(subcats => {
    Object.values(subcats).forEach(subcat => {
      (subcat.tests || []).forEach(test => {
        if (test.status === "failed") {
          (test.failureMessages || []).forEach(msg => {
            if (/assert|expect\(received\)/i.test(msg)) {
              reasonCounts["Assertion Failed"]++;
              (reasonToTests["Assertion Failed"] ||= []).push(test.title);
            }
            if (/invalid/i.test(msg)) {
              reasonCounts["Invalid Response"]++;
              (reasonToTests["Invalid Response"] ||= []).push(test.title);
            }
            if (/schema validation/i.test(msg)) {
              reasonCounts["Schema Validation Failed"]++;
              (reasonToTests["Schema Validation Failed"] ||= []).push(test.title);
            }

            const code = msg.match(/\b(400|401|403|404|422|500)\b/);
            if (code) {
              errorCodes[code[1]]++;
              (codeToTests[code[1]] ||= []).push(test.title);
            }
          });
        }
      });
    });
  });

  console.log("reasonCounts:", reasonCounts);

  const ctxErrType = document.getElementById("errorTypeChart")?.getContext("2d");
  if (ctxErrType) {
    new Chart(ctxErrType, {
      type: "bar",
      data: {
        labels: Object.keys(reasonCounts),
        datasets: [{ data: Object.values(reasonCounts), backgroundColor: "#ef4444" }]
      },
      options: {
        plugins: { legend: { display: false } },
        onClick: (e, el) => {
          if (el.length) {
            const i = el[0].index, key = Object.keys(reasonCounts)[i];
            showErrorDetails(key, reasonToTests[key]);
          }
        }
      }
    });
  }

  const ctxErrCode = document.getElementById("errorStatusChart")?.getContext("2d");
  if (ctxErrCode) {
    new Chart(ctxErrCode, {
      type: "pie",
      data: {
        labels: Object.keys(errorCodes),
        datasets: [{
          data: Object.values(errorCodes),
          backgroundColor: [
            "#ef4444", // 400
            "#f59e0b", // 401
            "#3b82f6", // 403
            "#64748b", // 404
            "#a855f7", // 422
            "#ec4899"  // 500
          ]
        }]
      },
      options: {
        plugins: {
          legend: { position: "top" },
          datalabels: {
            // 🔸 Reset anchor/align so it works on pie geometry
            anchor: "center",
            align: "center",
            color: ctx => {
              const darkColors = ["#ef4444", "#64748b", "#a855f7"];
              return darkColors.includes(ctx.dataset.backgroundColor[ctx.dataIndex])
                ? "#fff"
                : "#1e293b";
            },
            font: { weight: "600", size: 12 },
            formatter: (value, ctx) => {
              if (value === 0) return ""; // skip zero slices
              const dataArr = ctx.chart.data.datasets[0].data;
              const total = dataArr.reduce((a, b) => a + b, 0);
              const percent = ((value / total) * 100).toFixed(1);
              return `${value} (${percent}%)`; // ✅ raw count + %
            }
          }
        },
        onClick: (e, el) => {
          if (el.length) {
            const i = el[0].index;
            const key = Object.keys(errorCodes)[i];
            showErrorDetails(`HTTP ${key}`, codeToTests[key]);
          }
        }
      }
    });
  }  
  

  function showErrorDetails(title, tests = []) {
    if (!detailsDiv) return;
    if (!tests.length) {
      detailsDiv.innerHTML = `<h4>${title}</h4><p>No test cases found.</p>`;
      return;
    }
    detailsDiv.innerHTML = `<h4>${title}</h4><ul>${tests.map(t => `<li>${t}</li>`).join("")}</ul>`;
  }
}



// LLM Model Eval Radar Chart
function renderLLMEvaluationChart(modelData = null) {
  const ctx = document.getElementById("llmRadarChart")?.getContext("2d");
  if (!ctx) return;

  const labels = [
    "Functional & Endpoint Coverage",
    "Negative & Error Handling",
    "Validation Accuracy (Schema / Data)",
    "Authentication & Authorization Testing",
    "Security Testing (SQLi, XSS, Payload Sanitization)",
    "Performance & Rate Limiting",
    "Integration / Workflow Scenarios",
    "Overall Test Coverage",
    "Schema Reuse & Maintainability",
    "Response Validation & Consistency"
  ];

  // Define color palette
  const colors = ["#16a34a", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#10b981"];

  // Default placeholder dataset (renders when no data yet)
  let datasets = [
    {
      label: "Awaiting Model Evaluation",
      data: Array(labels.length).fill(0),
      borderColor: "#d1d5db",
      backgroundColor: "rgba(209,213,219,0.2)",
      pointBackgroundColor: "#d1d5db",
      borderDash: [5, 5]
    }
  ];

  // If real model data exists, build datasets dynamically
  if (modelData && Object.keys(modelData).length > 0) {
    datasets = Object.entries(modelData).map(([modelName, scores], idx) => ({
      label: modelName,
      data: scores,
      fill: true,
      backgroundColor: `${colors[idx % colors.length]}33`,
      borderColor: colors[idx % colors.length],
      pointBackgroundColor: colors[idx % colors.length]
    }));
  }

  // Destroy previous chart instance if re-rendering
  if (window.llmRadarInstance) window.llmRadarInstance.destroy();

  window.llmRadarInstance = new Chart(ctx, {
    type: "radar",
    data: { labels, datasets },
    options: {
      responsive: true,
      scales: {
        r: {
          beginAtZero: true,
          max: 5,
          ticks: { stepSize: 1 },
          grid: { color: "rgba(0,0,0,0.1)" },
          angleLines: { color: "rgba(0,0,0,0.1)" },
          pointLabels: { font: { size: 12 } }
        }
      },
      plugins: {
        legend: { position: "bottom" },
        title: {
          display: true,
          text: modelData
            ? "LLM-Generated API Test Suite Comparison"
            : "Awaiting LLM Evaluation Results"
        }
      }
    }
  });
}

// LLM Model Eval Score Table
function renderLLMScoreSummary(modelScores = null) {
  const tbody = document.getElementById("llmSummaryBody");
  if (!tbody) return;

  // Clear existing rows
  tbody.innerHTML = "";

  if (!modelScores || Object.keys(modelScores).length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:#6b7280;">Awaiting LLM output...</td></tr>`;
    return;
  }

  Object.entries(modelScores).forEach(([model, scores]) => {
    // Calculate metrics
    const technical = scores.slice(0, 5).reduce((a, b) => a + b, 0);
    const practical = scores.slice(5).reduce((a, b) => a + b, 0);
    const total = ((technical / 25) * 60 + (practical / 25) * 40).toFixed(0); // Weighted total

    const row = `
      <tr>
        <td><strong>${model}</strong></td>
        <td>${technical} / 25</td>
        <td>${practical} / 25</td>
        <td><strong>${total}</strong></td>
      </tr>
    `;
    tbody.insertAdjacentHTML("beforeend", row);
  });
}


async function fetchLLMEvaluation() {
  try {
    const res = await fetch("./llm_eval_scores.json");
    const data = await res.json();
    console.log("Fetched LLM Evaluation Data:", data);
    renderLLMEvaluationChart(data);
    renderLLMScoreSummary(data);
  } catch (err) {
    console.error("Failed to fetch LLM evaluation data", err);

    renderLLMEvaluationChart(); // render placeholder
    renderLLMScoreSummary();    // render placeholder

  }
}



// init dashboard
loadDashboard();