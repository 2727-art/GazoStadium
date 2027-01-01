export const mochi={
  contains(x,y) {return Math.abs(x-368)<=46 && y>=181 && y<=270;},
  draw(c,time,period) {
    const t=time*.001;
    c.save();
    c.globalCompositeOperation='lighter';
    if(period==='night'||period==='dusk') {
      for (const [x,y] of [[295,193],[471,287],[457,390],[204,319],[143,379],[209,379]]) {
        c.globalAlpha=(period==='night'?.28:.15)*(.84+.16*Math.sin(t*2.25+x));
        const g=c.createRadialGradient(x,y,1,x,y,27);
        g.addColorStop(0,'#ff882a');g.addColorStop(1,'#ff490000');
        c.fillStyle=g;c.fillRect(x-27,y-27,54,54);
      }
    }
    for(let i=0;i<14;i++){
      const p=(t*(.23+.02*(i%3))+i*.618)%1;
      const x=368+Math.cos(i*7.3)*(37+17*p),y=252-54*p+11*Math.sin(i*3);
      const r=(.9+i%3)*Math.sin(p*Math.PI);
      c.globalAlpha=Math.sin(p*Math.PI)**3*.84;
      c.fillStyle='#ffda79';
      c.fillRect(x-r,y-.45,2*r,.9);c.fillRect(x-.45,y-1.6*r,.9,3.2*r);
    }
    c.restore();
  }
};


// Calendar days are anchored to JST on the server-synchronised town clock.
// The upper bound is exclusive, and unlike a winter season this never repeats.
export const NEW_YEAR_START=Date.parse('2027-01-01T00:00:00+09:00');
export const NEW_YEAR_END=Date.parse('2027-01-08T00:00:00+09:00');
export function newYearDay(now) {
  return now>=NEW_YEAR_START && now<NEW_YEAR_END
    ? Math.floor((now-NEW_YEAR_START)/86400000)+1 : 0;
}

export function todayFortune(now,saved) {
  const number=newYearDay(now);
  if(!number)return null;
  const day='2027-01-0'+number,expiresAt=NEW_YEAR_START+number*86400000;
  return {day,expiresAt,rank:saved?.day===day && saved.expiresAt===expiresAt ? saved.rank : null};
}

// Small hand-drawn version for the optional classic pixel field.
export function drawPixelOffering(c,x,y){
  c.save();c.translate(x,y);
  const bar=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const red='#be2524',gold='#ffd462',ivory='#fff7e2';
  for(const s of [-1,1]){
    const side=32*s;
    bar(side-8,-19,17,16,'#623724');bar(side-7,-18,15,12,'#d49040');
    bar(side-8,-14,17,5,red);bar(side-2,-13,5,3,gold);
    for(let i=-1;i<=1;i++){
      const top=-44+i*4+6*Math.abs(i);
      bar(side+i*6-3,top,6,-18-top,'#34713a');
      bar(side+i*6-2,top,2,-18-top,'#8bbd48');
      bar(side+i*6-3,top,6,4,'#f3dc89');bar(side+i*6-2,top+1,4,2,'#896229');
    }
    bar(side-11,-23,23,6,'#175633');bar(side-6,-26,12,7,'#568941');
    bar(side-3,-23,6,6,red);bar(side-1,-21,2,2,ivory);
    for(let i=0;i<10;i++)bar(s*(10+i*2)-2,-54+i,4,17,i%2?gold:'#e5a43d');
  }
  bar(-24,-18,48,14,'#521e22');bar(-21,-16,42,10,red);
  bar(-25,-19,50,3,gold);bar(-20,-6,40,2,gold);
  for(const [w,base,h] of [[21,-18,15],[15,-31,12],[7,-43,10]]){
    for(let i=0;i<h;i++){
      const r=Math.round(w*Math.sqrt(1-((i-h*.45)/(h*.62))**2));
      bar(-r,base-i,r*2,1,w===7?(i<4?'#de5a15':'#ff9a16'):(i<3?'#dbbcae':ivory));
    }
  }
  bar(-15,-32,30,2,red);bar(-4,-34,8,6,red);bar(-2,-33,4,4,gold);
  bar(0,-55,8,3,'#397a36');bar(6,-57,5,3,'#8cbe45');c.restore();
}
