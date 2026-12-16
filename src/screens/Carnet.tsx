import { TableauPreparation } from '../components/TableauPreparation';
import { synchroniser, useStatutSync } from '../engine/sync';
import { useEffect, useRef, useState } from 'react';
import { getPrefs, onPrefs, setPrefs, signal } from '../../design/stark/feedback';
import { useCarnet } from '../engine/carnet';
import { allSeances, exportAll, importAll } from '../engine/db';
import { dueRevisions, streak } from '../engine/state';
import { MODULES, type Seance } from '../engine/types';
import { localDay } from '../lib/day';
import { Shell, SectionHead } from '../shell/Shell';
import './calcul.css';
import './carnet.css';

const CONTEXTE: Record<Seance['contexte'], string> = { mission: 'Mission du jour', libre: 'Entraînement libre', revanche: 'Revanche', blanc: 'Épreuve blanche' };

function fmtDateHeure(ts: number) {
  const d = new Date(ts);
  return `${d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

export function Carnet() {
  const { etats, reglages, setReglages, reload, persisted } = useCarnet();
  const [seances, setSeances] = useState<Seance[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const today = localDay();

  useEffect(() => {
    allSeances().then((all) => setSeances(all.filter((s) => s.tentatives.length).sort((a, b) => b.debut - a.debut)));
  }, [etats]);

  const jours = Array.from(new Set(MODULES.flatMap((m) => etats[m].jours))).sort();
  const tentatives = seances.flatMap((s) => s.tentatives);
  const justes = tentatives.filter((t) => t.resultat === 'juste').length;
  const dues = MODULES.reduce((n, m) => n + dueRevisions(etats[m], today).length, 0);
  const aVenir = MODULES.reduce((n, m) => n + Object.keys(etats[m].revisions).length, 0) - dues;

  const doExport = async () => {
    const data = await exportAll();
    const name = `eopn-carnet-${today}.json`;
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const file = new File([blob], name, { type: 'application/json' });
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    try {
      if (coarse && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Carnet EOPN' });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
      setReglages({ dernierExport: Date.now() });
      setMsg({ ok: true, text: `Export prêt : ${name}, ${data.seances.length} séances.` });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMsg({ ok: false, text: `Export impossible : ${(e as Error).message}` });
    }
  };

  const doCopy = async () => {
    try {
      const data = await exportAll();
      await navigator.clipboard.writeText(JSON.stringify(data));
      setReglages({ dernierExport: Date.now() });
      setMsg({ ok: true, text: `Carnet copié (${data.seances.length} séances). Colle-le dans une note ou un fichier .json pour le garder.` });
    } catch {
      setMsg({ ok: false, text: 'Copie refusée par le navigateur. Utilise plutôt « Exporter le carnet ».' });
    }
  };

  const doImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = await importAll(JSON.parse(await f.text()));
      await reload();
      setMsg({ ok: true, text: `Import terminé : ${r.ajoutees} séance${r.ajoutees > 1 ? 's' : ''} ajoutée${r.ajoutees > 1 ? 's' : ''}, ${r.dejaPresentes} déjà présente${r.dejaPresentes > 1 ? 's' : ''}. Rien n’a été écrasé.` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message.startsWith('Unexpected') ? 'Ce fichier n’est pas un JSON lisible.' : (e as Error).message });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const exportAge = reglages.dernierExport ? Math.floor((Date.now() - reglages.dernierExport) / 86_400_000) : null;

  return (
    <Shell route="carnet" hint="Ta progression reste sur cet appareil et se synchronise entre PC et iPhone dès que JARVIS est branché sur chacun. Exporte aussi ton carnet de temps en temps : c’est ta sauvegarde.">
      <TableauPreparation />
      <div className="page">
        <div className="kpis rise d1">
          <Kpi v={`${streak(jours, today)} j`} l="Série en cours" />
          <Kpi v={String(jours.length)} l="Jours d’entraînement" />
          <Kpi v={String(tentatives.length)} l="Réponses" />
          <Kpi v={tentatives.length ? `${Math.round((justes / tentatives.length) * 100)} %` : '—'} l="Réussite" />
          <Kpi v={String(dues)} l="À revoir aujourd’hui" accent={dues > 0} />
          <Kpi v={String(Math.max(0, aVenir))} l="Révisions à venir" />
        </div>

        <div className="carnet-grid">
          <section>
            <SectionHead title="Journal de vol" caption="Une ligne par séance, la plus récente en haut" />
            {seances.length === 0 ? (
              <p className="empty">Aucune séance encore. Ta première mission t’attend sur l’accueil.</p>
            ) : (
              <ol className="journal">
                {seances.slice(0, 14).map((s) => {
                  const ok = s.tentatives.filter((t) => t.resultat === 'juste').length;
                  const pct = Math.round((ok / s.tentatives.length) * 100);
                  return (
                    <li key={s.id} className="journal-row">
                      <span className="mono journal-date">{fmtDateHeure(s.debut)}</span>
                      <span className="journal-ctx">
                        {CONTEXTE[s.contexte]}
                        {s.duree ? ` · ${s.duree} min` : ''}
                      </span>
                      <span className="mono journal-n">
                        {ok}/{s.tentatives.length}
                      </span>
                      <span className="journal-bar" aria-label={`${pct} % de réussite`}>
                        <span style={{ width: `${pct}%` }} />
                      </span>
                      <span className="mono faint journal-dev">{s.appareil.toUpperCase()}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section>
            <SectionHead title="Sauvegarde" caption="Fichier JSON, lisible et réimportable" />
            <div className="panel save-box">
              <p className="save-state">
                <span className={`save-dot${exportAge !== null && exportAge < 7 ? ' ok' : ''}`} aria-hidden="true" />
                {exportAge === null ? 'Jamais exporté.' : exportAge === 0 ? 'Exporté aujourd’hui.' : `Dernier export il y a ${exportAge} jour${exportAge > 1 ? 's' : ''}.`}
              </p>
              <div className="save-actions">
                <button type="button" className="btn small" onClick={doExport}>
                  Exporter le carnet
                </button>
                <button type="button" className="btn small ghost" onClick={doCopy}>
                  Copier
                </button>
                <button type="button" className="btn small ghost" onClick={() => fileRef.current?.click()}>
                  Importer un export
                </button>
                <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => doImport(e.target.files?.[0])} />
              </div>
              {msg && <p className={`save-msg ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</p>}
              <SyncLigne />
              <p className="save-note">
                L’import ajoute les séances absentes et ne remplace jamais une séance existante : tu peux réimporter le même fichier sans risque.
              </p>
              <p className="save-note">
                Stockage protégé par le navigateur :{' '}
                <b>{persisted === true ? 'oui' : persisted === false ? 'non, le navigateur peut vider les données en cas de manque de place' : 'inconnu sur ce navigateur'}</b>.
                {persisted !== true && ' Sur iPhone, ajoute l’application à l’écran d’accueil pour la protéger.'}
              </p>
            </div>

            <SectionHead title="Réglages" />
            <div className="panel save-box">
              <div className="setting">
                <span>Thème</span>
                <div className="duree seg-s" role="radiogroup" aria-label="Thème">
                  {(['nuit', 'jour'] as const).map((t) => (
                    <button key={t} type="button" role="radio" aria-checked={reglages.theme === t} className={`duree-b${reglages.theme === t ? ' on' : ''}`} onClick={() => setReglages({ theme: t })}>
                      {t === 'nuit' ? 'Nuit' : 'Jour'}
                    </button>
                  ))}
                </div>
              </div>
              <RetoursSetting />
              <div className="setting">
                <span>Durée de mission par défaut</span>
                <div className="duree seg-s" role="radiogroup" aria-label="Durée par défaut">
                  {([8, 15, 25] as const).map((d) => (
                    <button key={d} type="button" role="radio" aria-checked={reglages.dureeDefaut === d} className={`duree-b${reglages.dureeDefaut === d ? ' on' : ''}`} onClick={() => setReglages({ dureeDefaut: d })}>
                      {d}
                      <span>MIN</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>

        <SectionHead title="À propos" />
        <div className="about">
          <p>
            Document d’entraînement personnel, <b>non officiel</b>, sans lien avec l’armée de l’Air et de l’Espace. Les épreuves sont rattachées au référentiel
            EOPN-001 à EOPN-020, établi d’après la page officielle « Se préparer aux tests » de devenir-aviateur.gouv.fr. Aucun programme officiel n’est publié pour les
            mathématiques : le périmètre proposé ici est une hypothèse de travail.
          </p>
          <p>
            Photo de couverture : Rafale C 113-GU, par Ank Kumar, licence CC BY-SA 4.0, Wikimedia Commons ; retouche colorimétrique pour les thèmes nuit et jour,
            diffusée sous la même licence. Polices Bodoni Moda, Jost et IBM Plex Mono, licence SIL Open Font License. Cadrans dessinés pour l’application d’après les
            conventions des instruments réels.
          </p>
        </div>
      </div>
    </Shell>
  );
}

function Kpi({ v, l, accent = false }: { v: string; l: string; accent?: boolean }) {
  return (
    <div className="kpi">
      <span className={`serif kpi-v${accent ? ' accent' : ''}`}>{v}</span>
      <span className="cap muted kpi-l">{l}</span>
    </div>
  );
}

/** Sons et vibrations du système « Stark » : coupés par défaut, réglage gardé sur l'appareil. */
function RetoursSetting() {
  const [p, setP] = useState(getPrefs());
  useEffect(() => onPrefs(setP), []);
  const opts: [string, boolean, boolean][] = [
    ['Coupés', false, false],
    ['Son', true, false],
    ['Son et vibration', true, true],
  ];
  return (
    <div className="setting">
      <span>Sons et vibrations à la correction</span>
      <div className="duree seg-s" role="radiogroup" aria-label="Sons et vibrations">
        {opts.map(([l, son, haptique]) => {
          const on = p.son === son && p.haptique === haptique;
          return (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={on}
              className={`duree-b${on ? ' on' : ''}`}
              onClick={() => {
                setPrefs({ son, haptique });
                if (son) signal('juste');
              }}
            >
              {l}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SyncLigne() {
  const st = useStatutSync();
  const { reload } = useCarnet();
  if (st.etat === 'off')
    return (
      <p className="save-note">
        <b>Synchronisation PC ↔ iPhone :</b> branche JARVIS sur chaque appareil (bouton JARVIS, « Brancher ») avec la même phrase de passe, et le carnet se partage tout seul.
      </p>
    );
  const il = (t: number) => {
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : `il y a ${Math.round(m / 60)} h`;
  };
  return (
    <p className={`save-msg ${st.etat === 'erreur' ? 'bad' : 'ok'}`}>
      {st.etat === 'en-cours'
        ? 'Synchronisation…'
        : st.etat === 'erreur'
          ? `Synchronisation impossible : ${st.message}`
          : st.derniere
            ? `Synchronisé ${il(st.derniere)} · ${st.total} séances sur le serveur${st.recues ? ` · ${st.recues} reçues` : ''}.`
            : 'Synchronisation prête.'}{' '}
      {st.etat !== 'en-cours' && (
        <button type="button" className="jv-lien" onClick={() => void synchroniser().then((n) => { if (n > 0) void reload(); })}>
          Synchroniser
        </button>
      )}
    </p>
  );
}
