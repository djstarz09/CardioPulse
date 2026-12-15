import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Activity, BookOpen, ClipboardList, History, Home, LogIn, LogOut, Menu, UserRound, X } from "lucide-react";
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
  const [menuOpen, setMenuOpen] = useState(false);
  async function signOut() {
    if (supabaseConfigured) await supabase.auth.signOut();
    navigate("/");
  }
  return <div className="app-shell">
    <header className="topbar">
      <NavLink to="/" className="brand"><span className="brand-mark"><Activity size={21}/></span> <b>CardioPulse</b></NavLink>
      <button
        className="menu-toggle"
        type="button"
        aria-expanded={menuOpen}
        aria-controls="primary-navigation"
        onClick={() => setMenuOpen(open => !open)}
      >
        {menuOpen ? <X aria-hidden="true"/> : <Menu aria-hidden="true"/>}
        <span>{menuOpen ? "Close" : "Menu"}</span>
      </button>
      <nav id="primary-navigation" className={`nav-links${menuOpen ? " is-open" : ""}`} aria-label="Main navigation">
        {links.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === "/"} onClick={() => setMenuOpen(false)}><Icon size={16}/>{label}</NavLink>)}
      </nav>
      <div className="account-actions">
        {session ? <button className="button button-quiet" onClick={signOut}><LogOut size={16}/> Sign out</button> :
          <NavLink className="button button-quiet" to="/login"><LogIn size={16}/> Sign in</NavLink>}
      </div>
    </header>
    <main className="main-content"><Outlet /></main>
    <footer className="footer">
  <span>© 2026 CardioPulse. All rights reserved.</span>
  <span>Your Heart. Your Health. Your Pulse. ❤️</span>
</footer>
  </div>;
}
