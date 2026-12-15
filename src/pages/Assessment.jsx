
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity } from "lucide-react";
import { supabase, supabaseConfigured } from "../lib/supabase";

const fields = [
  ["age", "Age (years)", "number", 29, 1, 110],
  ["sex", "Sex code (1 = male, 0 = female)", "number", 1, 0, 1],
  ["cp", "Chest pain type (1–4)", "number", 1, 1, 4],
  ["trestbps", "Resting blood pressure (mm Hg)", "number", 120, 60, 250],
  ["chol", "Serum cholesterol (mg/dl)", "number", 200, 80, 700],
  ["fbs", "Fasting blood sugar > 120 mg/dl (1 = yes)", "number", 0, 0, 1],
  ["restecg", "Resting ECG code (0–2)", "number", 0, 0, 2],
  ["thalachh", "Maximum heart rate achieved", "number", 150, 50, 250],
  ["exang", "Exercise-induced angina (1 = yes)", "number", 0, 0, 1],
  ["oldpeak", "ST depression (oldpeak)", "number", 1, 0, 10],
  ["slope", "ST segment slope code (1–3)", "number", 1, 1, 3],
  ["ca", "Number of major vessels (0–3)", "number", 0, 0, 3],
  ["thal", "Thalassemia code (3, 6 or 7)", "number", 3, 3, 7]
];

const API_BASE_URL = import.meta.env.VITE_API_URL?.replace(/\/+$/, "");

export default function Assessment({ session }) {
  const navigate = useNavigate();

  const [values, setValues] = useState(
    Object.fromEntries(fields.map(([key, , , value]) => [key, String(value)]))
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [symptoms, setSymptoms] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      if (!API_BASE_URL) {
        throw new Error("API URL is missing. Check VITE_API_URL in Vercel settings.");
      }

      const payload = Object.fromEntries(
        Object.entries(values).map(([key, value]) => [key, Number(value)])
      );

      if (![3, 6, 7].includes(payload.thal)) {
        throw new Error("Thal code must be 3, 6 or 7.");
      }

      const response = await fetch(`${API_BASE_URL}/predict`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify(payload)
      });

      const responseText = await response.text();

      let data;
      try {
        data = responseText ? JSON.parse(responseText) : null;
      } catch {
        throw new Error(
          `The prediction server returned an invalid response (HTTP ${response.status}).`
        );
      }

      if (!response.ok) {
        throw new Error(
          data?.detail || data?.message || `Prediction failed (HTTP ${response.status}).`
        );
      }

      if (!data || typeof data.prediction !== "number") {
        throw new Error("The prediction server did not return a valid prediction.");
      }

      const result = {
        ...data,
        inputs: payload,
        symptoms: symptoms.trim(),
        created_at: new Date().toISOString()
      };

      // Save before navigating to the Results page.
      sessionStorage.setItem(
        "cardiopulse-latest-result",
        JSON.stringify(result)
      );

      if (session && supabaseConfigured) {
        const { error: dbError } = await supabase
          .from("assessments")
          .insert({
            user_id: session.user.id,
            inputs: { ...payload, symptoms: symptoms.trim() },
            prediction: data.prediction,
            probability: data.probability,
            model_name: data.model_name
          });

        if (dbError) {
          console.warn("History save failed:", dbError.message);
        }
      }

      navigate("/results");
    } catch (error) {
      console.error("Assessment error:", error);
      setError(error.message || "Unable to complete the assessment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page narrow">
      <div className="page-heading">
        <span className="eyebrow">
          <Activity size={15} /> Educational assessment
        </span>
        <h1>Heart health assessment</h1>
        <p>
          Enter values in the same format as the historical UCI training dataset.
        </p>
      </div>

      <form className="form-card" onSubmit={submit}>
        <div className="form-grid">
          {fields.map(([key, label, type, initial, min, max]) => (
            <label className="field" key={key}>
              <span>{label}</span>
              <input
                required
                type={type}
                min={min}
                max={max}
                step="any"
                value={values[key]}
                onChange={(event) =>
                  setValues({ ...values, [key]: event.target.value })
                }
              />
            </label>
          ))}
        </div>

        <label className="field symptoms-field">
          <span>Symptoms you are currently experiencing (optional)</span>
          <textarea
            rows="4"
            value={symptoms}
            onChange={(event) => setSymptoms(event.target.value)}
            placeholder="For example: chest discomfort, shortness of breath, unusual fatigue or dizziness. If symptoms are severe or sudden, seek medical help now rather than waiting for this assessment."
          />
        </label>

        {error && <p className="error-text">{error}</p>}

        <button className="button button-primary full" disabled={busy}>
          {busy ? "Analyzing…" : "Generate educational result"}
        </button>
      </form>

      <p className="small-note">
        Field codes reflect the UCI dataset documentation and may not match
        values used in your local healthcare system.
      </p>
    </div>
  );
}
