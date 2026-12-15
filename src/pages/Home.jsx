import { Link } from "react-router-dom";
import { ShieldCheck, ChartNoAxesCombined, HeartPulse, ArrowRight, Activity } from "lucide-react";

function EcgTrace() {
  return (
    <svg viewBox="0 0 440 112" role="img" aria-label="Illustrative electrocardiogram trace">
      <path className="ecg-grid" d="M0 28H440M0 56H440M0 84H440M55 0V112M110 0V112M165 0V112M220 0V112M275 0V112M330 0V112M385 0V112" />
      <path className="ecg-trace" d="M0 58H72L85 56L96 59L108 57L118 58L130 58L140 56L149 58L158 57L168 58L177 57L185 58L195 58L204 56L211 58L218 57L226 58L234 58L242 54L248 61L254 57L263 58L272 58L283 54L291 60L299 57L308 58L320 58L329 50L336 66L342 20L350 91L359 47L366 61L373 57L382 58L393 58L402 55L412 58H440" />
      <path className="ecg-trace" d="M329 50L336 66L342 20L350 91L359 47L366 61" />
    </svg>
  );
}

export default function Home() {
  return <div className="page">
    <section className="hero">
      <div className="hero-copy">
        <span className="eyebrow">Heart health assessment</span>
        <h1>Explore what a <span className="accent-blue">heart-health model</span> can <span>tell you</span></h1>
        <p>CardioPulse demonstrates how health data from the UCI Heart Disease dataset moves through a machine-learning classification workflow.</p>
        <div className="hero-actions"><Link className="button button-primary" to="/assessment">Start assessment <ArrowRight size={17}/></Link><Link className="button button-secondary" to="/library">Read the health library</Link></div>
        <p className="small-note">For personal health concerns, speak with a qualified healthcare professional.</p>
      </div>
      <div className="hero-panel">
        <div className="workflow-head"><h2>Assessment workflow</h2></div>
        <div className="ecg-frame"><EcgTrace /></div>
        <div className="workflow-caption"><Activity size={16}/><span>Illustrative ECG trace · not patient data</span></div>
        <div className="pulse-line"></div>
        <p>Enter dataset fields, review the model output and read general heart-health guidance.</p>
        <div className="mini-stats"><div><strong>13</strong><span>Input fields</span></div><div><strong>ML</strong><span>Classifier</span></div><div><strong>PDF</strong><span>Report export</span></div></div>
      </div>
    </section>
    <section className="feature-grid">
      <article className="feature-card"><ShieldCheck/><h3>Know the limits</h3><p>See what this educational model can and cannot tell you.</p></article>
      <article className="feature-card"><ChartNoAxesCombined/><h3>Review the result</h3><p>Explore the classifier output and its probability estimate.</p></article>
      <article className="feature-card"><HeartPulse/><h3>Find general guidance</h3><p>Read heart-health information and safety guidance.</p></article>
    </section>
  </div>;
}
