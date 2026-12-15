import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity } from "lucide-react";
import { supabase, supabaseConfigured } from "../lib/supabase";

const API_BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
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
  const [values, setValues] = useState(Object.fromEntries(fields.map(field => [field.key, String(field.defaultValue)])));
  const [symptoms, setSymptoms] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function handleChange(event) {
    const { name, value } = event.target;
    setValues(previous => ({ ...previous, [name]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");

    if (!API_BASE_URL) {
      setError("The prediction API URL is not configured. Set VITE_API_URL in your Vercel environment variables and redeploy.");
      return;
    }

    const payload = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Number(value)]));
    if (Object.values(payload).some(value => !Number.isFinite(value))) {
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const responseText = await response.text();
      let data;
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        throw new Error("The prediction server returned an invalid response. Please check the backend deployment.");
      }
      if (!response.ok) throw new Error(data.detail || data.message || `Prediction failed (${response.status}).`);
      if (typeof data.prediction !== "number" || ![0, 1].includes(data.prediction)) {
        throw new Error("The prediction server did not return a valid prediction.");
      }

      const result = { ...data, inputs: payload, symptoms: symptoms.trim(), created_at: new Date().toISOString() };
      sessionStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify(result));

      if (session?.user?.id && supabaseConfigured) {
        const { error: dbError } = await supabase.from("assessments").insert({
          user_id: session.user.id,
          inputs: { ...payload, symptoms: symptoms.trim() },
          prediction: data.prediction,
          probability: data.probability,
          model_name: data.model_name
        });
        if (dbError) console.warn("Assessment history save failed:", dbError.message);
      }
      navigate("/results");
    } catch (err) {
      setError(err.message || "Something went wrong while generating your result.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page narrow">
      <div className="page-heading">
        <span className="eyebrow"><Activity size={15} aria-hidden="true"/> Assessment</span>
        <h1>Heart health assessment</h1>
        <p>Enter the requested health measurements to generate an educational machine-learning result.</p>
      </div>
      <form onSubmit={submit}>
        <div className="assessment-card">
          {fields.map(field => (
            <label className="field" key={field.key}>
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
              />
            </label>
          ))}
          <label className="field field-wide">
            <span>Symptoms you are currently experiencing (optional)</span>
            <textarea
              value={symptoms}
              onChange={event => setSymptoms(event.target.value)}
              rows={4}
              placeholder="For example: chest discomfort, shortness of breath, unusual fatigue or dizziness."
            />
          </label>
          {error && <div className="error-text" role="alert">{error}</div>}
          <button className="button button-primary assessment-submit" type="submit" disabled={busy}>
            {busy ? "Analyzing…" : "Generate educational result"}
          </button>
        </div>
      </form>
    </div>
  );
}
