import { Link } from "react-router-dom";
export default function Profile({session}) {
  return <div className="page narrow"><div className="page-heading"><span className="eyebrow">Account</span><h1>Profile</h1><p>Manage your CardioPulse account details.</p></div>
    <div className="content-card"><h2>Account information</h2>{session ? <><p><strong>Email:</strong> {session.user.email}</p><p className="small-note">Authentication is managed by Supabase.</p></> : <><p>You are browsing as a guest. Sign in to save your assessment history.</p><Link className="button button-primary" to="/login">Sign in</Link></>}</div>
  </div>;
}
