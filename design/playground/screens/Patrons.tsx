import { ETAPES, FORMATS, REGLES, type Patron } from '../data/patrons';

function Grille({ items }: { items: Patron[] }) {
  return (
    <div className="pat-grid">
      {items.map((p) => (
        <article key={p.code} className={`pat${p.jouable ? ' live' : ''}`}>
          <header>
            <span className="mono pat-code">{p.code}</span>
            {p.jouable ? <span className="cap pat-live">Jouable · {p.jouable}</span> : <span className="cap faint">Spécifié</span>}
          </header>
          <p className="pat-rendu">{p.rendu}</p>
          <p className="pat-why">
            {p.pourquoi}
            {p.ref && <span className="faint"> ({p.ref})</span>}
          </p>
        </article>
      ))}
    </div>
  );
}

export function Patrons() {
  return (
    <div className="page patrons">
      <section>
        <div className="section-head">
          <div className="section-left">
            <span className="serif section-title">Règles transverses</span>
            <span className="cap muted">valables partout</span>
          </div>
        </div>
        <div className="regles">
          {REGLES.map((r, i) => (
            <div key={r.titre} className="regle">
              <span className="mono accent">R{i + 1}</span>
              <h3 className="serif">{r.titre}</h3>
              <p>{r.texte}</p>
            </div>
          ))}
        </div>
      </section>
      <section>
        <div className="section-head">
          <div className="section-left">
            <span className="serif section-title">Découvrir : les 12 étapes de leçon</span>
            <span className="cap muted">type d’étape du schéma eopn-contenu/1</span>
          </div>
          <div className="mono section-right">{ETAPES.filter((e) => e.jouable).length} jouables ici</div>
        </div>
        <Grille items={ETAPES} />
      </section>
      <section>
        <div className="section-head">
          <div className="section-left">
            <span className="serif section-title">S’entraîner : les 12 formats d’item</span>
            <span className="cap muted">format du schéma eopn-contenu/1</span>
          </div>
          <div className="mono section-right">{FORMATS.filter((e) => e.jouable).length} jouables ici</div>
        </div>
        <Grille items={FORMATS} />
        <p className="muted small note">
          Les générateurs procéduraux (suites, rotation mentale, barrage, multitâche, palonnier) suivent la même grammaire : HUD en haut, une consigne, verdict en bas. Pendant leur effort
          chronométré, la règle R5 s’applique.
        </p>
      </section>
    </div>
  );
}
