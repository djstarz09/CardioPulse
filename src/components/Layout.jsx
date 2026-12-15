import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Activity, BookOpen, ClipboardList, History, Home, LogIn, LogOut, UserRound } from "lucide-react";
import { supabase, supabaseConfigured } from "../lib/supabase";

const links = [
  ["/", "Home", Home],
  ["/assessment", "Assessment", ClipboardList],
  ["/library", "Health Library", BookOpen],
  ["/history", "My History", History],
  ["/profile", "Profile", UserRound]
];

export default function Layout({ session }) {
  const navigate = useNavigate();
  async function signOut() {
    if (supabaseConfigured) await supabase.auth.signOut();
    navigate("/");
  }
  return <div className="app-shell">
    <header className="topbar">
      <NavLink to="/" className="brand"><span className="brand-mark"><Activity size={21}/></span> CardioPulse</NavLink>
      <nav className="nav-links">
        {links.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === "/"}><Icon size={16}/>{label}</NavLink>)}
      </nav>
      <div className="account-actions">
        {session ? <button className="button button-quiet" onClick={signOut}><LogOut size={16}/> Sign out</button> :
          <NavLink className="button button-quiet" to="/login"><LogIn size={16}/> Sign in</NavLink>}
      </div>
    </header>
    <main className="main-content"><Outlet /></main>
    <footer className="footer">CardioPulse</footer>
  </div>;
}
