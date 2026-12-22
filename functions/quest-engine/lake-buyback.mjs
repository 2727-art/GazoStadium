// One unit is 0.01 Pay. Round each marginal rate once, never per order.
export function lakePayBands(rate){
  return [30,60,100,Infinity].map((end,i)=>({
    end,rate:Math.max(1,Math.floor(rate/[1,2,4,10][i])),
  }));
}

export function lakeBuybackQuote({rate,remainder,sold},count){
  // A cached view from before daily pricing can only show the base price.
  // The server independently verifies that price before accepting a sale.
  let units=0;
  if(sold===undefined)units=rate*count;
  else{
    let cursor=sold;
    for(const band of lakePayBands(rate)){
      if(cursor>=band.end)continue;
      const n=Math.min(count,band.end-cursor);
      units+=n*band.rate;
      count-=n;
      if(!count)break;
      cursor+=n;
    }
  }
  const total=remainder+units;
  return {units,price:Math.floor(total/100),remainder:total%100};
}
