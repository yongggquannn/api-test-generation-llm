let testReport = {}; // Global to hold JSON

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

  // --- Overview cards ---
  const accuracy = totalTests > 0 ? ((totalPassed / totalTests) * 100).toFixed(2) : 0;
  document.getElementById("accuracyVal").innerText = accuracy + "%";
  document.getElementById("passVal").innerText = totalPassed;
  document.getElementById("failVal").innerText = totalFailed;
  document.getElementById("skipVal").innerText = totalSkipped;
  document.getElementById("coverageVal").innerText = totalTests;

  const perfScore = ((accuracy * 0.7) + ((totalTests > 0 ? (totalPassed / totalTests * 100) : 0) * 0.3)).toFixed(1);
  document.getElementById("perfScore").innerText = perfScore + "%";

  // --- Category Chart ---
  const ctx = document.getElementById("testChart").getContext("2d");
  new window.Chart(ctx, {
    type: "bar",
    data: {
      labels: categories,
      datasets: [
        { label: "Passed", data: passedCounts, backgroundColor: "green" },
        { label: "Failed", data: failedCounts, backgroundColor: "red" },
        { label: "Skipped", data: skippedCounts, backgroundColor: "orange" }
      ]
    },
    options: { responsive: true, plugins: { legend: { position: "top" } } }
  });

  // --- Populate category filter ---
  const categoryFilter = document.getElementById("categoryFilter");
  categoryFilter.innerHTML = '<option value="All">All</option>';
  categories.forEach(cat => {
    const option = document.createElement("option");
    option.value = cat;
    option.innerText = cat;
    categoryFilter.appendChild(option);
  });

  // --- Initial table & summary ---
  applyFilters(testReport);

  // --- LLM Evaluation Radar Chart ---
  const llmCtx = document.getElementById("llmRadarChart").getContext("2d");
  new window.Chart(llmCtx, {
    type: "radar",
    data: {
      labels: ["Helpfulness", "Alignment", "Safety", "Factual Accuracy", "Robustness", "Completeness"],
      datasets: [{
        label: "LLM Evaluation",
        data: [85, 90, 88, 80, 84, 87], // placeholder values
        backgroundColor: "rgba(33, 150, 243, 0.2)",
        borderColor: "#2196F3"
      }]
    },
    options: { responsive: true, scales: { r: { suggestedMin: 0, suggestedMax: 100 } } }
  });

  // --- Model Comparison ---
  const modelCtx = document.getElementById("modelCompareChart").getContext("2d");
  new window.Chart(modelCtx, {
    type: "bar",
    data: {
      labels: ["Model A", "Model B", "Model C"],
      datasets: [
        { label: "Performance Score", data: [78, 82, 75], backgroundColor: ["#2196F3","#4CAF50","#FF9800"] }
      ]
    },
    options: { responsive: true, plugins: { legend: { display: true } } }
  });

  // --- Filter Event Listeners ---
  document.getElementById("categoryFilter").addEventListener("change", () => applyFilters(testReport));
  document.getElementById("statusFilter").addEventListener("change", () => applyFilters(testReport));
  document.getElementById("resetFilter").addEventListener("click", () => {
    document.getElementById("categoryFilter").value = "All";
    document.getElementById("statusFilter").value = "All";
    applyFilters(testReport);
  });
}

// --- Functions for filtering and updating summary cards ---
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

loadDashboard();
