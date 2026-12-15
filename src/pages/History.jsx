import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase, supabaseConfigured } from "../lib/supabase";

export default function History({ session }) {
  const [items,setItems] = useState([]);
  const [message,setMessage] = useState("Loading history…");
  useEffect(()=>{
    let active = true;
    async function load(){
      if (!session || !supabaseConfigured) { setMessage("Sign in and configure Supabase to save and view account history."); return; }
      const {data,error} = await supabase.from("assessments").select("id,created_at,prediction,probability,model_name").order("created_at",{ascending:false}).limit(30);
      if (!active) return;
      if(error) setMessage(error.message);
      else {setItems(data || []); setMessage(data?.length ? "" : "No saved assessments yet.");}
    }
    load(); return ()=>{active=false;};
  },[session]);
  return <div className="page"><div className="page-heading"><span className="eyebrow">Your account</span><h1>My history</h1><p>Your saved assessment summaries appear here when Supabase is configured and you are signed in.</p></div>
    {items.length ? <div className="history-list">{items.map(item=><article className="history-item" key={item.id}><div><strong>{item.prediction ? "Heart disease class" : "No heart disease class"}</strong><p>{new Date(item.created_at).toLocaleString()} · {item.model_name}</p></div><b>{(item.probability*100).toFixed(1)}%</b></article>)}</div> : <div className="content-card"><p>{message}</p><Link className="text-link" to="/assessment">Start an assessment →</Link></div>}
  </div>;
}
