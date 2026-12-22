// The server can pause the lake or serve the original pool to other accounts.
// Decide from the current guide, never from local progress or a cached boat.
export const townPool=guide=>Boolean(guide?.some(fish=>fish.town===true));
export const unavailableBait=(key,small)=>small && (key==='rare' || key==='dragon');
export const canTarget=fish=>fish.town!==false && fish.speciesId!=='gold-minnow' && !fish.speciesId.startsWith('lake-');
