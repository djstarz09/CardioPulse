import os
import base64
import binascii
import logging
import re
import json
import urllib.error
import urllib.request
from pathlib import Path
from functools import lru_cache

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field

from dotenv import load_dotenv
load_dotenv()
# --------------------------------------------------
# APPLICATION CONFIGURATION
# --------------------------------------------------

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO").upper())
logger = logging.getLogger("cardiopulse")

app = FastAPI(
    title="CardioPulse API",
    description="Educational heart-disease risk prediction API.",
    version="1.3.0",
)


def get_allowed_origins():
    """Read comma-separated frontend origins from the environment."""
    raw_origins = os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    return [origin.strip().rstrip("/") for origin in raw_origins.split(",") if origin.strip()]


app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


# --------------------------------------------------
# MODEL CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE_DIR / "notebooks" / "models" / "best_stacking_classifier.joblib"
EXPECTED_FEATURES = [
    "age", "sex", "cp", "trestbps", "chol", "fbs", "restecg",
    "thalachh", "exang", "oldpeak", "slope", "ca", "thal",
]
# The frontend/API uses `thalachh`, while this trained model bundle uses
# `thalach`. Translate names without changing the trained model's column order.
MODEL_TO_API_FEATURE = {"thalach": "thalachh"}
logger.info("CardioPulse model path: %s", MODEL_PATH)


# --------------------------------------------------
# MODEL LOADING
# --------------------------------------------------

@lru_cache(maxsize=1)
def load_model_bundle():
    """Load and validate the trained model bundle once per process."""
    if not MODEL_PATH.is_file():
        raise FileNotFoundError(
            f"Model file not found: {MODEL_PATH}. Ensure "
            "notebooks/models/best_stacking_classifier.joblib is included in deployment."
        )

    logger.info("Loading CardioPulse model...")
    bundle = joblib.load(MODEL_PATH)

    if not isinstance(bundle, dict):
        raise ValueError("Invalid model bundle: expected a dictionary.")

    required_keys = ["model", "threshold", "feature_names"]
    missing_keys = [key for key in required_keys if key not in bundle]
    if missing_keys:
        raise ValueError(f"Model bundle is missing required keys: {missing_keys}")

    model = bundle["model"]
    feature_names = bundle["feature_names"]

    if not hasattr(model, "predict_proba"):
        raise ValueError("The loaded model does not support predict_proba().")
    if not isinstance(feature_names, list) or not feature_names:
        raise ValueError("Invalid feature_names in model bundle.")
    if not hasattr(model, "classes_"):
        raise ValueError("The loaded model does not expose classes_.")

    # Validate model columns against the API schema after applying known aliases.
    normalized_features = [MODEL_TO_API_FEATURE.get(name, name) for name in feature_names]
    if set(normalized_features) != set(EXPECTED_FEATURES) or len(normalized_features) != len(EXPECTED_FEATURES):
        raise ValueError(
            "Model feature_names do not match the API input schema. "
            f"Expected API features {EXPECTED_FEATURES}; received model features {feature_names}."
        )

    try:
        threshold = float(bundle["threshold"])
    except (TypeError, ValueError) as exc:
        raise ValueError("Model threshold must be a number.") from exc
    if not 0.0 <= threshold <= 1.0:
        raise ValueError("Model threshold must be between 0 and 1.")

    logger.info("Model loaded successfully: %s", bundle.get("model_name", "UCI classifier"))
    logger.info("Model features: %s", feature_names)
    logger.info("Model threshold: %.4f", threshold)
    return bundle


# --------------------------------------------------
# REQUEST SCHEMAS
# --------------------------------------------------

class PredictionInput(BaseModel):
    age: float = Field(ge=0, le=120)
    sex: float = Field(ge=0, le=1)
    cp: float = Field(ge=0, le=3)
    trestbps: float = Field(gt=0, le=300)
    chol: float = Field(gt=0, le=1000)
    fbs: float = Field(ge=0, le=1)
    restecg: float = Field(ge=0, le=2)
    thalachh: float = Field(gt=0, le=300)
    exang: float = Field(ge=0, le=1)
    oldpeak: float = Field(ge=0, le=20)
    slope: float = Field(ge=0, le=2)
    ca: float = Field(ge=0, le=4)
    thal: float = Field(ge=0, le=3)


