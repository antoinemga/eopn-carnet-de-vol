import { Blanche } from './screens/Blanche';
import { SyncAuto } from './engine/sync';
import { CarnetProvider, useCarnet } from './engine/carnet';
import { Fragment } from 'react';
import { useNav, type Route } from './lib/router';
import { Accueil } from './screens/Accueil';
import { Calcul } from './screens/Calcul';
import { Carnet } from './screens/Carnet';
import { Carte } from './screens/Carte';
import { Cockpit } from './screens/Cockpit';
import { Debrief } from './screens/Debrief';
import { Epreuves } from './screens/Epreuves';
import { Escadrons } from './screens/Escadrons';
import { Hangar } from './screens/Hangar';
import { Labo } from './screens/Labo';
import { Vol } from './screens/Vol';
import { PreVolEtat } from './shell/PreVolEtat';

function Router() {
  const { ready, closeSeance } = useCarnet();
  // Changer d'écran démonte l'exercice en cours : on clôt sa séance, même s'il est quitté par le bouton Retour.
  // Sans cela, ses réponses ne comptent qu'au prochain démarrage et la mission suivante s'y ajoute.
  const { route, n } = useNav(closeSeance);
  if (!ready) return <div className="boot serif">EOPN</div>;
  return (
    <>
      <Fragment key={n}>{ecran(route)}</Fragment>
      <PreVolEtat />
    </>
  );
}

function ecran(route: Route) {
  switch (route) {
    case 'vol':
      return <Vol />;
    case 'debrief':
      return <Debrief />;
    case 'calcul':
      return <Calcul />;
    case 'cockpit':
      return <Cockpit />;
    case 'carte':
      return <Carte />;
    case 'hangar':
      return <Hangar />;
    case 'escadrons':
      return <Escadrons />;
    case 'epreuves':
      return <Epreuves />;
    case 'labo':
      return <Labo />;
    case 'carnet':
      return <Carnet />;
    case 'blanche':
      return <Blanche />;
    default:
      return <Accueil />;
  }
}

export function App() {
  return (
    <CarnetProvider>
      <SyncAuto />
      <Router />
    </CarnetProvider>
  );
}
