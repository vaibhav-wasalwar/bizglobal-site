export default function Empty({ icon, title, children }: { icon: string; title: string; children: React.ReactNode }) {
  return (
    <div className="app-card me-empty">
      <div className="me-ico">{icon}</div>
      <b>{title}</b>
      <p className="muted">{children}</p>
    </div>
  );
}