class EmailReportInput(BaseModel):
    to_email: EmailStr
    subject: str = Field(default="Your CardioPulse assessment report", max_length=200)
    message: str = Field(
        default="Your requested educational assessment report is attached.",
        max_length=10000,
    )
    pdf_base64: str = Field(min_length=1)
    filename: str = Field(default="CardioPulse-assessment-report.pdf", max_length=180)


# --------------------------------------------------
# RESEND HTTPS API CONFIGURATION
# --------------------------------------------------

RESEND_API_URL = "https://api.resend.com/emails"


def get_resend_settings():
    """Read the Resend API key and sender address from the environment."""
    api_key = os.getenv("RESEND_API_KEY", "").strip()
    from_email = os.getenv("RESEND_FROM", "CardioPulse <onboarding@resend.dev>").strip()

    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="Email delivery is not configured. Set RESEND_API_KEY in the backend environment.",
        )
    if not from_email:
        raise HTTPException(
            status_code=503,
            detail="Email delivery is not configured. Set RESEND_FROM in the backend environment.",
        )
    return api_key, from_email


def email_is_configured():
    """Check whether Resend credentials exist without exposing their contents."""
    return bool(
        os.getenv("RESEND_API_KEY", "").strip()
        and os.getenv("RESEND_FROM", "CardioPulse <onboarding@resend.dev>").strip()
    )


def clean_attachment_filename(filename: str) -> str:
    """Remove path components and unsafe characters from the attachment name."""
    cleaned = Path(filename or "CardioPulse-assessment-report.pdf").name
    cleaned = re.sub(r"[\r\n\x00]", "", cleaned).strip()
    cleaned = re.sub(r"[^A-Za-z0-9._ -]", "_", cleaned)
    if not cleaned:
        cleaned = "CardioPulse-assessment-report.pdf"
    if not cleaned.lower().endswith(".pdf"):
        cleaned += ".pdf"
    return cleaned[:180]


# --------------------------------------------------
# ROOT AND HEALTH CHECK
# --------------------------------------------------

@app.get("/")
def root():
    return {
        "application": "CardioPulse API",
        "version": app.version,
        "status": "running",
        "health_endpoint": "/api/health",
        "docs_endpoint": "/docs",
    }


@app.get("/api/health")
def health():
    result = {
        "application": "CardioPulse API",
        "status": "ok",
        "model_available": False,
        "model_loaded": False,
        "email_configured": email_is_configured(),
        "email_provider": "Resend HTTPS API" if email_is_configured() else "Resend not configured",
        "cors_allowed_origins": get_allowed_origins(),
    }
    try:
        bundle = load_model_bundle()
        result.update({
            "model_available": True,
            "model_loaded": True,
            "model_name": bundle.get("model_name", "UCI classifier"),
            "model_threshold": float(bundle["threshold"]),
            "model_path": str(MODEL_PATH),
        })
    except Exception as exc:
        logger.exception("Health check: model loading failed")
        result.update({
            "status": "degraded",
            "model_error": str(exc),
            "model_path": str(MODEL_PATH),
        })
    return result


# --------------------------------------------------
# PREDICTION ENDPOINT
# --------------------------------------------------

@app.post("/api/predict")
def predict(payload: PredictionInput):
    try:
        bundle = load_model_bundle()
        model = bundle["model"]
        threshold = float(bundle["threshold"])
        feature_names = bundle["feature_names"]
        input_data = payload.model_dump()

        # Map model feature names to the corresponding API request names.
        # The model's original feature order is preserved exactly.
        model_row = {}
        missing_features = []
        for model_feature in feature_names:
            api_feature = MODEL_TO_API_FEATURE.get(model_feature, model_feature)
            if api_feature not in input_data:
                missing_features.append(api_feature)
            else:
                model_row[model_feature] = input_data[api_feature]
        if missing_features:
            raise ValueError(f"Missing input features: {missing_features}")

        row = pd.DataFrame([model_row], columns=feature_names)
        probabilities = model.predict_proba(row)
        classes = list(model.classes_)
        if 1 not in classes:
            raise ValueError("Positive class (1) was not found in model classes_.")

        positive_index = classes.index(1)
        probability = float(probabilities[0, positive_index])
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
                "Educational result only. This is not a diagnosis or a substitute for professional medical care."
            ),
        }
    except FileNotFoundError as exc:
        logger.exception("Prediction failed: model missing")
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Prediction failed")
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(exc)}") from exc


