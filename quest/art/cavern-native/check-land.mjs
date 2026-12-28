// node quest/art/cavern-native/check-land.mjs  — time and count one floor.
import {createGame} from '../../game-core.mjs';
import {makeLayout} from '../cavern-preview-src/layouts.mjs';
import {buildLand} from '../../cavern/land.mjs';
for(const [form,seed,floor] of [['rooms',77,5],['rooms',77,5],['cave',11,2],['nest',21,5],['chasm',31,9],['lake',41,4],['lake',42,4],['funnel',51,6],['funnel',52,6],['hollow',61,7],['hollow',62,7],['temple',71,10],['temple',72,10],['temple',73,10],['temple',74,10]]) {
  const game=createGame({seed});game.floor=floor;game.dungeon=makeLayout(form,seed,floor);
  const t=performance.now(),land=buildLand(game),ms=performance.now()-t;
  const kinds={};for(const p of land.props)kinds[p.name]=(kinds[p.name]||0)+1;
  console.log(form,seed,floor,ms.toFixed(0)+'ms','rock',land.rock.index.length/3,'floor',land.floor.index.length/3,'cliff',(land.pool?.cliff?.index.length??0)/3,'faces',land.faces.map(f=>f.index.length/3).join('+'),'lamps',land.lamps.map(l=>l.kind[0]).join(''),'props',land.props.length,JSON.stringify(kinds));
}
