declare module 'virtual:contenu' {
  /** [chemin relatif à content/, données normalisées par le schéma] */
  const fichiers: [string, Record<string, unknown>][];
  export default fichiers;
}
