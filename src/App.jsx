import { useEffect, useState } from "react";
import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import { supabase, supabaseConfigured } from "./lib/supabase";
import Home from "./pages/Home";
import Assessment from "./pages/Assessment";
import Results from "./pages/Results";
import Library from "./pages/Library";
import History from "./pages/History";
import Profile from "./pages/Profile";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";

export default function App() {
  const [session, setSession] = useState(null);
  useEffect(() => {
    if (!supabaseConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => listener.subscription.unsubscribe();
  }, []);

  return <Routes>
    <Route element={<Layout session={session}/>}>
      <Route path="/" element={<Home/>}/>
      <Route path="/assessment" element={<Assessment session={session}/>}/>
      <Route path="/results" element={<Results session={session}/>}/>
      <Route path="/library" element={<Library/>}/>
      <Route path="/history" element={<History session={session}/>}/>
      <Route path="/profile" element={<Profile session={session}/>}/>
      <Route path="/login" element={<Auth mode="login"/>}/>
      <Route path="/signup" element={<Auth mode="signup"/>}/>
      <Route path="*" element={<NotFound/>}/>
    </Route>
  </Routes>;
}
