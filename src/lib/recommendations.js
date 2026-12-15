
// General educational information only; this is not a diagnosis or an individualized care plan.
export function getGeneralGuidance(prediction, symptoms = "") {
  const reportedSymptoms = String(symptoms || "").trim();

  if (Number(prediction) === 1) {
    return {
      outcome: "heart-disease",
      title: "The model classified this assessment in the heart-disease class",
      note: "This is a machine-learning result, not a diagnosis. Arrange a prompt appointment with a qualified healthcare professional to review this result, your medical history, symptoms and any tests they consider appropriate. Do not start, stop or change medication based on this report.",
      warning: "Please consult a doctor promptly. If you currently have chest pain or pressure, severe or sudden shortness of breath, fainting, or symptoms that are severe, worsening or sudden, seek emergency medical care immediately.",
      diet: [
        "Choose a balanced eating pattern with vegetables, fruit, whole grains, beans, lentils, nuts and other minimally processed foods.",
        "Limit excess salt, highly processed foods, and foods high in saturated or trans fats.",
        "Prefer water and unsweetened drinks; limit sugary drinks.",
        "Discuss any special diet, fluid or salt restriction with your clinician, especially if you have another medical condition."
      ],
      activity: [
        "Ask your doctor whether exercise is safe for you and what type and intensity are appropriate before starting or increasing activity.",
        "Do not begin strenuous workouts until you have received medical guidance.",
        "If your clinician says activity is appropriate, follow their plan and stop immediately if you experience chest discomfort, unusual breathlessness, dizziness or faintness."
      ],
      precautions: [
        "Arrange medical follow-up and take this report with you; a clinician must interpret it alongside examination and appropriate tests.",
        "Do not use this model result to self-diagnose or make medication decisions.",
        "Keep a record of symptoms, when they occur, how long they last and what brings them on.",
        "Seek emergency help for chest pain/pressure, severe breathlessness, fainting or sudden/worsening concerning symptoms."
      ]
    };
  }

  return {
    outcome: "no-heart-disease",
    title: "The model classified this assessment in the no-heart-disease class",
    note: "This result does not prove that your heart is healthy and does not rule out heart disease. If you have any symptoms, recurring concerns or feel unwell, consult a qualified healthcare professional even when this model result is in the no-heart-disease class.",

    symptoms: reportedSymptoms,

    symptomNote: reportedSymptoms
      ? "You entered symptoms in the assessment. Please discuss these symptoms with a doctor; do not ignore them because of this model result. Seek urgent care if symptoms are severe, sudden or worsening."
      : "No symptoms were entered in this assessment. If you notice any of the warning signs below now or later, consult a doctor rather than relying on this model result.",

    // Possible warning signs users should learn to recognize.
    symptomsToWatch: [
      "Chest discomfort: pressure, tightness, squeezing, heaviness or pain in the chest.",
      "Shortness of breath: difficulty breathing during activity or even while resting.",
      "Pain or discomfort spreading to the arms, shoulders, back, neck, jaw or upper abdomen.",
      "Unusual tiredness or weakness, especially when it is persistent or unexplained.",
      "Palpitations: a racing, pounding, fluttering or irregular heartbeat.",
      "Dizziness, light-headedness or fainting.",
      "Nausea, cold sweating or unexplained discomfort, sometimes occurring with chest discomfort.",
      "Swelling in the feet, ankles or legs, particularly when accompanied by breathlessness."
    ],

    symptomDisclaimer: "These symptoms can have causes other than heart disease, and some people with heart conditions may have few or no noticeable symptoms. This list is for awareness, not self-diagnosis.",

    diet: [
      "Eat a varied, balanced diet that includes vegetables, fruit, whole grains, beans, lentils and nuts.",
      "Limit excess salt, highly processed foods and foods high in saturated or trans fats.",
      "Choose water regularly and limit sugary drinks.",
      "Discuss individualized dietary needs with a healthcare professional if you have other health conditions."
    ],

    activity: [
      "If you feel well and have no symptoms that need medical assessment, choose regular moderate activity that suits your current fitness, such as comfortable walking.",
      "Increase duration and intensity gradually rather than making sudden strenuous changes.",
      "If activity causes chest discomfort, unusual breathlessness, dizziness or faintness, stop and seek medical advice; urgent or severe symptoms need emergency care."
    ],

    precautions: [
      "Do not interpret this classification as medical clearance or as proof that heart disease is absent.",
      "If any symptoms are recorded or experienced, consult a doctor and share this report.",
      "Attend routine health checks and discuss blood pressure, cholesterol and blood sugar with a clinician.",
      "Seek emergency help for chest pain/pressure, severe breathlessness, fainting or sudden/worsening concerning symptoms."
    ]
  };
}