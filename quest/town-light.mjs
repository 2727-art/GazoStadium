// World-sized transparent layers stay fixed to the scenery as the camera pans.
export function makeTownLight(period, width, height, scenery) {
  const layer=document.createElement('canvas');
  layer.width=width;layer.height=height;
  const c=layer.getContext('2d');
  if(period==='morning') {
    const dawn=c.createLinearGradient(width,0,0,height);
    dawn.addColorStop(0,'rgba(255,211,141,.28)');
    dawn.addColorStop(.58,'rgba(255,201,136,.15)');
    dawn.addColorStop(1,'rgba(175,155,178,.10)');
    c.fillStyle=dawn;c.fillRect(0,0,width,height);
  } else if(period==='night') {
    const dusk=c.createLinearGradient(0,0,width,height);
    dusk.addColorStop(0,'rgba(30,44,89,.52)');
    dusk.addColorStop(.6,'rgba(18,30,77,.58)');
    dusk.addColorStop(1,'rgba(15,24,65,.66)');
    c.fillStyle=dusk;c.fillRect(0,0,width,height);
    for(const item of scenery) {
      // Light sources are given in their sprite's coordinates relative to its feet.
      const point=lightSources[item.kind];
      if(!point)continue;
      const x=item.x+point.dx*item.scale,y=item.y+point.dy*item.scale;
      const radius=point.radius*item.scale;
      const halo=c.createRadialGradient(x,y,1,x,y,radius);
      halo.addColorStop(0,'rgba(255,208,110,.96)');
      halo.addColorStop(.20,'rgba(255,191,87,.55)');
      halo.addColorStop(.54,'rgba(246,170,79,.17)');
      halo.addColorStop(1,'rgba(238,154,75,0)');
      c.globalCompositeOperation='destination-out';c.fillStyle=halo;
      c.fillRect(x-radius,y-radius,radius*2,radius*2);
      c.globalCompositeOperation='source-over';c.globalAlpha=point.warmth ?? .6;
      c.fillRect(x-radius,y-radius,radius*2,radius*2);
      c.globalAlpha=1;
    }
  }
  return layer;
}

const lightSources={
  campfire:{dx:0,dy:-14,radius:90,warmth:.35},
  lamp:{dx:0,dy:-30,radius:46},
  cottage:{dx:-23,dy:-27,radius:29},
  guild:{dx:-22,dy:-30,radius:25},
  smithy:{dx:31,dy:-8,radius:40},
};
