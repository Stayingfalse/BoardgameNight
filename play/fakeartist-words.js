// Things to draw for A Fake Artist Goes to New York, by category: our own list. "word|other name": the fake artist's guess may be either.
'use strict';
const LISTS = {
  'Animals': 'hedgehog, giraffe, octopus, snail, penguin, elephant, crocodile|alligator, owl, squirrel, camel, butterfly, tortoise|turtle, kangaroo, flamingo, bat, whale, spider, rabbit|bunny, peacock, jellyfish',
  'Food': 'pizza, ice cream|ice cream cone, fried egg|egg, pineapple, birthday cake|cake, hot dog|hotdog, bunch of grapes|grapes, doughnut|donut, Christmas pudding, mushroom, burger|hamburger, carrot, fish and chips|fish & chips, jacket potato|baked potato, lollipop, strawberry, sushi, toast',
  'At home': 'teapot, umbrella|brolly, toothbrush, armchair, washing machine, alarm clock|clock, ironing board, candle, bunk bed, toilet|loo, chandelier, vacuum cleaner|hoover, bathtub|bath, lamp, wheelie bin|bin, key, frying pan|pan, ladder, scissors, doorbell',
  'Getting around': 'bicycle|bike, hot air balloon|balloon, submarine, tractor, double-decker bus|bus, helicopter, skateboard, canal boat|narrowboat|barge, rocket|space rocket, steam train|train, sailing boat|sailboat|yacht, unicycle, ambulance, cable car, scooter, digger|excavator, aeroplane|airplane|plane, wheelbarrow',
  'Places': 'lighthouse, castle, igloo, desert island|island, volcano, football pitch, windmill, zoo, farm, beach, circus, church, car park, supermarket, waterfall, bridge, playground, graveyard|cemetery',
  'People and jobs': 'pirate, dentist, clown, astronaut|spaceman, chef|cook, firefighter|fireman, ballet dancer|ballerina, wizard, king, hairdresser|barber, scuba diver|diver, magician, knight, cowboy, burglar|robber|thief, lollipop lady|lollipop man, vampire|dracula, mermaid',
  'Sport and games': 'tennis, darts, bowling|ten pin bowling, golf, basketball, snooker|pool|billiards, archery, surfing, boxing, fishing, chess, skiing, rowing, table tennis|ping pong, cricket, gymnastics, sumo wrestling|sumo, hopscotch',
  'Clothes': 'top hat|hat, wellies|wellington boots|wellingtons, bow tie, bikini, glasses|spectacles, high heels|heels, mittens|gloves, crown, scarf, dungarees, dressing gown, socks, bobble hat|woolly hat, handbag|bag, wristwatch|watch, kilt',
  'Out in nature': 'rainbow, cactus, snowflake, sunflower, palm tree, lightning, mountain, shooting star, beehive, bird\'s nest|nest, acorn, tornado|whirlwind, moon|crescent moon, icicle, autumn leaf|leaf, spider\'s web|web|cobweb, sunset',
  'Music and fun': 'guitar, drum kit|drums, piano, violin|fiddle, trumpet, harp, bagpipes, roller coaster, Ferris wheel|big wheel, fireworks, disco ball|glitter ball, headphones, microphone, bouncy castle, helter-skelter, saxophone',
  'Stories and myths': 'dragon, unicorn, ghost, treasure map|map, magic carpet|flying carpet, witch\'s broom|broomstick|broom, gingerbread house, robot, alien, genie\'s lamp|magic lamp|genie, beanstalk, Loch Ness monster|Nessie, snowman, haunted house, giant, Yeti|bigfoot, Trojan horse',
  'Famous sights': 'Eiffel Tower, Big Ben, Statue of Liberty, pyramids|pyramid, Stonehenge, Tower Bridge, Leaning Tower of Pisa|tower of pisa, London Eye, Great Wall of China, Taj Mahal, Mount Rushmore, Sydney Opera House|opera house, Angel of the North, Golden Gate Bridge',
  'In the bag or shed': 'backpack|rucksack, torch|flashlight, magnifying glass, paintbrush, hammer, saw, tent, camera, watering can, lawnmower|mower, Swiss army knife|penknife, binoculars, deckchair, fishing rod, spade|shovel, garden gnome|gnome',
};
// [category, word, other names…]
module.exports = Object.entries(LISTS).flatMap(([c, l]) => l.split(', ').map(w => [c, ...w.split('|')]));
