# SignalForest — Interactive Isolation Forest Anomaly Detection

A full-stack, browser-based anomaly detection dashboard. Upload a CSV or use an included example, tune Isolation Forest parameters, explore normal and anomalous records in Plotly, and export the scored dataset.

## Features

- CSV upload (10 MB maximum; 50,000 rows maximum).
- Scikit-learn `IsolationForest` trained on all usable numeric columns.
- Adjustable contamination (0.01–0.20 in the UI; API accepts 0.001–0.50).
- Adjustable number of estimators (50–1,000).
- Interactive Plotly scatter plot with normal points in blue and anomalies in red.
- Select X and Y features for the chart. The model still uses all usable numeric features.
- Summary metrics, row-level anomaly labels and decision scores.
- Export all rows and scores as CSV.
- Two included synthetic example datasets.
- Flask JSON API and a health-check endpoint.

## Project structure

```text
isolation-forest-dashboard/
├── app.py
├── model/
│   ├── __init__.py
│   └── anomaly_detector.py
├── templates/
│   └── index.html
├── static/
│   ├── css/style.css
│   └── js/dashboard.js
├── datasets/
│   ├── sample_data.csv
│   └── fraud_data.csv
├── uploads/
│   └── .gitkeep
├── requirements.txt
├── Procfile
├── render.yaml
└── README.md
```

## Run locally

### 1. Requirements
- Python 3.10 or newer
- pip

### 2. Create and activate a virtual environment

**Windows PowerShell**
```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

**macOS / Linux**
```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install dependencies
```bash
pip install -r requirements.txt
```

### 4. Start the application
```bash
python app.py
```
Open http://127.0.0.1:5000 in your browser.

## Try the dashboard

1. Choose **Sample customer data** or **Synthetic transaction data**, or upload your own CSV.
2. Adjust contamination and the number of estimators.
3. Click **Run anomaly detection**.
4. Choose X/Y chart features to change the scatter plot axes; changing either selection reruns the model.
5. Hover over chart points to see row number and anomaly score.
6. Review the first 100 rows in the table, or choose **Export CSV** to download every scored row.

### Input data guidance
- Include at least one useful numeric column. Categorical text columns are not used as model features.
- Numeric-looking text columns are converted when at least half of their values are numeric.
- Missing numeric values are filled with the column median.
- Constant and entirely missing numeric columns are ignored.
- The original columns are retained in the exported result.
- Anomaly scores are `decision_function` values: lower / more negative scores indicate more abnormal observations. The model label is `Anomaly` or `Normal`.
- The model is unsupervised; labels are inferred from feature patterns, not ground-truth fraud labels.

## API

### `GET /health`
Returns:
```json
{"status": "ok"}
```

### `POST /api/detect`
Send `multipart/form-data` fields:
- `file`: optional CSV file upload
- `sample`: optional `sample_data.csv` or `fraud_data.csv`
- `contamination`: float between 0.001 and 0.5
- `n_estimators`: integer between 50 and 1000
- `x_feature`, `y_feature`: optional numeric feature names for chart axes

Returns summary counts, numeric feature names, plot coordinates, labels, scores and scored source rows. If both a file and sample are provided, the uploaded file is used.

## Deploy to Render

1. Push the project to a GitHub repository.
2. Sign in to [Render](https://render.com/) and choose **New → Web Service**.
3. Connect the GitHub repository.
4. Render can detect `render.yaml`; otherwise configure:
   - **Build command:** `pip install -r requirements.txt`
   - **Start command:** `gunicorn app:app`
5. Deploy. Open the generated Render URL and test an included sample dataset.
6. Confirm the health endpoint at `<your-render-url>/health`.

The included `Procfile` also supports platforms that use it. Uploaded files are processed in memory and are not permanently stored.

## Deploy to another Python host

Install dependencies and run:
```bash
gunicorn app:app
```
Configure the host to expose the assigned `PORT` environment variable. Do not use Flask's development server for production.

## Important notes

- Isolation Forest is sensitive to feature scale and feature selection in the sense that features with very different distributions or irrelevant columns can affect splits. Consider cleaning and selecting meaningful numeric features before analysis.
- Contamination is a modeling assumption about the expected outlier fraction, not a measured accuracy score.
- The scatter plot displays two selected dimensions; the model is fitted using all usable numeric features.
- This educational tool is not a substitute for domain review or a validated fraud/security detection system.
- Plotly.js and Google Fonts are loaded from public CDNs, so those assets require internet access in the browser.

## License
Educational project. Add a license file if you plan to distribute or reuse the project publicly.
