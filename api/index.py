import base64
import logging
import os
from functools import lru_cache
from pathlib import Path

import joblib
import pandas as pd
import requests
import sklearn
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("pulsepath")

app = FastAPI(title="PulsePath API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# The checked-in model was trained with scikit-learn 1.9.1.
# The notebook writes sklearn_version into future model bundles.
TRAINING_SKLEARN_VERSION = "1.9.1"
API_DIR = Path(__file__).resolve().parent
MODEL_PATH = API_DIR / "model_bundle.joblib"
logger.info("Model path: %s", MODEL_PATH)


@lru_cache(maxsize=1)
def load_model_bundle():
    if not MODEL_PATH.is_file():
        raise FileNotFoundError(
            f"Model bundle is missing: {MODEL_PATH}. "
            "Run the notebook export cell or restore api/model_bundle.joblib."
        )

    logger.info("Loading PulsePath model...")
    bundle = joblib.load(MODEL_PATH)

    if not isinstance(bundle, dict):
        raise ValueError("Invalid model bundle: expected a dictionary.")

    required = {"model", "threshold", "feature_names"}
    missing = sorted(required.difference(bundle))
    if missing:
        raise ValueError(f"Model bundle is missing required keys: {missing}")

    trained_version = str(
        bundle.get("sklearn_version", TRAINING_SKLEARN_VERSION)
    )
    runtime_version = sklearn.__version__
    if runtime_version != trained_version:
        raise RuntimeError(
            "scikit-learn version mismatch: model was trained with "
            f"{trained_version}, but this environment has {runtime_version}. "
            "Install the exact training version from requirements.txt."
        )

    model = bundle["model"]
    feature_names = bundle["feature_names"]
    if not hasattr(model, "predict_proba"):
        raise ValueError("The saved model does not support predict_proba().")
    if not isinstance(feature_names, list) or not feature_names:
        raise ValueError("Invalid or empty feature_names in model bundle.")

    logger.info("Model loaded: %s", bundle.get("model_name", "UCI classifier"))
    logger.info("scikit-learn version: %s", runtime_version)
    logger.info("Features: %s", feature_names)
    return bundle


class PredictionInput(BaseModel):
    age: float = Field(..., ge=1, le=110)
    sex: float = Field(..., ge=0, le=1)
    cp: float = Field(..., ge=1, le=4)
    trestbps: float = Field(..., ge=60, le=250)
    chol: float = Field(..., ge=80, le=700)
    fbs: float = Field(..., ge=0, le=1)
    restecg: float = Field(..., ge=0, le=2)
    # UI historically calls this thalachh; the UCI model feature is thalach.
    thalachh: float = Field(..., ge=50, le=250)
    exang: float = Field(..., ge=0, le=1)
    oldpeak: float = Field(..., ge=0, le=10)
    slope: float = Field(..., ge=1, le=3)
    ca: float = Field(..., ge=0, le=3)
    thal: float = Field(..., ge=3, le=7)


class EmailReportInput(BaseModel):
    to_email: EmailStr
    subject: str = "Your PulsePath assessment report"
    message: str = "Your requested educational assessment report is attached."
    pdf_base64: str
    filename: str = Field(default="PulsePath-assessment-report.pdf", max_length=120)


@app.get("/")
def root():
    return {
        "application": "PulsePath API",
        "status": "running",
        "health_endpoint": "/api/health",
    }


@app.get("/api/health")
def health():
    try:
        bundle = load_model_bundle()
        return {
            "status": "ok",
            "model_available": True,
            "model_loaded": True,
            "model_name": bundle.get("model_name", "UCI classifier"),
            "training_sklearn_version": bundle.get(
                "sklearn_version", TRAINING_SKLEARN_VERSION
            ),
            "runtime_sklearn_version": sklearn.__version__,
            "model_path": str(MODEL_PATH),
        }
    except Exception as exc:
        logger.exception("Health check: model loading failed")
        return {
            "status": "ok",
            "model_available": MODEL_PATH.is_file(),
            "model_loaded": False,
            "model_error": str(exc),
            "runtime_sklearn_version": sklearn.__version__,
            "model_path": str(MODEL_PATH),
        }


@app.post("/api/predict")
def predict(payload: PredictionInput):
    try:
        bundle = load_model_bundle()
        model = bundle["model"]
        features = bundle["feature_names"]

        input_data = payload.model_dump()
        # Match the normalized UCI column name used by the notebook.
        if "thalach" in features:
            input_data["thalach"] = input_data["thalachh"]

        missing = [name for name in features if name not in input_data]
        if missing:
            raise ValueError(f"Missing model input features: {missing}")

        row = pd.DataFrame(
            [{name: input_data[name] for name in features}],
            columns=features,
        )
        probabilities = model.predict_proba(row)
        classes = list(model.classes_)
        if 1 not in classes:
            raise ValueError("Positive class 1 is not present in model.classes_.")

        probability = float(probabilities[0, classes.index(1)])
        threshold = float(bundle.get("threshold", 0.5))
        prediction = int(probability >= threshold)

        return {
            "prediction": prediction,
            "probability": probability,
            "threshold": threshold,
            "model_name": bundle.get("model_name", "UCI classifier"),
            "message": (
                "The model classified this input in the heart-disease class."
                if prediction
                else "The model classified this input in the no-heart-disease class."
            ),
            "disclaimer": (
                "Educational result only. This is not a diagnosis or a "
                "substitute for medical care."
            ),
        }
    except FileNotFoundError as exc:
        logger.exception("Prediction failed: model missing")
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except RuntimeError as exc:
        logger.exception("Prediction failed: model environment mismatch")
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Prediction failed")
        raise HTTPException(
            status_code=500, detail=f"Prediction failed: {str(exc)}"
        ) from exc


@app.post("/api/send-report")
def send_report(payload: EmailReportInput):
    api_key = os.getenv("RESEND_API_KEY")
    from_email = os.getenv("REPORT_FROM_EMAIL")
    if not api_key or not from_email:
        raise HTTPException(
            status_code=503,
            detail=(
                "Email delivery is not configured. Set RESEND_API_KEY "
                "and REPORT_FROM_EMAIL in the server environment."
            ),
        )

    attachment_name = Path(payload.filename).name
    if not attachment_name.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Attachment filename must end in .pdf.")

    try:
        pdf_bytes = base64.b64decode(payload.pdf_base64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid PDF attachment.") from exc

    if not pdf_bytes.startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="The attachment is not a valid PDF.")
    if len(pdf_bytes) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="PDF must be smaller than 8 MB.")

    try:
        response = requests.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "from": from_email,
                "to": [str(payload.to_email)],
                "subject": payload.subject,
                "text": payload.message,
                "attachments": [{
                    "filename": attachment_name,
                    "content": base64.b64encode(pdf_bytes).decode("ascii"),
                }],
            },
            timeout=25,
        )
        if response.status_code >= 300:
            logger.error("Resend API error: %s", response.text)
            raise HTTPException(
                status_code=502,
                detail="Email provider could not send the report.",
            )
        return {"sent": True, "message": "Report email submitted successfully."}
    except requests.RequestException as exc:
        logger.exception("Email delivery failed")
        raise HTTPException(
            status_code=502, detail="Could not connect to the email provider."
        ) from exc