# --------------------------------------------------
# SEND PDF REPORT - RESEND HTTPS API
# --------------------------------------------------

@app.post("/api/send-report")
def send_report(payload: EmailReportInput):
    """Validate a generated PDF and send it as an attachment via Resend HTTPS API."""
    api_key, from_email = get_resend_settings()

    # Accept raw base64 or a data URL such as data:application/pdf;base64,...
    encoded_pdf = payload.pdf_base64.strip()
    if encoded_pdf.startswith("data:"):
        try:
            encoded_pdf = encoded_pdf.split(",", 1)[1]
        except IndexError as exc:
            raise HTTPException(status_code=400, detail="Invalid PDF data URL.") from exc

    try:
        pdf_bytes = base64.b64decode(encoded_pdf, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(status_code=400, detail="Invalid PDF attachment encoding.") from exc

    if not pdf_bytes.startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="The attachment is not a valid PDF file.")
    if len(pdf_bytes) > 4 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="PDF must be smaller than 4 MB for reliable inline email delivery.",
        )

    filename = clean_attachment_filename(payload.filename)
    request_body = {
        "from": from_email,
        "to": [str(payload.to_email)],
        "subject": payload.subject.strip() or "Your CardioPulse assessment report",
        "text": payload.message.strip() or "Your CardioPulse educational assessment report is attached.",
        "attachments": [
            {
                "filename": filename,
                "content": encoded_pdf,
                "content_type": "application/pdf",
            }
        ],
    }

    request = urllib.request.Request(
        RESEND_API_URL,
        data=json.dumps(request_body).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            # Identify this backend clearly to Cloudflare's browser-signature
            # protection instead of using urllib's default Python-urllib value.
            "User-Agent": "CardioPulse/1.3 (https://cardio-pulse-two.vercel.app; email delivery)",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            response_text = response.read().decode("utf-8", errors="replace")
            response_data = json.loads(response_text) if response_text else {}

        email_id = response_data.get("id") if isinstance(response_data, dict) else None
        if not email_id:
            logger.error("Resend API returned an unexpected success response: %s", response_text[:1000])
            raise HTTPException(
                status_code=502,
                detail="The email provider returned an unexpected response. Check the backend logs.",
            )

        logger.info("CardioPulse report accepted by Resend. Email ID: %s", email_id)
        return {
            "sent": True,
            "message": "Report accepted by the email provider.",
            "email_id": email_id,
            "filename": filename,
        }

    except urllib.error.HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")
        logger.error("Resend API error (HTTP %s): %s", exc.code, error_body[:2000])
        try:
            provider_error = json.loads(error_body)
            detail = provider_error.get("message") or provider_error.get("name") or error_body
        except json.JSONDecodeError:
            detail = error_body or str(exc)
        raise HTTPException(
            status_code=502,
            detail=f"Email provider rejected the request (HTTP {exc.code}): {str(detail)[:700]}",
        ) from exc

    except urllib.error.URLError as exc:
        logger.exception("Could not connect to Resend HTTPS API")
        raise HTTPException(
            status_code=502,
            detail="Could not connect to the email provider over HTTPS. Check backend network access and logs.",
        ) from exc

    except TimeoutError as exc:
        logger.exception("Resend API request timed out")
        raise HTTPException(
            status_code=504,
            detail="The email provider request timed out. Please try again.",
        ) from exc

    except HTTPException:
        raise

    except Exception as exc:
        logger.exception("Unexpected Resend email delivery failure")
        raise HTTPException(
            status_code=500,
            detail="An unexpected error occurred while sending the report. Check the backend logs.",
        ) from exc

