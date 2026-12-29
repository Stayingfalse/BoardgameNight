// Spyfall's Global places: made from play/spyfall-places.js. A place with another name elsewhere shows both; two that only the British know are swapped. Nine jobs each.
'use strict';
const PLACES = require('./spyfall-places');
const NAME = { // [the name to show, jobs if the usual ones wouldn't mean much elsewhere]
  'Village fête': ['Village fête / Fair', 'Cake judge|Priest|Raffle ticket seller|Brass band player|Face painter|Giant pumpkin grower|Lemonade volunteer|Ring toss owner|Lost child'],
  'Chippy': ['Chippy / Fish and chips', 'Fryer|Cashier|Potato peeler|Hungry teenager|Health inspector|Delivery rider|Regular who never pays with a card|Tourist trying it once|Fish supplier'],
  'Motorway services': ['Motorway services / Rest stop', 'Truck driver|Coffee barista|Bus tour leader|Car park attendant|Tired parent|Breakdown mechanic|Cleaner|Sports fan on the way home|Arcade machine repairer'],
  'Allotments': ['Allotments / Community garden', 'Champion pumpkin grower|Beekeeper|Committee chair|Complete beginner|Scarecrow maker|Compost expert|Neighbour with too many tomatoes|Shed builder|Slug hunter'],
  'Car boot sale': ['Car boot sale / Flea market', 'Early bird bargain hunter|Seller of old videos|Antiques dealer|Burger van cook|Field owner|Haggler|Child selling toys|Parking marshal|Collector of teapots'],
  'Launderette': ['Launderette / Laundromat', 'Attendant|Student with a month of socks|Machine engineer|Person who lost a sock|Someone reading a paperback|Dry cleaner|Hotel sheet collector|Neighbour with a broken washer|Change machine refiller'],
  'Caravan park': ['Caravan park / RV park', 'Site warden|Bingo caller|Kids\' club leader|First-time driver|Awning wrestler|Shower block cleaner|Long-stay resident|Gas bottle seller|Camper with no can opener'],
  'Seaside pier': ['Seaside pier', 'Ice cream seller|Fortune teller|Angler|Arcade cashier|Ferris wheel operator|Deckchair attendant|Candy maker|Seagull with a chip|Day tripper'],
  'Pub quiz': ['Pub quiz / Trivia night', 'Quizmaster|Pub owner|Team captain|Person who only knows sport|Cheat with a phone|Bar staff|Scorer|Regular at the wrong table|Raffle ticket seller'],
  'Swimming baths': ['Swimming pool'],
  'Crazy golf': ['Crazy golf / Mini golf'],
  'Stately home': ['Stately home / Mansion'],
  'Post office': ['Post office', 'Counter clerk|Mail carrier|Parcel sorter|Stamp collector|Person sending a huge box|Pensioner first in line|Passport form checker|Van driver|Greeting card buyer'],
  'Vet\'s surgery': ['Vet / Animal hospital', 'Vet|Nurse|Receptionist|Owner of a sick hamster|Farmer|Nervous cat owner|Dog in a cone|Parrot trainer|Student in training'],
  'Charity shop': ['Charity shop / Thrift store', 'Manager|Volunteer ironing shirts|Jigsaw checker|Bargain hunter|Donor with ten bags|Vintage clothes dealer|Window dresser|Book sorter|Person looking for a costume'],
  'Escape room': ['Escape room', 'Game master|Puzzle designer|Team know-it-all|Panicker|Prop maker|Bachelorette party guest|Key finder|Actor in a closet|Boss on a team day'],
  'The tip': ['The tip / Garbage dump', 'Site supervisor|Garbage truck driver|Person with an old sofa|Glass sorter|Gull scarer|Furniture rescuer|Crusher operator|DIY dad|City inspector'],
  'Car ferry': ['Car ferry', 'Captain|Deckhand|Seasick passenger|Duty-free cashier|Motorcyclist|Truck driver|Car deck marshal|Cabin cleaner|Dog walker on deck'],
  'Festival campsite': ['Music festival', 'Headline singer|Security guard|Rain boot seller|Person who lost their tent|Falafel cook|Toilet cleaner|First aider|Sound technician|Someone who hasn\'t slept'],
  'Steam railway': ['Steam railway / Steam train'],
  'Santa\'s grotto': ['Santa\'s grotto / Santa\'s village'],
  'Ghost walk': ['Ghost walk / Ghost tour', 'Guide in a cloak|Sceptic|Actor behind a wall|Lantern carrier|History teacher|Tourist who screams|Ghost hunter|Pub owner|Person at the back'],
  'Christmas panto': ['Ski resort', 'Ski instructor|Lift operator|Beginner on the baby slope|Snowboarder|Mountain rescuer|Hot chocolate seller|Boot rental clerk|Snowplough driver|Guest who never leaves the bar'],
  'Village cricket': ['Football / Soccer stadium', 'Goalkeeper|Referee|Star striker|Head coach|Hot dog seller|TV commentator|Mascot|Fan with a drum|Groundskeeper'],
};
module.exports = PLACES.map(p => { const n = NAME[p.name]; return n ? { name: n[0], jobs: n[1] ? n[1].split('|') : p.jobs } : p; });
