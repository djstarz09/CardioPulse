
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const RESULT_STORAGE_KEY = "cardiopulse-latest-result";

function getRecommendations(prediction) {
  if (prediction === 1) {
    return {
      title: "Follow-up is important",
      description:
        "The model classified the submitted information in its heart-disease class. This is not a diagnosis. Arrange a discussion with a qualified healthcare professional to review your measurements and determine whether further evaluation is needed.",
      precautions: [
        "Discuss the result and your health measurements with a healthcare professional.",
        "Do not start, stop, or change medication based on this prediction.",
        "Avoid interpreting this result as confirmation of a heart condition.",
        "Seek urgent medical care for chest pain, severe breathlessness, fainting, or other sudden or severe symptoms."
      ],
      diet: [
        "Discuss a heart-healthy eating pattern with your healthcare professional.",
        "Consider meals with vegetables, fruits, whole grains, beans, and appropriate sources of protein.",
        "Limit highly processed foods and excessive salt where appropriate for your health.",
        "Ask your clinician whether you need individual dietary restrictions."
      ],
      exercise: [
        "Ask your healthcare professional what level of physical activity is safe for you.",
        "Do not begin strenuous exercise solely because of this report.",
        "Stop activity and seek medical advice if you experience chest discomfort, unusual breathlessness, dizziness, or faintness."
      ]
    };
  }

  return {
    title: "No heart-disease class detected by the model",
    description:
      "The model classified the submitted information in its no-heart-disease class. This does not rule out heart disease or guarantee that you are healthy. Discuss symptoms or concerns with a healthcare professional.",
    precautions: [
      "Do not treat this result as medical clearance or a guarantee that no condition is present.",
      "Continue routine health check-ups as recommended by your healthcare professional.",
      "Seek medical evaluation if you have persistent or concerning symptoms.",
      "Seek urgent medical care for chest pain, severe breathlessness, fainting, or other sudden or severe symptoms."
    ],
    diet: [
      "Aim for a balanced eating pattern with vegetables, fruits, whole grains, and suitable protein sources.",
      "Limit excessive salt, added sugar, and highly processed foods.",
      "Choose water regularly and discuss any dietary restrictions with your healthcare professional."
    ],
    exercise: [
      "If you have no medical restrictions, build regular physical activity gradually.",
      "Choose activities appropriate to your current fitness and health.",
      "Stop and seek medical advice if activity causes chest discomfort, unusual breathlessness, dizziness, or faintness."
    ]
  };
}

function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleString();
}

