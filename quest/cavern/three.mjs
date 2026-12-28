// The library is a classic script that publishes one global. The town's cats
// load the same version on their own, so put back whatever was there before.
import {previous} from './three-before.mjs?v=quest-cavern-1';
import './vendor/three.min.js';

export const THREE=globalThis.THREE;
if(previous)globalThis.THREE=previous;
