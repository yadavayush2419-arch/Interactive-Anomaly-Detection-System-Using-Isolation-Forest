const fileInput = document.getElementById("fileInput");
const uploadZone = document.getElementById("uploadZone");
const fileName = document.getElementById("fileName");
const runButton = document.getElementById("runButton");
const message = document.getElementById("message");
const contamination = document.getElementById("contamination");
const estimators = document.getElementById("estimators");
const xFeature = document.getElementById("xFeature");
const yFeature = document.getElementById("yFeature");
const downloadButton = document.getElementById("downloadButton");
let latestRows = [];
let currentData = null;

contamination.addEventListener("input", () => document.getElementById("contaminationValue").textContent = Number(contamination.value).toFixed(2));
estimators.addEventListener("input", () => document.getElementById("estimatorsValue").textContent = estimators.value);
fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  if (file) {
    fileName.textContent = file.name;
    document.getElementById("sampleSelect").value = "";
  }
});
["dragenter", "dragover"].forEach(eventName => uploadZone.addEventListener(eventName, e => {
  e.preventDefault(); uploadZone.classList.add("dragover");
}));
["dragleave", "drop"].forEach(eventName => uploadZone.addEventListener(eventName, e => {
  e.preventDefault(); uploadZone.classList.remove("dragover");
}));
uploadZone.addEventListener("drop", e => {
  const file = e.dataTransfer.files[0];
  if (file && file.name.toLowerCase().endsWith(".csv")) {
    fileInput.files = e.dataTransfer.files;
    fileName.textContent = file.name;
    document.getElementById("sampleSelect").value = "";
  } else showMessage("Please drop a CSV file.");
});

document.getElementById("sampleSelect").addEventListener("change", () => {
  fileInput.value = "";
  fileName.textContent = "CSV format only";
});

[xFeature, yFeature].forEach(select => select.addEventListener("change", () => {
  if (currentData) runDetection();
}));

runButton.addEventListener("click", runDetection);

function showMessage(text, success = false) {
  message.textContent = text;
  message.className = success ? "message success" : "message";
}

function fillFeatureSelect(select, features, selected) {
  select.innerHTML = "";
  features.forEach(feature => {
    const option = document.createElement("option");
    option.value = feature; option.textContent = feature;
    select.appendChild(option);
  });
  select.value = selected;
  select.disabled = features.length < 2;
}

async function runDetection() {
  const form = new FormData();
  const file = fileInput.files[0];
  if (file) form.append("file", file);
  else form.append("sample", document.getElementById("sampleSelect").value || "sample_data.csv");
  form.append("contamination", contamination.value);
  form.append("n_estimators", estimators.value);
  if (xFeature.value) form.append("x_feature", xFeature.value);
  if (yFeature.value) form.append("y_feature", yFeature.value);

  runButton.disabled = true;
  runButton.innerHTML = "◌ Analyzing dataset...";
  showMessage("");
  try {
    const response = await fetch("/api/detect", { method: "POST", body: form });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Detection failed.");
    currentData = data;
    latestRows = data.rows;
    fillFeatureSelect(xFeature, data.features, data.x_feature);
    fillFeatureSelect(yFeature, data.features, data.y_feature);
    renderMetrics(data);
    renderChart(data);
    renderTable(data);
    downloadButton.disabled = false;
    showMessage(`Analysis complete · ${data.source}`, true);
  } catch (error) {
    showMessage(error.message);
  } finally {
    runButton.disabled = false;
    runButton.innerHTML = '<span>✦</span> Run anomaly detection <span class="button-arrow">→</span>';
  }
}

function renderMetrics(data) {
  document.getElementById("totalMetric").textContent = data.total.toLocaleString();
  document.getElementById("anomalyMetric").textContent = data.anomalies.toLocaleString();
  document.getElementById("normalMetric").textContent = data.normal.toLocaleString();
  document.getElementById("anomalyRate").textContent = `${data.anomaly_rate}% of records flagged`;
}

