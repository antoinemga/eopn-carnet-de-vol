// Vues d'un appareil du Hangar : plusieurs angles (profil, dessus, détail, en vol), repères essentiels d'abord,
// zoom animé sur la zone d'un repère (cadre relatif fourni par le contenu), gros plan lié à un repère du profil.
// Une fiche sans « vues » garde sa photo et ses repères de profil.

import { useEffect, useMemo, useState } from 'react';
import { imageUrl } from '../content/registry';
import type { TAppareil, TRepere, TVue } from '../content/schema';
import { SourceLine } from './ItemView';
import { RichText } from './RichText';
import './vues.css';

const FAMILLE: Record<NonNullable<TRepere['famille']>, string> = {
  motorisation: 'Motorisation',
  voilure: 'Voilure',
  capteurs: 'Capteurs',
  emports: 'Emports',
  ravitaillement: 'Ravitaillement',
  cabine: 'Cabine',
};
const TYPE: Record<TVue['type'], string> = { profil: 'PROFIL', dessus: 'DESSUS', avant: 'FACE', 'trois-quarts': '3/4', vol: 'EN VOL', detail: 'DÉTAIL' };

export function vuesDe(a: TAppareil): TVue[] {
  if (a.vues?.length) return a.vues;
  return [{ id: 'profil', type: 'profil', titre: 'Profil', image: a.photo, detoure: true, reperes: a.reperes }];
}

/** Zoom qui amène le cadre au centre sans laisser voir les bords de l'image. */
function zoom(c: TRepere['cadre'] | undefined) {
  if (!c) return { k: 1, x: 0, y: 0 };
  const k = Math.min(3.2, Math.max(1, 0.9 / Math.max(c.l, c.h)));
  const cx = c.x + c.l / 2, cy = c.y + c.h / 2;
  const x = Math.max((1 - k) * 100, Math.min(0, 50 - k * cx * 100));
  const y = Math.max((1 - k) * 100, Math.min(0, 50 - k * cy * 100));
  return { k, x, y };
}

