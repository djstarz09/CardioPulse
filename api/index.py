import os
import base64
import binascii
import logging
import re
import smtplib
import ssl
from email.message import EmailMessage
from pathlib import Path
from functools import lru_cache

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field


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

    # The training notebook may name maximum heart rate "thalach", while
    # the frontend/API schema uses the equivalent field name "thalachh".
    # Accept that single known alias and map it when building the model row.
    feature_aliases = {"thalach": "thalachh"}
    normalized_features = [feature_aliases.get(name, name) for name in feature_names]
    if (
        set(normalized_features) != set(EXPECTED_FEATURES)
        or len(normalized_features) != len(EXPECTED_FEATURES)
        or len(set(normalized_features)) != len(normalized_features)
    ):
        raise ValueError(
            "Model feature_names do not match the API input schema. "
            f"Expected {EXPECTED_FEATURES}; received {feature_names}."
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
# SMTP CONFIGURATION
# --------------------------------------------------

def get_smtp_settings():
    host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    port_value = os.getenv("SMTP_PORT", "587").strip()
    username = os.getenv("SMTP_USERNAME", "").strip()
    password = os.getenv("SMTP_PASSWORD", "").strip()
    from_email = os.getenv("SMTP_FROM", username).strip()

    missing = []
    if not host:
        missing.append("SMTP_HOST")
    if not username:
        missing.append("SMTP_USERNAME")
    if not password:
        missing.append("SMTP_PASSWORD")
    if not from_email:
        missing.append("SMTP_FROM")
    if missing:
        raise HTTPException(
            status_code=503,
            detail="Email delivery is not configured. Missing environment variables: " + ", ".join(missing),
        )

    try:
        port = int(port_value)
    except ValueError as exc:
        raise HTTPException(status_code=503, detail="SMTP_PORT must be a valid integer.") from exc

    if port not in (25, 465, 587, 2525):
        raise HTTPException(
            status_code=503,
            detail="Unsupported SMTP port. Use 587 (STARTTLS) or 465 (SSL) for Gmail.",
        )
    return host, port, username, password, from_email


def email_is_configured():
    """Check whether required SMTP values exist without exposing their contents."""
    username = os.getenv("SMTP_USERNAME", "").strip()
    password = os.getenv("SMTP_PASSWORD", "").strip()
    from_email = os.getenv("SMTP_FROM", username).strip()
    host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    try:
        port_ok = int(os.getenv("SMTP_PORT", "587")) in (25, 465, 587, 2525)
    except ValueError:
        port_ok = False
    return bool(host and username and password and from_email and port_ok)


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
        "email_provider": "Gmail SMTP" if email_is_configured() else "SMTP not configured",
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

        # Map the API's "thalachh" field to the notebook's "thalach" name
        # when that is what the saved model expects. Preserve training order.
        feature_aliases = {"thalach": "thalachh"}
        missing_features = [
            name for name in feature_names
            if feature_aliases.get(name, name) not in input_data
        ]
        if missing_features:
            raise ValueError(f"Missing input features: {missing_features}")

        row = pd.DataFrame([{
            name: input_data[feature_aliases.get(name, name)]
            for name in feature_names
        }])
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
# SEND PDF REPORT - GMAIL SMTP
# --------------------------------------------------

@app.post("/api/send-report")
def send_report(payload: EmailReportInput):
    """Validate a generated PDF and email it as an attachment via SMTP."""
    host, port, username, password, from_email = get_smtp_settings()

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
    if len(pdf_bytes) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="PDF attachment must be smaller than 8 MB.")

    filename = clean_attachment_filename(payload.filename)
    email = EmailMessage()
    email["From"] = from_email
    email["To"] = str(payload.to_email)
    email["Subject"] = payload.subject.strip() or "Your CardioPulse assessment report"
    email.set_content(payload.message.strip() or "Your CardioPulse educational assessment report is attached.")
    email.add_attachment(
        pdf_bytes,
        maintype="application",
        subtype="pdf",
        filename=filename,
    )

    try:
        if port == 465:
            context = ssl.create_default_context()
            with smtplib.SMTP_SSL(host, port, timeout=30, context=context) as server:
                server.login(username, password)
                server.send_message(email)
        else:
            with smtplib.SMTP(host, port, timeout=30) as server:
                server.ehlo()
                server.starttls(context=ssl.create_default_context())
                server.ehlo()
                server.login(username, password)
                server.send_message(email)

        logger.info("CardioPulse report email sent to %s", str(payload.to_email))
        return {"sent": True, "message": "Report email sent successfully.", "filename": filename}

    except smtplib.SMTPAuthenticationError as exc:
        logger.exception("SMTP authentication failed")
        raise HTTPException(
            status_code=502,
            detail=(
                "Gmail rejected the SMTP login. Verify SMTP_USERNAME and use a valid "
                "16-character Google App Password in SMTP_PASSWORD. Do not use your normal Gmail password."
            ),
        ) from exc
    except smtplib.SMTPRecipientsRefused as exc:
        logger.exception("SMTP recipient was refused")
        raise HTTPException(
            status_code=502,
            detail="The email provider rejected the recipient address. Check the destination email and try again.",
        ) from exc
    except smtplib.SMTPException as exc:
        logger.exception("SMTP server returned an error")
        raise HTTPException(
            status_code=502,
            detail=f"The SMTP server could not send the report. SMTP error: {str(exc)[:300]}",
        ) from exc
    except (TimeoutError, OSError, ssl.SSLError) as exc:
        logger.exception("Could not connect to SMTP server")
        raise HTTPException(
            status_code=502,
            detail="Could not connect to the SMTP server. Check SMTP_HOST, SMTP_PORT, network access and Render logs.",
        ) from exc
    except Exception as exc:
        logger.exception("Unexpected email delivery failure")
        raise HTTPException(
            status_code=500,
            detail="An unexpected error occurred while sending the report. Check the backend logs.",
        ) from exc
