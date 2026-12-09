// Shown instantly while a dashboard page loads, so clicks in the sidebar feel immediate.
export default function Loading() {
  return (
    <div className="skel-page" aria-busy="true" aria-label="Loading">
      <div className="skel" style={{ width: 220, height: 28, marginBottom: 22 }} />
      <div className="skel-grid">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 96 }} />)}
      </div>
      <div className="skel" style={{ height: 260, marginTop: 18 }} />
    </div>
  );
}
