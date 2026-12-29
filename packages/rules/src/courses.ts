// The nine maps. Each hole is a name and a recipe (see engine.ts for the words).
import { TP, type Hole } from './engine.js';

export const COURSE_IDS = ['mill', 'sky', 'neon', 'cove', 'frost', 'magma', 'manor', 'temple', 'moon'] as const;
export type CourseId = (typeof COURSE_IDS)[number];
/** g is gravity, mu how slow the green is. */
export interface Course { id: CourseId; name: string; tag: string; level: string; g: number; mu: number; holes: { name: string; recipe: string; par: number }[]; par: number }

/** Par for each hole, set from test rounds by the computer players (tools/check-holes.mjs). */
const PARS: Record<string, number[]> = {
  "mill":[2,2,2,2,3,2,2,3,3,2,2,2,2,2,2,2,2,3],
  "sky":[2,2,4,2,2,2,2,2,2,2,2,2,2,3,3,4,2,4],
  "neon":[2,2,2,2,2,2,2,2,2,2,2,3,4,2,3,2,2,3],
  "cove":[2,2,2,2,3,3,4,3,2,2,2,2,2,2,2,2,2,3],
  "frost":[2,2,2,2,2,2,2,2,2,3,2,2,2,2,2,2,2,2],
  "magma":[2,2,2,3,2,3,4,2,2,3,2,2,2,2,4,2,2,4],
  "manor":[2,2,3,3,2,2,3,2,2,3,2,2,2,2,3,2,2,3],
  "temple":[2,3,2,3,2,2,4,2,2,4,2,2,2,2,2,3,4,4],
  "moon":[2,4,2,2,2,2,2,2,2,2,2,3,2,2,4,2,3,4],
};

