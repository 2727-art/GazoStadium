import {drawSanctuary,sanctuaryLift} from './sanctuary.mjs?v=komorebi-v1';
import {TILE,TOWN_TARGETS} from './game-core.mjs?v=quest-cavern-1';

// The opening hangs between the two northern trees. Visitors stand on its south bank.
export function createGoddessRift(getLitRings) {
  const x=20.5*TILE, y=2.8*TILE;
  const target=TOWN_TARGETS.goddess;
  const sprite=document.createElement('canvas');
  sprite.width=68;sprite.height=79;
  const art=sprite.getContext('2d');
  let lastFrame='';
  function facet(color,points) {
    art.fillStyle=color;
    art.beginPath();
    for(let i=0;i<points.length;i+=2) {
      if(i===0)art.moveTo(points[i],points[i+1]);else art.lineTo(points[i],points[i+1]);
    }
    art.closePath();art.fill();
  }
  function ring(cx,cy,rx,ry,color,phase,arc=2*Math.PI) {
    art.strokeStyle=color;
    art.beginPath();art.ellipse(cx,cy,rx,ry,0,phase,phase+arc);art.stroke();
  }
  function paint(frame,rings) {
    const phase=frame*Math.PI/8;
    art.clearRect(0,0,68,79);
    facet('#2e173f',[36,4,41,18,40,23,47,32,45,38,51,48,46,53,44,65,37,72,32,76,29,67,20,63,22,54,16,47,23,38,22,30,29,22,28,16]);
    facet('#9d5dce',[36,6,36,20,31,30,32,38,25,49,28,58,33,74,26,64,21,63,24,53,19,47,25,39,24,30,31,21]);
    facet('#58326f',[36,10,39,22,37,27,44,34,40,40,47,49,42,56,40,65,32,74,37,59,32,51,37,43,34,35,38,23]);
    facet('#241432',[34,22,37,31,34,40,39,48,35,57,34,66,27,53,30,43,28,38]);
    facet('#eab3ff',[34,12,30,24,27,30,27,36,25,32,26,28]);
    facet('#cf91eb',[44,41,48,48,44,54,42,61,43,52,46,48]);
    ring(34,42,22,26,'#664258',phase);
    ring(34,42,21,25,'#d39b64',phase,Math.PI*1.4);
    ring(34,42,19,23,'#ffe0a1',phase+Math.PI*.7,.9);
    for(let i=0;i<8;i++) {
      const th=phase+i*Math.PI/4;
      const dx=Math.round(34+22*Math.cos(th)),dy=Math.round(42+26*Math.sin(th));
      art.fillStyle=i%2===0?'#ffe8b4':'#b47bbf';
      art.fillRect(dx-1,dy-1,3,2);
    }
    for(let i=0;i<3;i++) {
      const cx=[21,34,47][i],cy=[69,72,69][i];
      ring(cx,cy,4,2,i<rings?'#ffdd7f':'#9e75ad',0);
      if(i<rings){art.fillStyle='#fff4b1';art.fillRect(cx-1,cy-2,2,2);}
    }
    for(let i=0;i<6;i++){
      const rise=(frame*2+i*7)%29;
      const sx=Math.round(13+(i*17)%45+Math.sin(phase+i)*2);
      art.fillStyle=rise<13?'#f8c8ff':'#ba82d3';art.fillRect(sx,58-rise,2,2);
    }
  }
  return {x,y,target,contains(px,py,sanctuary){
      const base=sanctuary?y-sanctuaryLift:y;
      return Math.abs(px-x)<=26 && py>=base-73 && py<=base+3;
    },
    draw(ctx,time,still,period,sanctuary) {
      if(sanctuary)return drawSanctuary(ctx,sanctuary,time,still,period,getLitRings());
      const frame=still?0:Math.floor(time/150)%16,rings=getLitRings();
      if(lastFrame!==frame+'/'+rings){paint(frame,rings);lastFrame=frame+'/'+rings;}
      ctx.save();
      ctx.translate(Math.round(x),Math.round(y));
      const glow=ctx.createRadialGradient(0,0,1,0,0,37);
      glow.addColorStop(0,period==='night'?'#db93ffab':'#cb77e983');glow.addColorStop(1,'#b16fed00');
      ctx.save();ctx.scale(1,.38);ctx.fillStyle=glow;ctx.fillRect(-38,-38,76,76);ctx.restore();
      ctx.drawImage(sprite,-34,-76);ctx.restore();
    }};
}