export default function Results() {
  const [result, setResult] = useState(null);

  useEffect(() => {
    try {
      const savedResult = sessionStorage.getItem(RESULT_STORAGE_KEY);

      if (savedResult) {
        const parsed = JSON.parse(savedResult);

        if (
          parsed &&
          typeof parsed.prediction === "number" &&
          [0, 1].includes(parsed.prediction)
        ) {
          setResult(parsed);
        }
      }
    } catch (error) {
      console.error("Could not load the saved assessment result:", error);
      setResult(null);
    }
  }, []);

  if (!result) {
    return (
      <main className="page narrow" style={{ textAlign: "center", padding: "70px 20px" }}>
        <h1>No recent result</h1>
        <p>
          Complete an assessment to view your report.
        </p>
        <Link
          to="/assessment"
          style={{
            display: "inline-block",
            padding: "13px 22px",
            borderRadius: "10px",
            background: "#4778ed",
            color: "#ffffff",
            textDecoration: "none",
            fontWeight: 600
          }}
        >
          Start assessment
        </Link>
      </main>
    );
  }

  const recommendations = getRecommendations(result.prediction);

  const probability =
    typeof result.probability === "number"
      ? `${(result.probability * 100).toFixed(1)}%`
      : "Not provided";

  const inputLabels = {
    age: "Age",
    sex: "Sex code",
    cp: "Chest pain type",
    trestbps: "Resting blood pressure",
    chol: "Serum cholesterol",
    fbs: "Fasting blood sugar",
    restecg: "Resting ECG",
    thalachh: "Maximum heart rate",
    exang: "Exercise-induced angina",
    oldpeak: "ST depression",
    slope: "ST segment slope",
    ca: "Major vessels",
    thal: "Thalassemia code"
  };

  return (
    <main className="page narrow" style={{ paddingBottom: "50px" }}>
      <div
        style={{
          padding: "28px",
          borderRadius: "16px",
          border: "1px solid #303b4c",
          background: "#151d2a"
        }}
      >
        <p style={{ color: "#94a3b8", margin: 0 }}>
          CARDIOPULSE ASSESSMENT REPORT
        </p>

        <h1 style={{ marginBottom: "8px" }}>Your Results</h1>

        <p style={{ color: "#94a3b8" }}>
          Generated: {formatDate(result.created_at)}
        </p>

        <section
          style={{
            padding: "22px",
            marginTop: "24px",
            borderRadius: "12px",
            background: "#0d1420",
            border: "1px solid #354155"
          }}
        >
          <h2 style={{ marginTop: 0 }}>
            {recommendations.title}
          </h2>

          <p style={{ lineHeight: 1.7, color: "#cbd5e1" }}>
            {recommendations.description}
          </p>

          <div style={{ display: "grid", gap: "12px", marginTop: "20px" }}>
            <div>
              <span style={{ color: "#94a3b8" }}>Model classification</span>
              <h3 style={{ margin: "5px 0" }}>
                {result.prediction === 1
                  ? "Heart-disease class (1)"
                  : "No-heart-disease class (0)"}
              </h3>
            </div>

            <div>
              <span style={{ color: "#94a3b8" }}>Model probability returned</span>
              <h3 style={{ margin: "5px 0" }}>{probability}</h3>
            </div>

            {result.model_name && (
              <div>
                <span style={{ color: "#94a3b8" }}>Model used</span>
                <p style={{ margin: "5px 0" }}>{result.model_name}</p>
              </div>
            )}
          </div>
        </section>

        {result.symptoms && (
          <section style={{ marginTop: "28px" }}>
            <h2>Symptoms entered</h2>
            <p style={{ color: "#cbd5e1", lineHeight: 1.7 }}>
              {result.symptoms}
            </p>
          </section>
        )}

        <section style={{ marginTop: "28px" }}>
          <h2>Precautionary measures</h2>
          <ul style={{ lineHeight: 1.9, color: "#cbd5e1", paddingLeft: "22px" }}>
            {recommendations.precautions.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </section>

        <section style={{ marginTop: "28px" }}>
          <h2>Dietary guidance</h2>
          <ul style={{ lineHeight: 1.9, color: "#cbd5e1", paddingLeft: "22px" }}>
            {recommendations.diet.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </section>

        <section style={{ marginTop: "28px" }}>
          <h2>Physical activity guidance</h2>
          <ul style={{ lineHeight: 1.9, color: "#cbd5e1", paddingLeft: "22px" }}>
            {recommendations.exercise.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </section>

        <section style={{ marginTop: "28px" }}>
          <h2>Assessment inputs</h2>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: "12px"
            }}
          >
            {Object.entries(inputLabels).map(([key, label]) => (
              <div
                key={key}
                style={{
                  padding: "12px",
                  borderRadius: "9px",
                  background: "#0d1420"
                }}
              >
                <div style={{ color: "#94a3b8", fontSize: "13px" }}>
                  {label}
                </div>
                <strong>
                  {result.inputs?.[key] ?? "—"}
                </strong>
              </div>
            ))}
          </div>
        </section>


        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            marginTop: "28px"
          }}
        >
          <Link
            to="/assessment"
            style={{
              padding: "13px 20px",
              borderRadius: "9px",
              background: "#4778ed",
              color: "#ffffff",
              textDecoration: "none",
              fontWeight: 600
            }}
          >
            New assessment
          </Link>

          <button
            type="button"
            onClick={() => window.print()}
            style={{
              padding: "13px 20px",
              borderRadius: "9px",
              border: "1px solid #475569",
              background: "transparent",
              color: "#ffffff",
              cursor: "pointer",
              fontWeight: 600
            }}
          >
            Print / Save as PDF
          </button>
        </div>
      </div>
    </main>
  );
}
