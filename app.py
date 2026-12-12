from pathlib import Path
from flask import Flask, render_template, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename
import pandas as pd
import numpy as np
from model.anomaly_detector import detect_anomalies

BASE_DIR = Path(__file__).resolve().parent
DATASET_DIR = BASE_DIR / "datasets"
ALLOWED_EXTENSIONS = {"csv"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_FILE_SIZE


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/samples")
def samples():
    return jsonify({
        "datasets": [
            {"name": "Sample customer data", "file": "sample_data.csv"},
            {"name": "Synthetic transaction data", "file": "fraud_data.csv"},
        ]
    })


@app.post("/api/detect")
def detect():
    uploaded = request.files.get("file")
    sample_name = request.form.get("sample")
    contamination = request.form.get("contamination", "0.05")
    estimators = request.form.get("n_estimators", "200")
    x_feature = request.form.get("x_feature") or None
    y_feature = request.form.get("y_feature") or None

    try:
        contamination = float(contamination)
        estimators = int(estimators)
    except (TypeError, ValueError):
        return jsonify({"error": "Contamination must be numeric and estimators must be an integer."}), 400

    if not 0.001 <= contamination <= 0.5:
        return jsonify({"error": "Contamination must be between 0.001 and 0.5."}), 400
    if not 50 <= estimators <= 1000:
        return jsonify({"error": "Number of estimators must be between 50 and 1000."}), 400

    try:
        if uploaded and uploaded.filename:
            if not allowed_file(uploaded.filename):
                return jsonify({"error": "Please upload a CSV file."}), 400
            df = pd.read_csv(uploaded)
            source_name = secure_filename(uploaded.filename)
        elif sample_name:
            if sample_name not in {"sample_data.csv", "fraud_data.csv"}:
                return jsonify({"error": "Unknown sample dataset."}), 400
            df = pd.read_csv(DATASET_DIR / sample_name)
            source_name = sample_name
        else:
            return jsonify({"error": "Upload a CSV file or choose an example dataset."}), 400

        if df.empty:
            return jsonify({"error": "The uploaded CSV contains no rows."}), 400
        if len(df) > 50000:
            return jsonify({"error": "Please use a dataset with 50,000 rows or fewer."}), 400

        result = detect_anomalies(
            df,
            contamination=contamination,
            n_estimators=estimators,
            x_feature=x_feature,
            y_feature=y_feature,
        )
        result["source"] = source_name
        return jsonify(result)
    except pd.errors.EmptyDataError:
        return jsonify({"error": "The CSV file is empty."}), 400
    except UnicodeDecodeError:
        return jsonify({"error": "Could not read the CSV encoding. Please save it as UTF-8."}), 400
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        app.logger.exception("Anomaly detection failed")
        return jsonify({"error": "An unexpected error occurred while processing the dataset."}), 500


@app.get("/health")
def health():
    return jsonify({"status": "ok"})


@app.errorhandler(413)
def file_too_large(_error):
    return jsonify({"error": "File is too large. Maximum upload size is 10 MB."}), 413


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=False)
