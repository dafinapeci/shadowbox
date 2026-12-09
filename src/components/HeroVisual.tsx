// Two phones: what anyone sees (Sprout) and what she sees after the code word (Shadowbox).
// Decorative: hidden from screen readers, the page text says the same thing.
export function HeroVisual() {
  return (
    <div className="hero-visual" aria-hidden="true">
      <div className="phone phone-sprout">
        <div className="phone-bar" style={{ background: '#fff', color: '#2f6b3b' }}>🌱 Sprout</div>
        <div className="phone-body" style={{ background: '#eef6ea' }}>
          {[['🪴', 'Monstera', 'Water in 2 days'], ['🌵', 'Aloe vera', 'Water in 11 days'], ['🌿', 'Basil', 'Water today']].map(([i, n, d]) => (
            <div className="mini-plant" key={n}><span>{i}</span><div><b>{n}</b><small>{d}</small></div></div>
          ))}
          <div className="mini-input">moonflower<span className="caret" /></div>
        </div>
      </div>
      <div className="phone-arrow">→</div>
      <div className="phone phone-vault">
        <div className="phone-bar" style={{ background: '#221a2e', color: '#fff' }}>Shadowbox <span className="mini-leave">Leave</span></div>
        <div className="phone-body">
          <div className="mini-alert">● Danger signs</div>
          {[[5, 'Stalking', 'I know you finish class at 6…'], [5, 'Sextortion', 'I still have the photos…'], [4, 'Impersonation', 'Fake profile using my…'], [3, 'Harassment', 'You blocked me? Cute…']].map(([s, c, txt]) => (
            <div className="mini-item" key={String(c)}>
              <span className={`mini-dot sevd-${s}`} />
              <div><b>{c}</b><small>{txt}</small><em>🔒 Sealed · DigiCert</em></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
