import { describe, expect, it } from 'vitest';
import { construireDemande, lienClaude } from './demande';

describe('JARVIS', () => {
  it('prépare une demande avec le rôle du menu, les règles, les faits et la question', () => {
    const d = construireDemande('cockpit', { sujet: 'la fiche de l’altimètre', faits: 'Capsules anéroïdes.' }, 'Pourquoi le QNH ?');
    expect(d).toContain('Pilotage et instruments');
    expect(d).toContain('N’invente rien');
    expect(d).toContain('Capsules anéroïdes.');
    expect(d.trim().endsWith('Ma question : Pourquoi le QNH ?')).toBe(true);
  });
  it('reste sous la limite de préremplissage de Claude, même avec beaucoup de faits', () => {
    const d = construireDemande('hangar', { sujet: 'x', faits: 'a'.repeat(50_000) }, 'q');
    expect(d.length).toBeLessThan(7_000);
    expect(lienClaude(d).startsWith('https://claude.ai/new?q=')).toBe(true);
  });
  it('propose une question par défaut si le champ est vide', () => {
    expect(construireDemande('carte', null, '  ')).toContain('Explique-moi ce que j’ai à l’écran');
  });
});
