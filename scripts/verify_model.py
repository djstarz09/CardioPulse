"""Verify the PulsePath model artifact and run one non-clinical smoke prediction."""
from pathlib import Path
import joblib
import pandas as pd
import sklearn

ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = ROOT / "api" / "model_bundle.joblib"
EXPECTED_VERSION = "1.9.1"

if sklearn.__version__ != EXPECTED_VERSION:
    raise SystemExit(
        f"Expected scikit-learn {EXPECTED_VERSION}; found {sklearn.__version__}. "
        "Activate the Python 3.12 PulsePath environment and install requirements.txt."
    )

bundle = joblib.load(MODEL_PATH)
if bundle.get("sklearn_version", EXPECTED_VERSION) != sklearn.__version__:
    raise SystemExit("Model bundle and installed scikit-learn versions do not match.")

features = bundle["feature_names"]
sample = {
    "age": 55, "sex": 1, "cp": 2, "trestbps": 130, "chol": 240,
    "fbs": 0, "restecg": 0, "thalach": 150, "thalachh": 150,
    "exang": 0, "oldpeak": 1.0, "slope": 2, "ca": 0, "thal": 3,
}
row = pd.DataFrame([{name: sample[name] for name in features}], columns=features)
probability = float(bundle["model"].predict_proba(row)[0, 1])

print("MODEL LOADED SUCCESSFULLY")
print("Model:", bundle.get("model_name"))
print("scikit-learn:", sklearn.__version__)
print("Feature count:", len(features))
print("Smoke-test probability:", round(probability, 4))
