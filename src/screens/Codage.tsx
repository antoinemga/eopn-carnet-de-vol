// Sprint de codage (générateur, spec du fil Épreuves) : traduire des symboles ou des mots en chiffres, 90 s.
// Aucun retour pendant l'effort, comme un vrai test ; bilan détaillé à la fin. Approximation : le TAMI-C n'est pas publié.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { signal } from "../../design/stark/feedback";
import { useCarnet } from "../engine/carnet";
import {
  CODAGE_SKILLS,
  GLYPHES,
  bilan,
  confusion,
  makeSprint,
  type CodageSkill,
  type CodeItem,
} from "../gen/codage";
import { newSeed } from "../lib/rng";
import type { Route } from "../lib/router";
import { Shell } from "../shell/Shell";
import { Icon, ICON_PATHS } from "../shell/icons";
import "./codage.css";
import "./vol.css";

const PENALITE_S = 3;

export function Glyphe({ s, size = 34 }: { s: string; size?: number }) {
  const d = GLYPHES[s];
  if (!d) return <span className="cod-lettre">{s}</span>;
  return (
    <svg
      className="cod-glyphe"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CleRow({
  it,
  cachee,
}: {
  it: { table: { s: string; d: number }[] };
  cachee?: boolean;
}) {
  const table = [...it.table].sort((a, b) => a.d - b.d);
  return (
    <div
      className={`cod-cle${cachee ? " cachee" : ""}`}
      style={{ ["--n" as string]: table.length }}
    >
      {table.map((x) => (
        <div key={x.s} className="cod-case">
          <span className="cod-s">
            {cachee ? "" : <Glyphe s={x.s} size={26} />}
          </span>
          <span className="mono cod-d">{x.d}</span>
        </div>
      ))}
    </div>
  );
}

interface Essai {
  it: CodeItem;
  tape: string;
  ok: boolean;
  t: number; // secondes depuis le départ
  piege?: string;
}

export function CodageRun({
  skill,
  route,
  onExit,
  dureeS = 90,
}: {
  skill: CodageSkill;
  route: Route;
  onExit: () => void;
  dureeS?: number;
}) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const echelon = Math.floor(etats.banque.skills[skill]?.echelon ?? 1);
  const sp = useMemo(
    () => makeSprint(skill, echelon, newSeed()),
    [skill, echelon],
  );
  const [phase, setPhase] = useState<"etude" | "go" | "fin">(
    sp.p.cachee ? "etude" : "go",
  );
  const [i, setI] = useState(0);
  const [tape, setTape] = useState("");
  const [essais, setEssais] = useState<Essai[]>([]);
  const [penal, setPenal] = useState(0);
  const [voir, setVoir] = useState(false);
  const [now, setNow] = useState(Date.now());
  const t0 = useRef(0);
  const started = useRef(false);
  const it = sp.code(i);

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      startSeance("libre");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase === "go" && !t0.current) t0.current = Date.now();
    if (phase === "fin") return;
    const iv = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(iv);
  }, [phase]);

  const ecoule =
    phase === "go" && t0.current ? (now - t0.current) / 1000 + penal : 0;
  const reste = Math.max(0, dureeS - ecoule);

  const terminer = useCallback(
    (liste: Essai[]) => {
      if (liste.length === 0) {
        // Abandon avant le premier code : rien à enregistrer.
        void closeSeance().then(onExit);
        return;
      }
      setPhase("fin");
      const justes = liste.filter((e) => e.ok).length;
      const b = bilan(sp.p, liste.length, justes, dureeS);
      const freq = new Map<string, number>();
      liste.forEach(
        (e) => e.piege && freq.set(e.piege, (freq.get(e.piege) ?? 0) + 1),
      );
      const piege = [...freq.entries()].sort((a, b2) => b2[1] - a[1])[0]?.[0];
      record({
        module: "banque",
        skill,
        itemKey: sp.key,
        eopn: CODAGE_SKILLS[skill].eopn,
        format: "sprint",
        echelon: sp.echelon,
        seed: sp.seed,
        reponse: `${justes}/${liste.length}`,
        resultat: b.precision >= 0.85 && liste.length > 0 ? "juste" : "faux",
        tempsMs: dureeS * 1000,
        revision: false,
        ...(piege ? { piege } : {}),
        sprint: {
          tentes: liste.length,
          justes,
          debit: Math.round(b.debit * 10) / 10,
          monte: b.monte,
          descend: b.descend,
        },
      });
      signal("fin");
    },
    [sp, skill, dureeS, record, closeSeance, onExit],
  );

  useEffect(() => {
    if (phase === "go" && reste <= 0) terminer(essais);
  }, [phase, reste, essais, terminer]);

  const saisir = useCallback(
    (c: string) => {
      if (phase !== "go") return;
      if (c === "⌫") return setTape((x) => x.slice(0, -1));
      const v = tape + c;
      if (v.length < it.reponse.length) return setTape(v);
      const ok = v === it.reponse;
      const e: Essai = {
        it,
        tape: v,
        ok,
        t: (Date.now() - t0.current) / 1000 + penal,
        piege: confusion(it, v),
      };
      setEssais((l) => [...l, e]);
      setTape("");
      setI((k) => k + 1);
    },
    [phase, tape, it, penal],
  );

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (/^[1-9]$/.test(e.key)) saisir(e.key);
      else if (e.key === "Backspace") saisir("⌫");
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [saisir]);

  const voirCle = () => {
    setPenal((p) => p + PENALITE_S);
    setVoir(true);
    setTimeout(() => setVoir(false), 1500);
  };

  const fermer = async () => {
    await closeSeance();
    onExit();
  };

  const titre = `${CODAGE_SKILLS[skill].name.toUpperCase()} · ÉCHELON ${sp.echelon}`;

  return (
    <Shell route={route} focus>
      <div className={`vol cod${phase === "go" ? " chrono" : ""}`}>
        <div className="route">
          <button
            type="button"
            className="route-abort"
            aria-label="Terminer"
            onClick={() => (phase === "fin" ? fermer() : terminer(essais))}
          >
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">SPRINT · {titre}</span>
          <span
            className={`mono route-count${reste < 10 && phase === "go" ? " late" : ""}`}
          >
            {phase === "fin"
              ? "FIN"
              : `${Math.ceil(phase === "go" ? reste : dureeS)} S`}
          </span>
        </div>

        {phase === "etude" && sp.cle && (
          <div className="cod-etude rise">
            <h2 className="serif run-q">Mémorise la clé : elle sera cachée.</h2>
            <p className="feedback-text">
              Donne un nom à chaque symbole (le toit, la porte, la croix…) et
              récite les paires. Pendant le sprint, la consulter coûte{" "}
              {PENALITE_S} secondes.
            </p>
            <CleRow it={sp.cle} />
            <Etude s={sp.p.etudeS} onFin={() => setPhase("go")} />
          </div>
        )}

        {phase === "go" && (
          <div className="cod-jeu">
            {sp.p.cachee ? (
              <div className="cod-cle-wrap">
                <CleRow it={it.cle} cachee={!voir} />
                <button
                  type="button"
                  className="ep-link mono cod-voir"
                  onClick={voirCle}
                  disabled={voir}
                >
                  VOIR LA CLÉ · +{PENALITE_S} S
                </button>
              </div>
            ) : (
              <CleRow it={it.cle} />
            )}
            <div className="cod-code" key={i} aria-live="polite">
              {it.code.map((s, k) => (
                <span
                  key={k}
                  className={`cod-sym${k < tape.length ? " fait" : ""}`}
                >
                  <Glyphe s={s} size={56} />
                </span>
              ))}
            </div>
            <div className="mono cod-tape" aria-label="Saisie">
              {it.reponse.split("").map((_, k) => (
                <span key={k} className={k < tape.length ? "plein" : ""}>
                  {tape[k] ?? "·"}
                </span>
              ))}
            </div>
            <div className="cod-pad">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫"].map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`cod-k mono${c === "⌫" ? " del" : ""}`}
                  onPointerDown={(e) => (e.preventDefault(), saisir(c))}
                >
                  {c}
                </button>
              ))}
            </div>
            <p className="mono muted cod-note">
              AUCUN RETOUR PENDANT LE SPRINT · {essais.length} CODE
              {essais.length > 1 ? "S" : ""}
            </p>
          </div>
        )}

        {phase === "fin" && (
          <Bilan
            essais={essais}
            sp={sp}
            dureeS={dureeS}
            penal={penal}
            onFin={fermer}
          />
        )}
      </div>
    </Shell>
  );
}

