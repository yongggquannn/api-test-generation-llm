async function loadDashboard() {
  // Load JSON via fetch since we're in browser
  const response = await fetch('./testreport.json');
  const report = await response.json();

  // Aggregate counts per category
  const categories = Object.keys(report);
const passedCounts = [];
const failedCounts = [];
const skippedCounts = [];

categories.forEach(cat => {
  let passed = 0, failed = 0, skipped = 0;
  Object.values(report[cat]).forEach(subcat => {
    passed += subcat.passed;
    failed += subcat.failed;
    skipped += subcat.skipped;
  });
  passedCounts.push(passed);
  failedCounts.push(failed);
  skippedCounts.push(skipped);
});

// Render bar chart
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
  options: {
    responsive: true,
    plugins: {
      legend: { position: "top" },
      title: { display: true, text: "Test Results by Category" }
    }
  }
});

// Render detailed table
const table = document.getElementById("testTable");
categories.forEach(cat => {
  Object.entries(report[cat]).forEach(([subcat, details]) => {
    details.tests.forEach(test => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${cat}</td>
        <td>${subcat}</td>
        <td>${test.title}</td>
        <td style="color:${test.status === "passed" ? "green" : test.status === "failed" ? "red" : "gray"}">
          ${test.status}
        </td>
      `;
      table.appendChild(row);
    });
  });
});
}

loadDashboard();