const RAW = [
  { id: 'mill', name: 'Old Mill Classic', tag: 'Windmills, bank shots and flower beds. The one everybody knows.', level: 'Easy', g: 10, mu: 1.5, holes: `
First Putt|f7 e2
The Dogleg|f5 cr,.45 f3.5 e1.9
Little Hill|f3 f1 !ridge,0,1,1.5,.42 f5 e2
Garden Gate|f4 !arch,0,0,.9 f4 e2.1
Two Bricks|f3 !block,-.55,0,1.1,.35 f2.6 !block,.55,0,1.1,.35 f2.4 e2
The Windmill|f4.5 !mill,0,0,1.0 f4 e2.1
Bank It|w2.6 f5 cr,.5 cl,.5 f3 e2
Wishing Well|f3.5 o3 !hill,0,-2.6,1.5,-.35 f1.2 e1.9
Picket Fence|w2.8 f3 !post,-.7,0,.14 !post,0,0,.14 !post,.7,0,.14 f1.8 !post,-1.05,0,.14 !post,-.35,0,.14 !post,.35,0,.14 !post,1.05,0,.14 f3 e2.2
Horseshoe|f4 r180,2.4 f4 e1.9
Split Decision|w3.4,1.5 f2 !block,0,1.6,.5,3.4 f5 w2.2,1.5 f1 e2
The Bridge|f3 f2.4^.8 n w1.3 f3 N w2.2 f2.4^-.8 e2
Barn Door|f3.5 !slide,0,0,1.1,.55,4.5 f4 e2.1
Creek Bend|f3 !water,.75,1.4,.7,2.2 f3 l90,2.4 f2 !water,-.75,0,.7,2 f2.4 e2
Rolling Meadow|f2.5 !ridge,0,1,1.2,.35 f2.6 !ridge,0,1,1.2,.45 f2.6 !ridge,0,1,1.2,.35 f3 e2.1
The Corkscrew|f3 r270,2.6^-1.6 f4.6 e1.8
Millstone|f3 o3.2 !spin,0,-3.1,3.4,.9 f1.2 e2
The Grand Mill|f3 cr,.4 f3.6 !mill,0,0,1.2 f3 f1.4^.5 e2.2` },

  { id: 'sky', name: 'Skyline Rooftops', tag: 'Rooftop to rooftop, forty floors up. Mind the gaps.', level: 'Medium', g: 10, mu: 1.5, holes: `
Helipad|f5 e3
Penthouse Step|f4 f2^.6 f3 e2.1
First Leap|f4.5 f1.6/.35 w2.8 g1.5^-.3 f4 e2.3
Air Vents|f3 !block,-.6,0,.7,.7 f1.8 !block,.6,0,.7,.7 f1.8 !block,-.6,0,.7,.7 f2.6 e2
Ledge Walk|f3 nr f6 N f1 e2
Crosswind|f3.5 !fan,0,1.5,90,3.2,2.2,3.4 f4.5 e2.3
Fire Escape|f3^-.5 cr f2.6^-.5 cl f2.6^-.5 e2.1
Elevator|f4 !pist,0,0,2.2,3.6 f4 e2.1
Billboard Bank|w2.8 f4 cl,.55 f2 cr,.55 f3 e2
Skybridge|f3 n w1.1 f5 N w2.2 f2 e2
Water Tower|f3.5 o2.8 !post,0,-2.6,.95 f1.4 e2
Double Drop|f3 f1.2^-.7 f3 f1.2^-.7 f3 e2.2
Window Washer|w2.6 f4 !slide,0,0,.8,.9,3.4 f2.4 !slide,0,0,.8,.9,3.4,3.1 f3 e2
Corner Office|f3 cr f3 cr f3.2 !arch,0,0,.8 f2 e1.9
Antenna Farm|w3.4,1.4 f1.6 !post,-1,0,.18 !post,.3,.2,.18 !post,1.1,-.2,.18 f1.5 !post,-.5,0,.18 !post,.7,.1,.18 f1.5 !post,-1.1,0,.18 !post,.1,0,.18 !post,1.2,.1,.18 f2 w2.2,1.4 e2
Rooftop Run|f4 f1.8/.5 w3 g2.2^-.6 f3.6 cr,.5 f3 e2.2
High Wind|f3 cl,.4 f1 !fan,0,2,-90,3,2.2,4,4 f5 e2.3
Forty Floors|f3 r90,2.2^-.5 f3.4 f1.6/.4 w3 g2^-.7 f4 !slide,0,0,.9,1,4 f3 e2.3` },

  { id: 'neon', name: 'Neon Circuit', tag: 'Bumpers, boosters and loops inside a giant arcade machine.', level: 'Medium', g: 10, mu: 1.45, holes: `
Insert Coin|f3 !boost,0,1,.9,1.2,0,6 f6 e2.2
Bumper Alley|w3 f3 !bump,-.7,0 f1.7 !bump,.7,0 f1.7 !bump,-.7,0 f2.4 e2.2
The Loop|f5 w1.3 f1.5 loop1.05 f1.4 w2.2 f3 e2.2
Warp Zone|f4.5 !tube,0,0,a x f.01 g5^.01 f1 !out,0,-.4,a,0,2.4 f3 e2.2
Pinball|f3 o3.6 !bump,0,-5.2 !bump,-1.3,-3.6 !bump,1.3,-3.6 !bump,0,-2 f1 e2
Light Rail|f3 cr,.4 f1 !belt,0,1.5,2.2,3,0,2.6 f4 cl,.4 f2.4 e2
Slingshot|f2.5 !boost,0,0,1,1.2,0,8.5 r180,2.5~.5 f4 e2.3
Laser Gate|f4 !spin,0,0,1.9,1.5 f4 e2.1
Zigzag Bus|f2.6 cr,.4 cl,.4 f.8 cr,.4 cl,.4 f2 e2
Data Jump|f3.2 !boost,0,-.6,1,1.2,0,7.5 f1.8/.45 w3 g2.6^-.4 f4.5 e2.4
Double Loop|f4.6 !boost,0,-1,1.1,1.2,0,9.6 w1.3 f1 loop1 f1.2 loop1 f1.4 w2.2 f3 e2.3
Tilt|w3 f2.6 !bump,0,0,.45 f2 !bump,-1,0 !bump,1,0 f2 !bump,0,0,.45 f2.6 e2.2
Reverse Belt|f3 !belt,0,2,2.2,1.5,180,1.6 f6.5 e2
Firewall|w2.8 f3.4 !slide,-.7,0,.9,.4,2.6 !slide,.75,0,.9,.4,2.6,1.6 f3 !slide,0,0,1,.85,3 f3 e2.1
Orbit Ring|f3 o3.4 !post,0,-3.1,1.5 f1.4 e2
Glitch|w3.2 f3.6 !tube,-.9,0,a !tube,.9,0,b f1 !block,0,.4,3.2,.4 f1 !out,-.8,1,b,40,2 !out,.8,.4,a,0,3 f4.4 e2.2
Overclock|f3 !boost,0,-.6,1,1.1,0,9 l180,2.6~.6 f1.2 r90,2.4~.5 f3.4 e2.3
Game Over|f4 !boost,0,-.6,1.1,1.2,0,9 w1.3 f1 loop1.05 f1 w2.8 f2 !bump,-.6,0 !bump,.7,1 f3.4 !spin,0,0,1.8,1.4 f2.4 e2.3` },

  { id: 'cove', name: 'Cutlass Cove', tag: 'Docks, sandbars and a very patient crab.', level: 'Medium', g: 10, mu: 1.5, holes: `
Shove Off|f6.5 !sand,.7,-2,.7,1.6 e2.1
The Gangplank|f3 n w1.2 f3.5 N w2.2 f2 e2
Crab Walk|f3.6 !slide,0,0,.75,.75,3.2 f3.6 e2.1
Sandbar|w2.8 f2.8 !sand,-.6,1,1.5,2 f3.4 !sand,.7,0,1.3,1.8 f2.6 e2.1
Tide Pool|f3 o3.2 !water,0,-3,2.4,2.4 f1.2 e2
Dock Bend|f3.4 cr,.4 nl f3.6 N cl,.4 f2.6 e2
Cannon Shot|f3 !boost,0,0,1.1,1.2,0,8.4 f1.8/.5 w3 g3^-.5 f4.4 e2.4
Barrel Roll|w2.8 f3.2 !post,-.6,0,.34 !post,.8,.3,.34 f1.9 !post,.2,0,.34 f1.7 !post,-.9,0,.34 !post,.9,0,.34 f2.6 e2.1
The Hold|f3.6 f1 !arch,0,0,.8 f2^-.6 cr f3 e1.9
Whirlpool|f3 o3 !well,0,-2.8,1.9,7 !hill,0,-2.8,1.6,-.28 f1.6 e2
Rope Bridge|f2.6 f1.6^.6 n w1.1 f2.4^-.3 f2.4^.3 N w2.2 f1.6^-.6 f1 e2.1
Smuggler Tunnel|w2.8 f4.2 !tube,1,0,a !block,-.6,1,1.7,.3 f3 !out,1,.5,a,0,2.6 f3.4 e2
Low Tide|w3 f2.6 !water,-.9,1.4,1.2,2.6 f3 !water,.9,1.4,1.2,2.6 f4 e2.2
Ship Wheel|f4 !mill,0,0,1.3 f2.6 cl,.4 f2.4 e2
Kraken|w3.4 f3 !pist,-1,0,.9,3 !pist,.2,.5,.9,3,2 !pist,1.2,0,.8,3,4 f2.4 !pist,-.6,0,.9,3,1 !pist,.8,.3,.9,3,3 f3.2 e2.2
Reef Runner|f3 l90,2.2 !sand,.6,0,.9,1.4 f2.4 r90,2.2 !sand,-.6,0,.9,1.4 f3 e2
Broadsides|f3 !slide,0,0,.8,.7,3 f2.2 !slide,0,0,.8,.7,2.6,1.5 f2.2 !slide,0,0,.8,.7,3.4,3 f2.6 e2.1
Dead Man's Drop|f3 cr,.4 f2.6 !pend,0,0,.45,3.6 f2 !boost,0,0,1.1,1.2,0,7.8 f1.6/.4 w3 g2.6^-.7 f4 e2.4` },

  { id: 'frost', name: 'Frostbite Peak', tag: 'Slick ice, bobsled banks and long, long rollouts.', level: 'Hard', g: 10, mu: .95, holes: `
Cold Start|f8 e2.3
Black Ice|f3 !ice,0,2,2.2,3.6 f6 e2.3
Bobsled|f2.6 f1.4^-.5 r90,2.6~.6^-.3 l90,2.6~.6^-.3 f3.6 e2.4
Snowdrift|f3 !hill,-.5,0,1.1,.4 f2.2 !hill,.6,0,1.1,.4 f3.4 e2.2
Frozen Pond|f3 o3.4 !ice,0,-3.1,4.6,4.6 !post,0,-3.1,.5 f1.4 e2
Ski Jump|f3 f3^-1.2 f1.4/.3 w3.2 g2.4^-.3 f5 e2.6
Icicles|w3 f3 !post,-.9,0,.16 !post,.1,.4,.16 !post,1,0,.16 f2 !post,-.5,0,.16 !post,.6,.3,.16 f3.4 e2.2
Snow Plow|w2.6 f4 !slide,0,0,1.2,.7,4.4 f4.4 e2.2
Switchback|f3 r180,2 f2.6 l180,2 f3.4 e2
Polar Vortex|f3 o3 !spin,0,-2.7,3.6,1.1 !ice,0,-2.7,3.4,3.4 f1.4 e2.1
Avalanche|f2.4 f2.4^-1 f1.6 !block,-.6,0,.9,.4 f2 !block,.6,0,.9,.4 f3.4 e2.3
Igloo|f4 o2.4 !arch,0,-4,.9 f1.2 !arch,0,-.4,.9 f2.6 e2.1
Thin Ice|f3 !water,-.8,1.8,.6,3.4 !water,.8,1.8,.6,3.4 f5.6 e2.2
Half Pipe|f3 l90,2.6~.7 r180,2.6~.7 f3 e2.3
Turbine|f4.4 !mill,0,0,.9 f1 !ice,0,1.4,2.2,2 f4 e2.3
Snowball Fight|w3 f3 !bump,-.8,0,.36,2.6 !bump,.8,0,.36,2.6 f2 !bump,0,0,.36,2.6 f3.6 e2.3
Crevasse|f4 n w1.4 f2 g1.4^-.35 w2.6 N f3.6 cl,.4 f3 e2.3
The Summit|f3 f2.4^.9 f1.4 r270,2.7~.5^-2 f3 !slide,0,0,.8,.7,3.6 f3 e2.4` },

  { id: 'magma', name: 'Magma Works', tag: 'A foundry on a volcano: hammers, pistons and conveyor belts.', level: 'Hard', g: 10, mu: 1.5, holes: `
Preheat|f3.6 !belt,0,0,2.2,2,0,2.4 f4.6 e2.1
Hammer Time|f4 !pend,0,0,.62,3.2 f4 e2.1
Piston Row|f3.4 !pist,0,0,2.2,3.4 f2 !pist,0,0,2.2,3.4,2 f3.4 e2.1
Catwalk|f3 n w1.2 f2.4 cr f2.4 N w2.2 f2 e2
Slag Pit|w3 f3 !hill,0,1,1.4,-.4 !post,0,1,.22 f5 e2.1
Conveyor Cross|w2.6 f3 !belt,0,1.4,2.6,2.2,90,2.4 f4.4 !belt,0,0,2.6,1.8,-90,2.4 f3 e2.1
Lava Leap|f3.6 f1.8/.5 w3 g2.4^-.5 f4 e2.3
Twin Hammers|f3.4 !pend,0,0,.62,3 f2.4 !pend,0,0,.62,3,1.6 f3.6 e2.1
Furnace Door|f4 !arch,0,0,.8 !pist,0,-1,1.6,3 f4 e2.1
Uphill Haul|f2.6 !belt,0,2.4,2.2,3.6,0,2.2 f5^1 f2 cl,.4 f3 e2
Gear Room|w3.4 f3.4 !spin,-.75,0,1.7,1.4 !spin,.8,1.8,1.7,-1.4 f5 e2.3
Molten Bend|f3 !water,.8,1,.6,2 f2.4 cr,.4 !water,.8,1.4,.6,2 f4 e2
Quench Tank|f3 o3.2 !water,-1.2,-3,1.6,3 !water,1.2,-3,1.6,3 f1.4 e2.1
Drop Forge|f3 f1.4^-.8 f1.6 !pist,0,0,2.2,3 f2 cr,.4 f3 e2
Assembly Line|w2.8 f3 !belt,0,1,2.8,1,180,1.2 !slide,0,2.2,.8,.9,3 !belt,0,3.6,2.8,1,180,1.2 !slide,0,4.8,.8,.9,3,2 f8 e2.2
Chain Reaction|f3 !boost,0,-.6,1,1.1,0,8.6 l90,2.4~.5 f1 !pend,0,.6,.62,2.8 f3 r90,2.4 f2.4 e2.1
Crucible|w3 f3 f2^.7 f1 !hill,0,1.6,1.4,-.35 !bump,0,1.6,.3 f4.4 f1.4^-.7 e2.3
Eruption|f3 !pist,0,0,2.2,3.2 f2 !pend,0,.4,.62,3 f2.6 !boost,0,-.4,1.1,1.2,0,8.4 f1.8/.5 w3 g3^-1 f4 cl,.5 f2.4 e2.3` },

  { id: 'manor', name: 'Hollow Manor', tag: 'Secret passages, restless ghosts and a clock that never stops.', level: 'Medium', g: 10, mu: 1.5, holes: `
Front Gate|f4 !arch,0,0,1.1 f4 e2.1
Ghost Crossing|f3.8 !slide,0,0,.8,.75,4 f3.8 e2.1
Secret Passage|f3.6 !tube,.65,0,a f1.4 !block,0,0,1.2,.35 f2 cr,.4 f1 !out,0,0,a,0,2.4 f3 e2
Graveyard|w3.2 f3 !block,-.9,0,.6,.24 !block,.2,.2,.6,.24 !block,1.2,0,.5,.24 f1.7 !block,-.3,0,.6,.24 !block,.8,.1,.6,.24 f1.7 !block,-1,0,.6,.24 !block,.3,0,.6,.24 f2.4 e2.2
Grandfather Clock|f4 !pend,0,0,.6,4 f4 e2.1
Spiral Stair|f2.6 l270,2.5^-1.6 f4.6 e2
Library Shelf|w2.8 f3 !block,-.7,0,1.4,.4 f2.2 !block,.7,0,1.4,.4 f2.2 !block,-.7,0,1.4,.4 f2.8 e2.1
Seance|f3 o3 !spin,0,-2.8,2.8,.7 f1.4 e2
Cellar Door|f3 !tube,0,1.4,a f1.6 !water,0,1.2,2.2,1.2 f3.4 !out,0,0,a,0,2.2 f3 e2.1
Creaky Bridge|f3 n w1.2 f2 cl f2 N w2.2 f2.6 e2
Hall of Doors|f3.4 !arch,-.0,0,.75 f2.4 !slide,0,0,.8,.7,3.4 f2.2 !arch,0,0,.75 f2.6 e2.1
Crooked Hall|f2.6 r45,2 f1.2 l90,2 f1.2 r45,2 f2.6 e2
Clock Tower|f4.2 !mill,0,0,.8 f3 cr,.4 f3 e2
Phantom Wind|w2.8 f3 !fan,0,2,90,3.4,2.8,4,5 !post,0,2,.3 f6.4 e2.2
Pumpkin Patch|w3.2 f3 !post,-.8,0,.36 !post,.6,.4,.36 f1.9 !post,-.2,0,.36 !post,1.1,.3,.36 f1.9 !post,-1,0,.36 !post,.5,.2,.36 f2.6 e2.2
Haunted Swing|w2.6 f3.4 !pend,0,0,.7,3 f2 !slide,0,0,.8,.8,3.2 f2 !pend,0,0,.7,3,1.5 f3 e2.1
Trapdoor|w3 f3.4 !tube,-.85,0,a !tube,0,.1,b !tube,.85,0,c f1.4 !block,0,0,3,.4 f1.6 !out,-.7,0,b,20,2.2 !out,.7,.4,c,-20,2 !out,0,1.6,a,0,3 f4.4 e2.2
Midnight|f3 !slide,0,0,.8,.7,3.4 f2 cl,.4 f1.6 !mill,0,1,1.1 f3.6 cr,.4 f1.4 !pend,0,.4,.6,3 f3 e2.2` },

  { id: 'temple', name: 'Sunken Temple', tag: 'Stone traps and hidden steps, deep in the jungle.', level: 'Hard', g: 10, mu: 1.5, holes: `
Stone Path|f3 !hill,-.7,0,1,.3 f5 e2.1
The Steps|f2.6 f1^.35 f1 f1^.35 f1 f1^.35 f2 e2.1
Boulder Swing|f3.8 !pend,0,0,.66,3.4 f4 e2.1
Offering Bowl|f3 o3 !hill,0,-2.7,2.3,-.32 f1.2 e2
Snake Path|f2.4 r90,1.8 l180,1.8 r90,1.8 f2.4 e2
Pillars|w3.2 f3 !post,-.8,0,.3 !post,.8,0,.3 f1.8 !post,0,0,.3 f1.8 !post,-.8,0,.3 !post,.8,0,.3 f2.6 e2.2
Rising Stones|w2.6 f3.2 !pist,-.65,0,1.25,3.2 !pist,.65,0,1.25,3.2,3.14 f2.2 !pist,-.65,0,1.25,3.2,3.14 !pist,.65,0,1.25,3.2 f3.4 e2.1
Quicksand|w2.8 f2.6 !sand,0,1.4,1.6,2.4 f4 !sand,-.8,0,1.2,2 f3 e2.1
Idol Hill|f3 o3 !mesa,0,-2.8,1.7,.5,.35 !post,0,-2.8,.34 f1.4 e2
Rope and River|f3 f1.4^.4 n w1.3 f3.4 N w2.2 f1.4^-.4 f1 cr,.4 f2.4 e2
Sun Wheel|f4.2 !mill,0,0,1.4 f2 !ridge,0,1,1.1,.35 f4 e2.1
Hidden Door|w3 f4 !tube,1.05,0,a !block,-.5,.9,2,.35 f2.4 !hill,0,.4,1.2,.35 f1.6 !out,0,0,a,0,3 f3.6 e2.1
Temple Leap|f3.8 f1.7/.45 w2.8 g2.2^-.2 f2.4 f1.8/.45 w3 g2.2^-.4 f4 e2.3
Crocodile Creek|w2.6 f3 !water,0,1.4,2.6,1.2 !tube,-.8,.1,a !tube,.8,.1,b f3 !out,-.7,0,b,0,2.4 !out,.7,.8,a,0,1.8 f4 e2.1
Serpent Coil|f3 r180,2.4^-.7 f1.6 r90,2.4^-.4 f1.6 e1.9
Guardian Gates|w2.6 f3.2 !slide,-.65,0,1.2,.5,3.4 f1.9 !slide,.65,0,1.2,.5,3.4,1.6 f1.9 !slide,-.65,0,1.2,.5,3.4,3.1 f2.8 e2.1
Ruined Bridge|f3 n w1.3 f2 g1^-.25 f2 cl f2 N w2.2 f2.6 e2.1
Heart of the Temple|f3 !pend,0,0,.62,3 f2 f2^.8 f1 !pist,0,.6,2.2,3.2 f2.6 f1.6/.35 w3 g2^-.8 f3 !spin,0,.4,2,1.2 f3 e2.3` },

  { id: 'moon', name: 'Moonbase 18', tag: 'Less than half the gravity. Everything flies.', level: 'Hard', g: 4.6, mu: 1.1, holes: `
Small Step|f3.6 !hill,0,0,1,.35 f5 e2.4
Giant Leap|f4 f1.8/.45 w3.2 g3^-.3 f5 e2.6
Crater Rim|f3 o3.2 !hill,0,-3,2,-.6 f1.4 e2.2
Gravity Well|w3.2 f3 !well,.8,2,1.7,4 f6 e2.3
Solar Array|w3 f3 !block,-.7,0,1,.3,25 f1.9 !block,.7,0,1,.3,-25 f1.9 !block,-.7,0,1,.3,25 f3 e2.3
Airlock|f3.8 !pist,0,0,2.2,4 f1.6 !arch,0,0,.9 f4 e2.2
Moon Buggy|w2.8 f3.6 !slide,0,0,1,.85,4 f4.6 e2.3
Launch Loop|f4.4 w1.4 f1 loop1.4 f1.4 w2.4 f3.6 e2.4
Low Orbit|f2.6 !boost,0,0,1,1.2,0,7 r180,2.8~.7 f4 e2.4
Twin Moons|w3.4 f3 !well,-.9,1.6,1.4,3.5 !post,-.9,1.6,.34 !well,.9,3.4,1.4,3.5 !post,.9,3.4,.34 f7 e2.4
Radar Dish|f4.2 !mill,0,0,.8 f4.6 e2.3
Satellite Hop|f3.6 f1.4/.35 w2.8 g2.4^-.1 f1.8 f1.4/.35 w3 g2.4^-.3 f4.4 e2.5
Teleporter|w2.6 f4 !tube,0,0,a x f.01 g4^1 f1 !out,0,-.4,a,0,2.2 f2.2 cr,.4 f3 e2.2
Rover Track|f3 !hill,.6,0,.9,.4 f1.6 !hill,-.6,0,.9,.4 f1.6 !hill,.6,0,.9,.4 f1.6 !hill,-.6,0,.9,.4 f3 e2.3
Dark Side|f3 l90,2.4 f2 !spin,0,0,1.9,1.1 f2.4 l90,2.4 f3 e2.2
Meteor Shower|w3 f3.4 !pend,0,0,.8,3.6 f1.8 !pend,0,0,.8,3,1 f1.8 !pend,0,0,.8,3.4,2.4 f3.4 e2.4
Double Slingshot|f2.6 !boost,0,0,1,1.2,0,7.4 l180,2.8~.7 f2 !boost,0,-.4,1.2,1.2,0,6.2 r180,2.8~.6 f3.6 e2.5
One Giant Putt|f3 !well,0,1,1.4,2 f2.6 !boost,0,0,1.1,1.2,0,8 f2/.6 w3.4 g4.4^.3 f4.6 !spin,0,0,2.2,1 f3 f1.4^.5 e2.6` }
];

export const COURSES: Course[] = RAW.map(c => ({
  ...c, id: c.id as CourseId, par: PARS[c.id].reduce((a, b) => a + b),
  holes: c.holes.trim().split('\n').map((l, i) => { const [name, recipe] = l.split('|'); return { name, recipe, par: PARS[c.id][i] }; }),
}));
export const courseOf = (id: CourseId) => COURSES.find(c => c.id === id)!;

const built = new Map<string, Hole>();
/** The 3D hole, built once and shared: nothing about a game is kept in it. */
export function holeFor(id: CourseId, no: number): Hole {
  const key = `${id}${no}`;
  let h = built.get(key);
  if (!h) { const c = courseOf(id); built.set(key, h = TP.build(c.holes[no].recipe, c)); }
  return h;
}
