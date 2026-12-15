
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase, supabaseConfigured } from "../lib/supabase";

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || ""
).replace(/\/+$/, "");

const RESULT_STORAGE_KEY = "cardiopulse-latest-result";

const fields = [
  { key: "age", label: "Age (years)", defaultValue: 29, min: 1, max: 110 },
  { key: "sex", label: "Sex code (1 = male, 0 = female)", defaultValue: 1, min: 0, max: 1 },
  { key: "cp", label: "Chest pain type (1–4)", defaultValue: 1, min: 1, max: 4 },
  { key: "trestbps", label: "Resting blood pressure (mm Hg)", defaultValue: 120, min: 60, max: 250 },
  { key: "chol", label: "Serum cholesterol (mg/dl)", defaultValue: 200, min: 80, max: 700 },
  { key: "fbs", label: "Fasting blood sugar > 120 mg/dl (1 = yes)", defaultValue: 0, min: 0, max: 1 },
  { key: "restecg", label: "Resting ECG code (0–2)", defaultValue: 0, min: 0, max: 2 },
  { key: "thalachh", label: "Maximum heart rate achieved", defaultValue: 150, min: 50, max: 250 },
  { key: "exang", label: "Exercise-induced angina (1 = yes)", defaultValue: 0, min: 0, max: 1 },
  { key: "oldpeak", label: "ST depression (oldpeak)", defaultValue: 1, min: 0, max: 10, step: "any" },
  { key: "slope", label: "ST segment slope code (1–3)", defaultValue: 1, min: 1, max: 3 },
  { key: "ca", label: "Number of major vessels (0–3)", defaultValue: 0, min: 0, max: 3 },
  { key: "thal", label: "Thalassemia code (3, 6 or 7)", defaultValue: 3, min: 3, max: 7 }
];

export default function Assessment({ session }) {
  const navigate = useNavigate();

  const [values, setValues] = useState(
    Object.fromEntries(fields.map((field) => [
      field.key,
      String(field.defaultValue)
    ]))
  );

  const [symptoms, setSymptoms] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function handleChange(event) {
    const { name, value } = event.target;

    setValues((previous) => ({
      ...previous,
      [name]: value
    }));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");

    if (!API_BASE_URL) {
      setError(
        "The prediction API URL is not configured. Set VITE_API_URL in your Vercel environment variables and redeploy."
      );
      return;
    }

    const payload = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        key,
        Number(value)
      ])
    );

    if (Object.values(payload).some((value) => !Number.isFinite(value))) {
      setError("Please enter valid numeric values in all fields.");
      return;
    }

    if (![3, 6, 7].includes(payload.thal)) {
      setError("Thalassemia code must be 3, 6 or 7.");
      return;
    }

    setBusy(true);

    try {
      const response = await fetch(`${API_BASE_URL}/predict`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const responseText = await response.text();

      let data;

      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        throw new Error(
          "The prediction server returned an invalid response. Please check the backend deployment."
        );
      }

      if (!response.ok) {
        throw new Error(
          data.detail || data.message || `Prediction failed (${response.status}).`
        );
      }

      if (
        typeof data.prediction !== "number" ||
        ![0, 1].includes(data.prediction)
      ) {
        throw new Error(
          "The prediction server did not return a valid prediction."
        );
      }

      const result = {
        ...data,
        inputs: payload,
        symptoms: symptoms.trim(),
        created_at: new Date().toISOString()
      };

      // Save before navigating so Results.jsx can retrieve it.
      sessionStorage.setItem(
        RESULT_STORAGE_KEY,
        JSON.stringify(result)
      );

      // Save to Supabase when a user is signed in.
      // A history-saving error should not prevent viewing the result.
      if (session?.user?.id && supabaseConfigured) {
        const { error: dbError } = await supabase
          .from("assessments")
          .insert({
            user_id: session.user.id,
            inputs: {
              ...payload,
              symptoms: symptoms.trim()
            },
            prediction: data.prediction,
            probability: data.probability,
            model_name: data.model_name
          });

        if (dbError) {
          console.warn("Assessment history save failed:", dbError.message);
        }
      }

      navigate("/results");
    } catch (err) {
      setError(
        err.message || "Something went wrong while generating your result."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page narrow">
      <h1>Heart Health Assessment</h1>
      <p>
        Enter the requested health measurements to generate an
        educational machine-learning result.
      </p>

      <form onSubmit={submit}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: "22px",
            padding: "28px",
            border: "1px solid #303b4c",
            borderRadius: "16px",
            background: "#151d2a"
          }}
        >
          {fields.map((field) => (
            <label
              key={field.key}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "9px",
                color: "#cbd5e1"
              }}
            >
              <span>{field.label}</span>

              <input
                type="number"
                name={field.key}
                value={values[field.key]}
                min={field.min}
                max={field.max}
                step={field.step || 1}
                required
                onChange={handleChange}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "15px",
                  borderRadius: "10px",
                  border: "1px solid #354155",
                  background: "#0d1420",
                  color: "#ffffff",
                  fontSize: "16px"
                }}
              />
            </label>
          ))}

          <label
            style={{
              gridColumn: "1 / -1",
              display: "flex",
              flexDirection: "column",
              gap: "9px",
              color: "#cbd5e1"
            }}
          >
            <span>Symptoms you are currently experiencing (optional)</span>

            <textarea
              value={symptoms}
              onChange={(event) => setSymptoms(event.target.value)}
              rows={4}
              placeholder="For example: chest discomfort, shortness of breath, unusual fatigue or dizziness."
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "15px",
                borderRadius: "10px",
                border: "1px solid #354155",
                background: "#0d1420",
                color: "#ffffff",
                fontSize: "16px",
                resize: "vertical"
              }}
            />
          </label>

          {error && (
            <div
              role="alert"
              style={{
                gridColumn: "1 / -1",
                padding: "13px",
                borderRadius: "9px",
                background: "#451d28",
                color: "#fecaca"
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            style={{
              gridColumn: "1 / -1",
              padding: "15px",
              border: "none",
              borderRadius: "10px",
              background: busy ? "#64748b" : "#4778ed",
              color: "#ffffff",
              fontSize: "16px",
              fontWeight: 600,
              cursor: busy ? "not-allowed" : "pointer"
            }}
          >
            {busy ? "Analyzing..." : "Generate educational result"}
          </button>
        </div>
      </form>

    </main>
  );
}
