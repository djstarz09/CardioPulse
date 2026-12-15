# PulsePath — Heart-health ML demonstration

PulsePath is a React/Vite frontend with a FastAPI prediction API, a Jupyter training notebook, optional Supabase authentication/history, browser-generated PDF reports, and optional Resend email delivery.

> **Medical limitation:** This is an educational machine-learning demonstration based on the historical UCI Heart Disease dataset. It is not a diagnostic device, does not estimate an individual's future risk, and must not be used to make medical decisions. A model probability is not a clinically calibrated personal risk.

## Project layout

```text
PulsePath_Complete_Project/
├── api/
│   ├── __init__.py
│   ├── index.py
│   └── model_bundle.joblib
├── notebooks/
│   ├── pulsepath_stacking_pipeline.ipynb
│   └── models/
│       ├── best_stacking_classifier.joblib
│       └── model_bundle.joblib
├── src/
├── supabase/schema.sql
├── .env.example
├── .python-version
├── package.json
├── requirements.txt
├── requirements-dev.txt
├── vercel.json
└── vite.config.js
```

The `api/model_bundle.joblib` file is the model artifact loaded by FastAPI and Vercel. It is included in this ZIP. The artifact was serialized with **scikit-learn 1.9.1**, so the Python runtime dependencies pin that exact version.

## 1. Local setup (Windows PowerShell)

Install Python 3.12 and Node.js 20 or newer. Keep any other Python installations; PulsePath uses its own virtual environment.

From the extracted project root:

```powershell
py -3.12 -m venv .venv312
.\.venv312\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
npm ci
```

Verify the environment and model:

```powershell
python --version
python -c "import sklearn; print('scikit-learn:', sklearn.__version__)"
python scripts/verify_model.py
```

Expected versions:
- Python `3.12.x`
- scikit-learn `1.9.1`

Do not load this model with scikit-learn 1.10.0. Scikit-learn does not guarantee cross-version compatibility for persisted estimators.

### Start the backend

Terminal 1:

```powershell
.\.venv312\Scripts\Activate.ps1
uvicorn api.index:app --reload --port 8000
```

Check:
- API root: http://127.0.0.1:8000/
- Model health: http://127.0.0.1:8000/api/health
- Interactive API docs: http://127.0.0.1:8000/docs

The health response should report `model_available: true` and `model_loaded: true`, and both training/runtime scikit-learn versions should be `1.9.1`.

### Start the frontend

Terminal 2, from the same project root:

```powershell
npm run dev
```

Open the Vite URL printed in the terminal (normally http://localhost:5173). Vite proxies `/api` calls to FastAPI on port 8000. Keep both terminals running.

## 2. Retrain the model (optional)

The checked-in model can be used as-is with the pinned dependencies. To retrain:

```powershell
python -m pip install -r requirements-dev.txt
python -m ipykernel install --user --name pulsepath312 --display-name "Python (PulsePath 3.12)"
```

Open `notebooks/pulsepath_stacking_pipeline.ipynb` in VS Code/Jupyter and select **Python (PulsePath 3.12)**. Run all cells from the project root. The notebook fetches UCI dataset ID 45, preprocesses it, compares individual classifiers, trains the stacking classifiers, selects the validation threshold, evaluates the held-out test set, and exports the bundle to:
- `api/model_bundle.joblib` (runtime/deployment)
- `notebooks/models/best_stacking_classifier.joblib`
- `artifacts/best_stacking_classifier.joblib` (local research output; ignored by Git)

The notebook checks that its scikit-learn version is `1.9.1` and reloads the exact API artifact before declaring verification successful.

## 3. Supabase login and assessment history (optional)

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL Editor.
3. Copy `.env.example` to `.env.local`.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` using your Supabase project URL and publishable/anon key.
5. Restart the Vite dev server.

Without these values, the assessment demo and PDF download remain usable, but sign-in and cloud history are not enabled. Row Level Security policies in the SQL schema restrict each user's history to their own account.

## 4. PDF email delivery (optional)

PDF generation/download happens in the browser. Email delivery uses Resend and requires:
- `RESEND_API_KEY`
- `REPORT_FROM_EMAIL` (a sender/domain verified with Resend)

For local development, place these in the server environment before starting Uvicorn. For Vercel, add them under **Project → Settings → Environment Variables**. Never prefix these server secrets with `VITE_` and never commit them.

## 5. Deploy to Vercel

This project uses Vercel's Python runtime for FastAPI and Vite for the frontend. The root `.python-version` pins Python 3.12, matching the model's training environment.

1. Extract the ZIP and push the contents of the `PulsePath_Complete_Project` folder to a new GitHub repository. Include `api/model_bundle.joblib`; it is required at runtime.
2. In Vercel, import that repository.
3. Set the project Root Directory to `./`.
4. Framework preset: Vite (if Vercel does not detect it automatically).
5. Build command: `npm run build`.
6. Output directory: `dist`.
7. Install command: `npm ci` (Vercel installs Python packages from `requirements.txt` for the Python function).
8. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` if you want login/history.
9. Add `RESEND_API_KEY` and `REPORT_FROM_EMAIL` if you want email delivery.
10. Deploy and check `https://YOUR-DEPLOYMENT.vercel.app/api/health`.

The health endpoint must report `model_loaded: true` before you test a prediction. The API loads `api/model_bundle.joblib`, not the notebook's separate research artifact.

## Troubleshooting

- **Model version mismatch:** activate `.venv312`, verify `scikit-learn==1.9.1`, and reinstall from `requirements.txt`.
- **Model file missing:** ensure `api/model_bundle.joblib` is present in the repository and was not removed by Git.
- **`ECONNREFUSED 127.0.0.1:8000`:** start FastAPI in a separate terminal and keep it running while using Vite.
- **Login/history unavailable:** configure Supabase environment variables and run the SQL schema.
- **Email unavailable:** configure the two Resend server-side environment variables.
- **Prediction returns validation error:** use the input ranges shown in the assessment form; the UI's `thalachh` field is mapped to the model's normalized `thalach` feature.


## Result-specific reports

PulsePath generates separate result guidance and PDF reports for the two model classes. The no-heart-disease-class report includes symptoms entered by the user, a note to consult a doctor if symptoms are present, precautions, diet guidance and activity guidance. The heart-disease-class report prioritizes medical follow-up, warning signs, diet guidance, clinician-approved activity and precautions. Both reports state that the model output is not a diagnosis and cannot rule heart disease in or out. Symptom text is collected separately and is not passed as a model feature.


## Result-specific guidance and PDF reports

- The assessment form has an optional symptoms field. Symptom text is stored with the assessment result/history and is not submitted as a machine-learning feature.
- A no-heart-disease-class result has a distinct report covering symptoms entered, when to consult a doctor, precautions, diet and activity guidance. It explicitly states that this model class does not rule out heart disease.
- A heart-disease-class result has a separate report prioritizing doctor follow-up, warning signs, diet, clinician-approved activity and precautions.
- Downloaded and emailed PDFs use result-specific filenames. Both are educational outputs, not diagnoses.
