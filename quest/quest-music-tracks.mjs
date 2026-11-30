// The supplied dungeon01.mp3 and battle01.mp3 are byte-identical. Both scenes
// use the content-addressed recording so one download serves both assignments.
const recording=new URL('./assets/bgm/f9941029d9f7426e.mp3',import.meta.url).href;
export const QUEST_MUSIC_TRACKS=Object.freeze({dungeon:recording,battle:recording});
