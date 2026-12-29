// Insider's Global words: made from play/insider-words.js. BOTH: things with another name elsewhere show both (either counts). OUT: too British to guess. IN: known everywhere.
'use strict';
const WORDS = require('./insider-words');
const list = s => s.trim().split(/\s*[,\n]\s*/);
const BOTH = list(`
tin opener / can opener, washing-up sponge / dish sponge, tea towel / dish towel, flask / thermos, wardrobe / closet, duvet / comforter, toilet roll / toilet paper, clothes peg / clothespin
spanner / wrench, torch / flashlight, hosepipe / garden hose, sticky tape / Scotch tape, blackboard / chalkboard, ink stamp / rubber stamp
wellington boots / rain boots, bobble hat / pom-pom hat, zip / zipper, pyjamas / pajamas, handbag / purse, rucksack / backpack
sweetcorn / corn, crisps / potato chips, biscuit / cookie, jelly / Jell-O, candyfloss / cotton candy, ladybird / ladybug
motorbike / motorcycle, fire engine / fire truck, sailing boat / sailboat, sledge / sled, caravan / camper, pram / baby carriage
zebra crossing / crosswalk, roundabout / traffic circle, lamp post / street light, postbox / mailbox, telephone box / phone booth, litter bin / trash can, lift / elevator
seesaw / teeter-totter, bouncy castle / bounce house, water pistol / water gun, skipping rope / jump rope, football / soccer ball, snooker table / pool table
mobile phone / cell phone, conker / horse chestnut, plaster / Band-Aid, false teeth / dentures, shopping trolley / shopping cart, cash machine / ATM, rubbish lorry / garbage truck, bird box / birdhouse
`);
const OUT = ['sausage roll', 'mince pie', 'Christmas cracker', 'cricket bat'];
const IN = list(`
hamburger, hot dog, taco, pretzel, croissant, waffle, sushi, maple syrup, peanut butter, bagel
baseball bat, basketball, snowboard, ice skates, scooter, pinball machine, hammock, barbecue grill, cowboy hat, sombrero
school bus, pickup truck, skyscraper, pyramid, palm tree, raccoon, skunk, panda, wolf, lobster
`);
const named = new Map(BOTH.map(w => [w.split(' / ')[0], w]));
module.exports = { BOTH, OUT, IN, GLOBAL: [...WORDS.filter(w => !OUT.includes(w)).map(w => named.get(w) || w), ...IN] };
