const LINES = ['LOCAL UPDATER', 'SCAN NEW FILES'];

/** Big faint letters behind the list. They only drift when the setting says so (see midnight.css). */
export function Backdrop() {
  return (
    <div className="lu-backdrop" aria-hidden>
      <div>
        {Array.from({ length: 8 }, (_, i) => (
          <b key={i}>{`${LINES[i % 2]} `.repeat(3)}</b>
        ))}
      </div>
    </div>
  );
}