function Etude({ s, onFin }: { s: number; onFin: () => void }) {
  const [t, setT] = useState(s);
  useEffect(() => {
    const iv = setInterval(() => setT((x) => x - 1), 1000);
    return () => clearInterval(iv);
  }, []);
  useEffect(() => {
    if (t <= 0) onFin();
  }, [t, onFin]);
  return (
    <div className="launch-row">
      <button type="button" className="btn" onClick={onFin}>
        Je suis prêt · {Math.max(0, t)} s
        <Icon d={ICON_PATHS.fleche} size={20} width={2} />
      </button>
    </div>
  );
}

function Bilan({
  essais,
  sp,
  dureeS,
  penal,
  onFin,
}: {
  essais: Essai[];
  sp: ReturnType<typeof makeSprint>;
  dureeS: number;
  penal: number;
  onFin: () => void;
}) {
  const justes = essais.filter((e) => e.ok).length;
  const b = bilan(sp.p, essais.length, justes, dureeS);
  const tranches = Array.from(
    { length: Math.ceil(dureeS / 15) },
    (_, k) =>
      essais.filter((e) => e.ok && e.t >= k * 15 && e.t < (k + 1) * 15).length,
  );
  const max = Math.max(1, ...tranches);
  const fautes = essais.filter((e) => !e.ok);
  const fmt = (n: number) =>
    n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  const ETI: Record<string, string> = {
    "codage-ordre": "Bons chiffres, mauvais ordre",
    "codage-voisin": "Symbole voisin confondu",
    "codage-erreur": "Autre erreur",
  };
  return (
    <div className="cod-bilan rise">
      <h2 className="serif run-q">
        {b.monte
          ? "Échelon suivant en vue."
          : b.descend
            ? "Trop d’erreurs : on ralentit."
            : "Sprint enregistré."}
      </h2>
      <div className="cod-kpi">
        <div>
          <span className="mono muted">DÉBIT</span>
          <b className="serif">{fmt(b.debit)}</b>
          <span className="mono muted">
            CODES JUSTES / MIN · CIBLE {fmt(b.seuil)}
          </span>
        </div>
        <div>
          <span className="mono muted">PRÉCISION</span>
          <b className="serif">{Math.round(b.precision * 100)} %</b>
          <span className="mono muted">
            {justes}/{essais.length} · CIBLE 95 %
          </span>
        </div>
        {sp.p.cachee && (
          <div>
            <span className="mono muted">CLÉ CONSULTÉE</span>
            <b className="serif">{penal / PENALITE_S}</b>
            <span className="mono muted">+{penal} S</span>
          </div>
        )}
      </div>
      <span className="mono muted cod-sub">
        CODES JUSTES PAR TRANCHE DE 15 S
      </span>
      <div className="cod-courbe">
        {tranches.map((n, k) => (
          <div key={k} className="cod-barre">
            <span style={{ height: `${(n / max) * 100}%` }} />
            <em className="mono">{n}</em>
          </div>
        ))}
      </div>
      {fautes.length > 0 && (
        <>
          <span className="mono muted cod-sub">TES CONFUSIONS</span>
          <ul className="cod-fautes">
            {fautes.slice(0, 6).map((e, k) => (
              <li key={k}>
                <span className="cod-f-code">
                  {e.it.code.map((s, j) => (
                    <Glyphe key={j} s={s} size={22} />
                  ))}
                </span>
                <span className="mono">
                  tapé <b className="bad">{e.tape}</b> pour{" "}
                  <b className="ok">{e.it.reponse}</b>
                </span>
                <span className="mono muted">
                  {ETI[e.piege ?? "codage-erreur"]}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="feedback-text attention">
        Méthode : ne relis pas la clé à chaque symbole. Donne un nom à chaque
        symbole, récite les trois premiers pendant 10 s, et tape les chiffres
        par paquets.
      </p>
      <p className="source-line mono">
        APPROXIMATION D’ENTRAÎNEMENT : LE CONTENU EXACT DU TAMI-C N’EST PAS
        PUBLIÉ · SEUILS PROVISOIRES
      </p>
      <button type="button" className="btn" onClick={onFin}>
        Terminer
      </button>
    </div>
  );
}
