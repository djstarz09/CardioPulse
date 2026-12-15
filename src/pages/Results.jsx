
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { jsPDF } from "jspdf";
import {
  Download,
  Mail,
  AlertTriangle,
  CheckCircle2,
  Stethoscope,
  HeartPulse,
  ShieldCheck,
  Activity,
  Utensils
} from "lucide-react";
import { getGeneralGuidance } from "../lib/recommendations";

// FastAPI backend base URL. Configure VITE_API_URL in your frontend environment.
const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "https://cardiopulse-backend-fre5.onrender.com/api"
).replace(/\/+$/, "");

// --------------------------------------------------
// PDF DESIGN SYSTEM
// --------------------------------------------------

const COLORS = {
  navy: [20, 39, 68],
  blue: [63, 105, 207],
  text: [48, 59, 75],
  muted: [110, 123, 140],
  light: [244, 247, 251],
  border: [225, 231, 239],
  white: [255, 255, 255],
  paleBlue: [237, 244, 255]
};

function makePdf(result, guidance) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4"
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const bottom = 273;
  let y = 48;

  const positive = Number(result.prediction) === 1;
  const accent = COLORS.blue;

  const generated = new Date(
    result.created_at || Date.now()
  ).toLocaleString();

  const probability = Math.max(
    0,
    Math.min(100, Number(result.probability || 0) * 100)
  );

  function setTextColor(color) {
    doc.setTextColor(...color);
  }

  function setFillColor(color) {
    doc.setFillColor(...color);
  }

  function setDrawColor(color) {
    doc.setDrawColor(...color);
  }

  function addPageIfNeeded(height = 12) {
    if (y + height > bottom) {
      doc.addPage();
      y = 48;
    }
  }

  function textBlock(text, options = {}) {
    const {
      size = 9.5,
      color = COLORS.text,
      bold = false,
      indent = 0,
      width = contentWidth,
      gap = 4
    } = options;

    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    setTextColor(color);

    const lines = doc.splitTextToSize(
      String(text ?? ""),
      width - indent
    );

    const lineHeight = size * 0.48 + 1.5;
    const totalHeight = lines.length * lineHeight + gap;

    addPageIfNeeded(totalHeight);

    doc.text(lines, margin + indent, y);
    y += totalHeight;

    doc.setFont("helvetica", "normal");
    setTextColor(COLORS.text);
  }

  function heading(title, icon = "") {
    addPageIfNeeded(17);

    setFillColor(COLORS.light);
    doc.roundedRect(
      margin,
      y - 5,
      contentWidth,
      11,
      2,
      2,
      "F"
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    setTextColor(COLORS.navy);

    doc.text(`${icon ? icon + "  " : ""}${title}`, margin + 4, y + 2);

    y += 15;
  }

  function bulletList(items = []) {
    items.forEach(item => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.2);

      const lines = doc.splitTextToSize(
        String(item),
        contentWidth - 12
      );

      const lineHeight = 5.5;
      const height = lines.length * lineHeight + 4;

      addPageIfNeeded(height);

      setFillColor(accent);
      doc.circle(margin + 2.5, y - 1, 1, "F");

      setTextColor(COLORS.text);
      doc.text(lines, margin + 8, y);

      y += height;
    });
  }

  function informationCard(title, message, color = COLORS.blue) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);

    const titleLines = doc.splitTextToSize(title, contentWidth - 12);
    const messageLines = doc.splitTextToSize(
      String(message || ""),
      contentWidth - 12
    );

    const height =
      10 +
      titleLines.length * 5 +
      messageLines.length * 5 +
      8;

    addPageIfNeeded(height + 5);

    setFillColor(COLORS.light);
    setDrawColor(COLORS.border);

    doc.roundedRect(
      margin,
      y - 4,
      contentWidth,
      height,
      2,
      2,
      "FD"
    );

    setFillColor(color);
    doc.roundedRect(
      margin,
      y - 4,
      2,
      height,
      1,
      1,
      "F"
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    setTextColor(color);

    doc.text(titleLines, margin + 7, y + 3);

    y += titleLines.length * 5 + 3;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    setTextColor(COLORS.text);

    doc.text(messageLines, margin + 7, y + 2);

    y += messageLines.length * 5 + 10;
  }

  // --------------------------------------------------
  // PAGE HEADER AND FOOTER
  // --------------------------------------------------

  function decoratePages() {
    const totalPages = doc.internal.getNumberOfPages();

    for (let page = 1; page <= totalPages; page++) {
      doc.setPage(page);

      // Top brand bar
      setFillColor(COLORS.navy);
      doc.rect(0, 0, pageWidth, 31, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(17);
      setTextColor(COLORS.white);

      doc.text("CardioPulse", margin, 14);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      setTextColor([208, 220, 237]);

      doc.text(
        "HEART HEALTH ASSESSMENT REPORT",
        margin,
        21
      );

      doc.text(
        "EDUCATIONAL REPORT",
        pageWidth - margin,
        14,
        { align: "right" }
      );

      // Footer
      setDrawColor(COLORS.border);
      doc.setLineWidth(0.3);
      doc.line(margin, 282, pageWidth - margin, 282);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      setTextColor(COLORS.muted);

      doc.text(
        "CardioPulse | Educational information only - not a medical diagnosis",
        margin,
        289
      );

      doc.text(
        `Page ${page} of ${totalPages}`,
        pageWidth - margin,
        289,
        { align: "right" }
      );
    }
  }

  // --------------------------------------------------
  // REPORT CONTENT
  // --------------------------------------------------

  // Report title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  setTextColor(COLORS.navy);

  doc.text(
    positive
      ? "Heart-Disease Class Report"
      : "Heart Health Awareness Report",
    margin,
    y
  );

  y += 9;

  textBlock(`Generated: ${generated}`, {
    size: 8,
    color: COLORS.muted,
    gap: 2
  });


  // Result summary card
  addPageIfNeeded(45);

  const cardY = y - 2;

  setFillColor(COLORS.paleBlue);
  setDrawColor([196, 211, 240]);

  doc.roundedRect(
    margin,
    cardY,
    contentWidth,
    37,
    3,
    3,
    "FD"
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  setTextColor(COLORS.blue);

  doc.text(
    positive
      ? "HEART-DISEASE CLASS"
      : "NO-HEART-DISEASE CLASS",
    margin + 6,
    cardY + 10
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  setTextColor(COLORS.text);

  doc.text(
    "Machine-learning classification",
    margin + 6,
    cardY + 17
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(19);
  setTextColor(COLORS.navy);

  doc.text(
    `${probability.toFixed(1)}%`,
    pageWidth - margin - 6,
    cardY + 14,
    { align: "right" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  setTextColor(COLORS.muted);

  doc.text(
    "Positive-class probability",
    pageWidth - margin - 6,
    cardY + 21,
    { align: "right" }
  );

  // Probability bar
  setFillColor([222, 229, 238]);
  doc.roundedRect(
    margin + 6,
    cardY + 27,
    contentWidth - 12,
    3,
    1,
    1,
    "F"
  );

  setFillColor(accent);
  if (probability > 0) {
    doc.roundedRect(
      margin + 6,
      cardY + 27,
      (contentWidth - 12) * probability / 100,
      3,
      1,
      1,
      "F"
    );
  }

  y = cardY + 45;

  textBlock(
    `Classification threshold: ${(Number(result.threshold ?? 0.5) * 100).toFixed(1)}%`,
    {
      size: 8,
      color: COLORS.muted,
      gap: 5
    }
  );

  if (positive) {
    // HEART-DISEASE CLASS REPORT

    informationCard(
      "Medical follow-up recommended",
      guidance.warning,
      COLORS.blue
    );

    informationCard(
      "Please read",
      guidance.note,
      COLORS.blue
    );

    if (result.symptoms || guidance.symptoms) {
      heading("Symptoms recorded");
      textBlock(result.symptoms || guidance.symptoms);
    }

    heading("Diet and nutrition guidance", "01");
    bulletList(guidance.diet);

    heading("Exercise and physical activity", "02");
    bulletList(guidance.activity);

    heading("Precautions", "03");
    bulletList(guidance.precautions);

  } else {
    // NO-HEART-DISEASE CLASS REPORT

    informationCard(
      "Understanding your result",
      guidance.note,
      COLORS.blue
    );

    heading("Symptoms recorded in your assessment");
    textBlock(
      guidance.symptoms || "No symptoms were entered in this assessment."
    );

    informationCard(
      "When to consult a doctor",
      guidance.symptomNote,
      COLORS.blue
    );

    // Important added section
    if (guidance.symptomsToWatch?.length) {
      heading("Heart disease symptoms to watch for", "01");

      textBlock(
        "Learn to recognize these possible warning signs. They do not automatically mean that you have heart disease.",
        { size: 9, color: COLORS.muted }
      );

      bulletList(guidance.symptomsToWatch);

      if (guidance.symptomDisclaimer) {
        informationCard(
          "Remember",
          guidance.symptomDisclaimer,
          COLORS.blue
        );
      }
    }

    heading("Precautions", "02");
    bulletList(guidance.precautions);

    heading("Diet and nutrition guidance", "03");
    bulletList(guidance.diet);

    heading("Exercise and physical activity", "04");
    bulletList(guidance.activity);
  }

  // Emergency section on both reports
  informationCard(
    "EMERGENCY WARNING",
    "If you experience chest pain or pressure, severe or sudden breathlessness, fainting, or sudden/worsening concerning symptoms, seek emergency medical care immediately. Do not wait for another model assessment.",
    COLORS.blue
  );

  informationCard(
    "Final reminder",
    "Follow the advice of a qualified healthcare professional. Do not start, stop or change medication based on this report. This document is intended for educational awareness only.",
    COLORS.blue
  );

  // Add consistent headers and footers to all pages
  decoratePages();

  return doc;
}

// --------------------------------------------------
// RESULTS PAGE
// --------------------------------------------------

export default function Results({ session }) {
  const [email, setEmail] = useState(session?.user?.email || "");
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);

  const result = useMemo(() => {
    try {
      return JSON.parse(
        sessionStorage.getItem("cardiopulse-latest-result") || "null"
      );
    } catch {
      return null;
    }
  }, []);

  if (!result) {
    return (
      <div className="page empty-state">
        <h1>No recent result</h1>
        <p>Complete an assessment to view your report.</p>
        <Link className="button button-primary" to="/assessment">
          Start assessment
        </Link>
      </div>
    );
  }

  const positive = Number(result.prediction) === 1;

  const guidance = getGeneralGuidance(
    result.prediction,
    result.symptoms
  );

  const filename = positive
    ? "CardioPulse-heart-disease-follow-up-report.pdf"
    : "CardioPulse-no-heart-disease-symptom-guidance.pdf";

  function download() {
    makePdf(result, guidance).save(filename);
  }

  async function sendEmail() {
    const recipient = email.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!recipient || !emailPattern.test(recipient)) {
      setStatus("Please enter a valid email address.");
      return;
    }

    if (!API_BASE_URL) {
      setStatus("Backend API URL is not configured.");
      return;
    }

    setSending(true);
    setStatus("Generating your PDF report...");

    try {
      // Use the same PDF generator as the Download PDF button.
      const pdfBase64 = makePdf(result, guidance)
        .output("datauristring")
        .split(",")[1];

      if (!pdfBase64) {
        throw new Error("The PDF could not be generated.");
      }

      setStatus("Sending your report...");

      const response = await fetch(`${API_BASE_URL}/send-report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          to_email: recipient,
          subject: positive
            ? "Your CardioPulse heart-health follow-up report"
            : "Your CardioPulse heart-health result and symptom guidance",
          message:
            "Attached is your CardioPulse educational assessment report. It contains your model result and relevant health-awareness guidance. Please consult a qualified healthcare professional for medical advice.",
          pdf_base64: pdfBase64,
          filename
        })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.detail ||
          data.message ||
          `Email could not be sent. Server returned ${response.status}.`
        );
      }

      setStatus(`PDF report sent successfully to ${recipient}.`);
    } catch (error) {
      console.error("CardioPulse report email error:", error);
      setStatus(error.message || "Unable to send the report. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="page narrow">

      <div className="page-heading">
        <span className="eyebrow">Assessment summary</span>
        <h1>Your result</h1>
        <p>
          Review your result carefully and discuss health concerns
          with a qualified healthcare professional.
        </p>
      </div>

      {/* RESULT SUMMARY */}

      <section className="result-card">

        <div className={`result-icon ${positive ? "result-emphasis" : ""}`}>
          {positive ? <AlertTriangle /> : <CheckCircle2 />}
        </div>

        <h2>
          {positive ? "Heart-disease class" : "No-heart-disease class"}
        </h2>

        <div className="probability">
          {(Number(result.probability || 0) * 100).toFixed(1)}
          <small>%</small>
        </div>

        <p>
          Model probability for the positive class · Threshold{" "}
          {(Number(result.threshold || 0.5) * 100).toFixed(0)}%
        </p>


      </section>

      {/* HEART-DISEASE RESULT */}

      {positive ? (
        <section className="content-card">

          <h2>
            <Stethoscope size={20} />
            Medical follow-up is important
          </h2>

          <p>{guidance.warning}</p>
          <p>{guidance.note}</p>

          {result.symptoms && (
            <div className="guidance-group">
              <h3>Symptoms recorded</h3>
              <p>{result.symptoms}</p>
            </div>
          )}

          <div className="guidance-group">
            <h3>
              <Utensils size={17} /> Diet guidance
            </h3>
            <ul>
              {guidance.diet.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="guidance-group">
            <h3>
              <Activity size={17} /> Exercise and activity guidance
            </h3>
            <ul>
              {guidance.activity.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="guidance-group">
            <h3>
              <ShieldCheck size={17} /> Precautions
            </h3>
            <ul>
              {guidance.precautions.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

        </section>

      ) : (

        /* NO-HEART-DISEASE RESULT */

        <section className="content-card">

          <h2>{guidance.title}</h2>
          <p>{guidance.note}</p>

          <div className="guidance-group">
            <h3>Symptoms recorded</h3>

            <p>
              {guidance.symptoms ||
                "No symptoms were entered in this assessment."}
            </p>

            <p>
              <strong>Note:</strong> {guidance.symptomNote}
            </p>
          </div>

          {guidance.symptomsToWatch?.length > 0 && (
            <div className="guidance-group">
              <h3>
                <HeartPulse size={18} />
                Heart disease symptoms to watch for
              </h3>

              <p>
                Recognizing possible warning signs is important,
                even when your model result is in the
                no-heart-disease class.
              </p>

              <ul>
                {guidance.symptomsToWatch.map(item => (
                  <li key={item}>{item}</li>
                ))}
              </ul>

              {guidance.symptomDisclaimer && (
                <p className="small-note">
                  {guidance.symptomDisclaimer}
                </p>
              )}
            </div>
          )}

          <div className="guidance-group">
            <h3>Precautions</h3>
            <ul>
              {guidance.precautions.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="guidance-group">
            <h3>Diet guidance</h3>
            <ul>
              {guidance.diet.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="guidance-group">
            <h3>Exercise and activity guidance</h3>
            <ul>
              {guidance.activity.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

        </section>
      )}

      {/* REPORT DOWNLOAD AND EMAIL */}

      <section className="content-card">

        <h2>
          Your {positive
            ? "heart-disease follow-up"
            : "heart-health awareness"} report
        </h2>

        <p>
          Your professionally formatted PDF includes the result,
          relevant health information, precautions, diet and
          activity guidance.
        </p>

        <div className="form-actions">
          <button
            className="button button-primary"
            onClick={download}
            type="button"
          >
            <Download size={16} />
            Download PDF
          </button>
        </div>

        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </label>

        <button
          className="button button-secondary full"
          disabled={!email.trim() || sending}
          onClick={sendEmail}
          type="button"
        >
          <Mail size={16} />
          {sending ? "Sending report..." : "Email PDF report"}
        </button>

        {status && (
          <p className="small-note" role="status">
            {status}
          </p>
        )}

      </section>

      <Link to="/assessment" className="text-link">
        Start another assessment →
      </Link>

    </div>
  );
}