export function VuesAppareil({ a, fil, onTerme }: { a: TAppareil; fil: string; onTerme: (id: string) => void }) {
  const vues = useMemo(() => vuesDe(a), [a]);
  const [vi, setVi] = useState(0);
  const [rep, setRep] = useState<string | null>(null);
  const [tous, setTous] = useState(false);
  const [fam, setFam] = useState<string | null>(null);
  useEffect(() => {
    setVi(0);
    setRep(null);
    setTous(false);
    setFam(null);
  }, [a.id]);

  const v = vues[Math.min(vi, vues.length - 1)];
  const nbEss = v.reperes.filter((r) => r.essentiel).length;
  const visibles = v.reperes.filter((r) => (tous || !nbEss || r.essentiel || r.id === rep) && (!fam || r.famille === fam));
  const r = v.reperes.find((x) => x.id === rep);
  const z = zoom(r?.cadre);
  const familles = [...new Set(v.reperes.map((x) => x.famille).filter(Boolean))] as NonNullable<TRepere['famille']>[];
  const grosPlan = r ? vues.find((w) => w.repere === r.id && w.id !== v.id) : undefined;
  const ordre = visibles;
  const pos = r ? ordre.findIndex((x) => x.id === r.id) : -1;
  const aller = (d: number) => {
    if (!ordre.length) return;
    const n = ordre[(pos + d + ordre.length) % ordre.length];
    setRep(n.id);
  };
  const changerVue = (i: number, garder?: string) => {
    setVi(i);
    setRep(garder ?? null);
    setFam(null);
  };

  // flèches du clavier : repère précédent / suivant ; Échap : vue d'ensemble
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === 'Escape' && rep) setRep(null);
      if (rep && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        aller(e.key === 'ArrowRight' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const num = (x: TRepere) => v.reperes.indexOf(x) + 1;

  return (
    <section className="va">
      <div className="va-grid">
        <figure className={`va-cadre${v.detoure ? ' trait' : ' photo'}`}>
          <div className="va-stage" style={{ aspectRatio: `${v.image.largeur} / ${v.image.hauteur}`, width: `min(100%, calc(68svh * ${(v.image.largeur / v.image.hauteur).toFixed(4)}))` }}>
            <div className="va-zoom" style={{ transform: `translate(${z.x}%, ${z.y}%) scale(${z.k})` }} key={v.id}>
              {v.detoure && v.image.fichier.endsWith('.png') ? (
                // Planche en trait (noir sur transparent) : l'encre suit le thème, claire de nuit, sombre de jour
                <div role="img" aria-label={v.image.alt} className="va-img va-encre" style={{ ['--va-src' as string]: `url(${imageUrl(fil, v.image.fichier)})` }} />
              ) : (
                <img src={imageUrl(fil, v.image.fichier)} alt={v.image.alt} className="va-img" />
              )}
              {visibles.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className={`va-pin${rep === x.id ? ' on' : ''}${rep && rep !== x.id ? ' dim' : ''}${x.essentiel ? ' ess' : ''}`}
                  style={{ left: `${x.x * 100}%`, top: `${x.y * 100}%`, transform: `translate(-50%, -50%) scale(${1 / z.k})` }}
                  onClick={() => setRep(rep === x.id ? null : x.id)}
                  aria-label={`${num(x)}. ${x.nom}`}
                  aria-pressed={rep === x.id}
                >
                  {num(x)}
                </button>
              ))}
            </div>
            {r?.cadre && <div className="va-mire" aria-hidden="true" />}
            <span className="va-tag mono">{v.titre.toUpperCase() === TYPE[v.type] || v.titre.toLowerCase() === v.type ? TYPE[v.type] : `${TYPE[v.type]} · ${v.titre.toUpperCase()}`}</span>
            {r && (
              <button type="button" className="va-ens mono" onClick={() => setRep(null)}>
                VUE D’ENSEMBLE
              </button>
            )}
          </div>
          <figcaption className="mono faint">
            {v.image.legende ? `${v.image.legende} · ` : ''}
            Photo {v.image.auteur} ·{' '}
            <a href={v.image.url} target="_blank" rel="noreferrer noopener">
              {v.image.licence}
            </a>
          </figcaption>
        </figure>

        <aside className="va-side">
          {r ? (
            <div className="panel info-box va-info" key={`${v.id}-${r.id}`}>
              <span className="mono accent info-kick">
                REPÈRE {num(r)}
                {r.famille ? ` · ${FAMILLE[r.famille].toUpperCase()}` : ''}
              </span>
              <span className="serif info-h">{r.nom}</span>
              <span className="va-court">{r.court}</span>
              <p className="info-text">
                <RichText text={r.explication} onTerme={onTerme} />
              </p>
              <SourceLine ids={r.sources} />
              <div className="va-nav">
                <button type="button" className="preset" onClick={() => aller(-1)} aria-label="Repère précédent">
                  ←
                </button>
                <span className="mono muted">
                  {pos + 1}/{ordre.length}
                </span>
                <button type="button" className="preset" onClick={() => aller(1)} aria-label="Repère suivant">
                  →
                </button>
                {grosPlan && (
                  <button type="button" className="preset va-gp" onClick={() => changerVue(vues.indexOf(grosPlan))}>
                    Gros plan : {grosPlan.titre}
                  </button>
                )}
              </div>
            </div>
          ) : v.reperes.length ? (
            <div className="va-liste">
              <span className="mono muted va-h">
                {nbEss && !tous ? `L’ESSENTIEL · ${nbEss} REPÈRES` : `${v.reperes.length} REPÈRES`} · TOUCHE-EN UN POUR ZOOMER
              </span>
              {familles.length > 1 && (
                <div className="va-fams" role="group" aria-label="Filtrer par famille">
                  {familles.map((f) => (
                    <button key={f} type="button" className={`va-fam${fam === f ? ' on' : ''}`} aria-pressed={fam === f} onClick={() => setFam(fam === f ? null : f)}>
                      {FAMILLE[f]}
                    </button>
                  ))}
                </div>
              )}
              <ol className="va-leg">
                {visibles.map((x) => (
                  <li key={x.id}>
                    <button type="button" className="va-leg-b" onClick={() => setRep(x.id)}>
                      <span className="mono accent">{num(x)}</span>
                      <span>
                        <b>{x.nom}</b>
                        <span className="muted"> · {x.court}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              {nbEss > 0 && nbEss < v.reperes.length && (
                <button type="button" className="preset" onClick={() => setTous(!tous)}>
                  {tous ? 'L’essentiel seulement' : `Tous les repères (${v.reperes.length})`}
                </button>
              )}
            </div>
          ) : (
            <p className="sim-note">Vue d’ambiance, sans repère.</p>
          )}
        </aside>
      </div>

      {vues.length > 1 && (
        <div className="va-vues" role="tablist" aria-label="Vues de l’appareil">
          {vues.map((w, i) => (
            <button key={w.id} type="button" role="tab" aria-selected={i === vi} className={`va-vue${i === vi ? ' on' : ''}`} onClick={() => changerVue(i)}>
              <img src={imageUrl(fil, w.image.fichier)} alt="" loading="lazy" />
              <span className="mono">
                {TYPE[w.type]} · {w.reperes.length ? `${w.reperes.length} REPÈRES` : 'AMBIANCE'}
              </span>
              <span className="va-vue-t">{w.titre}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
