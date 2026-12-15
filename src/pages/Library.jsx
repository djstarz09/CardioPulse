import { BookOpen, HeartPulse, Footprints, Salad } from "lucide-react";

const topics = [
  [HeartPulse,"Know your numbers","Blood pressure, cholesterol and blood glucose are important health measures. Ask a qualified healthcare professional how often you should check them and what your results mean."],
  [Salad,"Balanced eating","A heart-supportive eating pattern commonly emphasizes vegetables, fruits, whole grains, legumes and minimally processed foods, while limiting excess salt and saturated fats."],
  [Footprints,"Move safely","Regular physical activity supports general health. Choose activity appropriate to your abilities and medical situation; ask a clinician before making major changes if you have health concerns."]
];
export default function Library() {
  return <div className="page"><div className="page-heading"><span className="eyebrow"><BookOpen size={15}/> Learning</span><h1>Heart health library</h1><p>General educational information to support informed conversations with healthcare professionals.</p></div>
    <div className="library-grid">{topics.map(([Icon,title,body])=><article className="feature-card library-card" key={title}><Icon size={25}/><h2>{title}</h2><p>{body}</p></article>)}</div>
    <div className="notice"><HeartPulse size={18}/><span>For personal advice, diagnosis or treatment, consult a qualified healthcare professional. For urgent symptoms, seek emergency medical help.</span></div>
  </div>;
}
