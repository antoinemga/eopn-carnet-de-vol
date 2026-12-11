"""Génère src/geo/carte-data.ts : contour de la France et des pays voisins en Lambert-93, bases aériennes projetées.

Sources (téléchargées par scripts, jamais embarquées brutes) :
- Natural Earth 1:10m Admin 0 Countries, domaine public : github.com/nvkelso/natural-earth-vector
- OurAirports airports.csv, domaine public : github.com/davidmegginson/ourairports-data
Usage : python3 scripts/gen_carte.py <ne_10m_admin_0_countries.geojson> <airports.csv>
"""
import csv, json, sys
from pyproj import Transformer
from shapely.geometry import shape, box, MultiPolygon, Polygon
from shapely.ops import transform

ne_path, airports_path = sys.argv[1], sys.argv[2]
to93 = Transformer.from_crs('EPSG:4326', 'EPSG:2154', always_xy=True)
X0, X1, Y0, Y1 = 60_000, 1_290_000, 6_020_000, 7_140_000  # cadre de la carte, en mètres Lambert-93
W, H = (X1 - X0) / 1000, (Y1 - Y0) / 1000

def proj(geom):
    return transform(lambda x, y, z=None: to93.transform(x, y), geom)

frame_ll = box(-8.5, 40.0, 12.5, 52.6)
frame = box(X0, Y0, X1, Y1)

def path(geom, tol):
    geom = geom.simplify(tol, preserve_topology=True)
    polys = list(geom.geoms) if isinstance(geom, MultiPolygon) else [geom] if isinstance(geom, Polygon) else []
    out = []
    for p in polys:
        if p.area < 4e7:  # îlots de moins de 40 km² : invisibles à cette échelle
            continue
        for ring in [p.exterior]:
            pts = [((x - X0) / 1000, (Y1 - y) / 1000) for x, y in ring.coords]
            out.append('M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts[:-1]) + ' Z')
    return ' '.join(out)

feats = json.load(open(ne_path))['features']
france, voisins = None, []
for f in feats:
    name = f['properties']['ADMIN']
    g = shape(f['geometry']).intersection(frame_ll)
    if g.is_empty:
        continue
    g = proj(g).intersection(frame.buffer(200_000))
    if name == 'France':
        france = g
    elif name in ('Belgium', 'Luxembourg', 'Germany', 'Switzerland', 'Italy', 'Spain', 'Andorra', 'Monaco',
                  'United Kingdom', 'Netherlands', 'Austria', 'Liechtenstein'):
        voisins.append(g)

# Bases aériennes : numéro et nom d'après la carte d'implantation officielle (Z-card AAE 2021,
# archives.defense.gouv.fr), position = coordonnées de la piste (OurAirports, domaine public).
BASES = [
    ('105', 'Évreux-Fauville', 'LFOE'), ('107', 'Vélizy-Villacoublay', 'LFPV'), ('110', 'Creil', 'LFPC'),
    ('113', 'Saint-Dizier-Robinson', 'LFSI'), ('116', 'Luxeuil-Saint-Sauveur', 'LFSX'), ('133', 'Nancy-Ochey', 'LFSO'),
    ('123', 'Orléans-Bricy', 'LFOJ'), ('702', 'Avord', 'LFOA'), ('705', 'Tours', 'LFOT'),
    ('709', 'Cognac-Châteaubernard', 'LFBG'), ('721', 'Rochefort', 'LFDN'), ('106', 'Bordeaux-Mérignac', 'LFBD'),
    ('120', 'Cazaux', 'LFBC'), ('118', 'Mont-de-Marsan', 'LFBM'), ('115', 'Orange-Caritat', 'LFMO'),
    ('701', 'Salon-de-Provence', 'LFMY'), ('125', 'Istres-Le Tubé', 'LFMI'), ('126', 'Solenzara', 'LFKS'),
]
ap = {r['ident']: r for r in csv.DictReader(open(airports_path, encoding='utf-8'))}
bases = []
for num, nom, icao in BASES:
    r = ap[icao]
    lat, lon = float(r['latitude_deg']), float(r['longitude_deg'])
    x, y = to93.transform(lon, lat)
    bases.append({'id': f'ba{num}', 'num': num, 'nom': nom, 'oaci': icao, 'lat': round(lat, 5), 'lon': round(lon, 5),
                  'x': round((x - X0) / 1000, 1), 'y': round((Y1 - y) / 1000, 1)})

out = f"""// Fichier généré par scripts/gen_carte.py : ne pas modifier à la main.
// Contours : Natural Earth 1:10m (domaine public), projection Lambert-93 (EPSG:2154), unités en km.
// Bases : numéro et nom d'après la carte d'implantation officielle de l'armée de l'Air et de l'Espace
// (Z-card 2021, archives.defense.gouv.fr) ; position de la piste d'après OurAirports (domaine public).

export const CARTE = {{ w: {W:.0f}, h: {H:.0f}, x0: {X0}, y1: {Y1} }} as const;
export const FRANCE_PATH = '{path(france, 1500)}';
export const VOISINS_PATH = '{' '.join(path(v, 2500) for v in voisins)}';

export interface BaseAerienne {{ id: string; num: string; nom: string; oaci: string; lat: number; lon: number; x: number; y: number }}
export const BASES: BaseAerienne[] = {json.dumps(bases, ensure_ascii=False, indent=1)};
"""
open('src/geo/carte-data.ts', 'w', encoding='utf-8').write(out)
print(len(out), 'octets,', len(bases), 'bases')