function renderChart(data) {
  const normal = [], anomaly = [];
  data.plot.x.forEach((x, i) => {
    const point = {x, y: data.plot.y[i], score: data.plot.scores[i], row: i + 1};
    (data.plot.labels[i] === "Anomaly" ? anomaly : normal).push(point);
  });
  const traces = [
    {name:"Normal", type:"scattergl", mode:"markers", x:normal.map(p=>p.x), y:normal.map(p=>p.y),
     customdata:normal.map(p=>[p.row,p.score]), marker:{color:"#718fff",size:7,opacity:.72},
     hovertemplate:"Row %{customdata[0]}<br>X: %{x}<br>Y: %{y}<br>Score: %{customdata[1]}<extra>Normal</extra>"},
    {name:"Anomaly", type:"scattergl", mode:"markers", x:anomaly.map(p=>p.x), y:anomaly.map(p=>p.y),
     customdata:anomaly.map(p=>[p.row,p.score]), marker:{color:"#ff7185",size:10,symbol:"diamond",line:{color:"#ffd0d6",width:1}},
     hovertemplate:"Row %{customdata[0]}<br>X: %{x}<br>Y: %{y}<br>Score: %{customdata[1]}<extra>Anomaly</extra>"}
  ];
  Plotly.newPlot("chart", traces, {
    paper_bgcolor:"rgba(0,0,0,0)",plot_bgcolor:"rgba(0,0,0,0)",
    font:{family:"DM Sans, sans-serif",color:"#aab8cf",size:10},
    margin:{l:55,r:20,t:12,b:48},height:315,hovermode:"closest",
    xaxis:{title:{text:data.x_feature,font:{size:10}},gridcolor:"#24324a",zerolinecolor:"#34425a"},
    yaxis:{title:{text:data.y_feature,font:{size:10}},gridcolor:"#24324a",zerolinecolor:"#34425a"},
    legend:{orientation:"h",y:1.13,x:0.02},showlegend:false
  }, {responsive:true,displaylogo:false,modeBarButtonsToRemove:["lasso2d","select2d"]});
  document.getElementById("chartCaption").textContent = `${data.total.toLocaleString()} records · ${data.features.length} numeric features used by model`;
}

function renderTable(data) {
  const columns = Object.keys(data.rows[0] || {}).slice(0, 7);
  const visibleColumns = [...columns.filter(c => !["anomaly_label","anomaly_score"].includes(c)), "anomaly_label", "anomaly_score"];
  const head = document.getElementById("tableHead");
  const body = document.getElementById("tableBody");
  head.innerHTML = `<tr><th>#</th>${visibleColumns.map(c=>`<th>${escapeHtml(c)}</th>`).join("")}</tr>`;
  body.innerHTML = data.rows.slice(0,100).map((row,i) => {
    const cells = visibleColumns.map(c => {
      if (c === "anomaly_label") return `<td><span class="tag ${row[c] === "Anomaly" ? "anomaly" : "normal"}">${row[c]}</span></td>`;
      return `<td>${escapeHtml(row[c] == null ? "—" : String(row[c]))}</td>`;
    }).join("");
    return `<tr><td>${i+1}</td>${cells}</tr>`;
  }).join("");
  document.getElementById("tableFooter").textContent = `Showing ${Math.min(data.rows.length,100)} of ${data.rows.length} records · Export to download all results`;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}

downloadButton.addEventListener("click", () => {
  if (!latestRows.length) return;
  const columns = [...new Set(latestRows.flatMap(row => Object.keys(row)))];
  const quote = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const csv = [columns.map(quote).join(","), ...latestRows.map(row => columns.map(c => quote(row[c])).join(","))].join("\n");
  const blob = new Blob(["\ufeff" + csv], {type:"text/csv;charset=utf-8;"});
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = "isolation_forest_results.csv"; link.click();
  URL.revokeObjectURL(url);
});
