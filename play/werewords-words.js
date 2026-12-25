// The secret words the Mayor chooses from: the Discord bot's own list, tidied for a family stream. A .js file, not .json: the Dockerfile copies *.js only.
'use strict';
module.exports = [
  // geography & landmarks
  'Africa', 'Alps', 'Amazon', 'America', 'Antarctica', 'Australia', 'Beijing', 'Berlin', 'Bermuda', 'Canada', 'China', 'Egypt',
  'England', 'Europe', 'France', 'Germany', 'Greece', 'Himalayas', 'Hollywood', 'Iceland', 'India', 'London', 'Mexico', 'Moscow',
  'New York', 'Olympus', 'Pacific', 'Rome', 'Russia', 'Sahara', 'Tokyo', 'Washington',
  // animals & creatures
  'Alien', 'Angel', 'Bat', 'Bear', 'Buffalo', 'Bug', 'Calf', 'Cat', 'Centaur', 'Chick', 'Crane', 'Cricket', 'Dinosaur', 'Dog',
  'Dragon', 'Duck', 'Dwarf', 'Eagle', 'Elephant', 'Fish', 'Fly', 'Frog', 'Ghost', 'Giant', 'Goat', 'Hawk', 'Horse', 'Kangaroo',
  'Lizard', 'Lion', 'Mammoth', 'Monkey', 'Mosquito', 'Octopus', 'Parrot', 'Penguin', 'Phoenix', 'Pig', 'Platypus', 'Rabbit',
  'Rat', 'Reindeer', 'Scorpion', 'Seal', 'Shark', 'Slug', 'Snake', 'Spider', 'Squirrel', 'Tiger', 'Turkey', 'Unicorn', 'Vampire',
  'Walrus', 'Whale', 'Worm', 'Zombie',
  // food & drink
  'Apple', 'Bacon', 'Banana', 'Bean', 'Beer', 'Berry', 'Biscuit', 'Bread', 'Cake', 'Carrot', 'Cheese', 'Cherry', 'Chocolate',
  'Coffee', 'Curry', 'Egg', 'Gum', 'Ham', 'Hamburger', 'Honey', 'Ice Cream', 'Jam', 'Ketchup', 'Kiwi', 'Lemon', 'Lemonade',
  'Milk', 'Mint', 'Mustard', 'Olive', 'Onion', 'Orange', 'Pea', 'Peach', 'Peanut', 'Pie', 'Pizza', 'Popcorn', 'Potato', 'Pumpkin',
  'Rice', 'Salad', 'Salt', 'Smoothie', 'Soup', 'Sugar', 'Tea', 'Toast',
  // professions & people
  'Agent', 'Astronaut', 'Blacksmith', 'Boss', 'Boxer', 'Captain', 'Cook', 'Cowboy', 'Dentist', 'Detective', 'Director', 'Doctor',
  'Driver', 'Gangster', 'Groom', 'Gymnast', 'Jeweller', 'Jockey', 'Judge', 'King', 'Knight', 'Lawyer', 'Lumberjack', 'Magician',
  'Medic', 'Millionaire', 'Ninja', 'Nurse', 'Pilot', 'Pirate', 'Police', 'Princess', 'Queen', 'Scientist', 'Smuggler', 'Soldier',
  'Spy', 'Teacher', 'Thief', 'Undertaker', 'Viking', 'Waitress', 'Wizard',
  // objects & tools
  'Ambulance', 'Axe', 'Balloon', 'Battery', 'Bell', 'Belt', 'Blueprint', 'Board', 'Bolt', 'Bomb', 'Bottle', 'Bow', 'Box', 'Bridge',
  'Brush', 'Button', 'Cane', 'Chain', 'Clock', 'Compass', 'Computer', 'Cone', 'Desk', 'Drill', 'Drum', 'Eraser', 'Fence', 'Flag',
  'Flute', 'Fork', 'Glasses', 'Guitar', 'Hammer', 'Helmet', 'Hook', 'Hourglass', 'Ink', 'Key', 'Knife', 'Ladder', 'Lantern',
  'Laser', 'Lock', 'Microscope', 'Mirror', 'Needle', 'Net', 'Paddle', 'Paper', 'Pen', 'Piano', 'Pillow', 'Pipe', 'Racket', 'Radio',
  'Razor', 'Rope', 'Ruler', 'Saddle', 'Saw', 'Screen', 'Sextant', 'Shampoo', 'Shoe', 'Soap', 'Spoon', 'Stethoscope', 'Stick',
  'Tablet', 'Telescope', 'Tie', 'Torch', 'Typewriter', 'Umbrella', 'Vacuum', 'Watch', 'Whistle',
  // nature & space
  'Air', 'Ash', 'Asteroid', 'Aurora', 'Bay', 'Blizzard', 'Bonsai', 'Canyon', 'Cave', 'Cloud', 'Comet', 'Crater', 'Delta', 'Drought',
  'Earth', 'Earthquake', 'Eclipse', 'Field', 'Flood', 'Fog', 'Forest', 'Frost', 'Galaxy', 'Glacier', 'Grass', 'Ground', 'Ice',
  'Jupiter', 'Leaf', 'Lightning', 'Maple', 'Mars', 'Mercury', 'Moon', 'Mud', 'Nebula', 'Oasis', 'Orbit', 'Palm', 'Pine', 'Rain',
  'Rainbow', 'River', 'Rock', 'Sand', 'Saturn', 'Sky', 'Snow', 'Space', 'Star', 'Storm', 'Sun', 'Thunder', 'Tornado', 'Tundra',
  'Venus', 'Volcano', 'Water', 'Wave', 'Wind', 'Wood',
  // buildings & places
  'Aquarium', 'Arch', 'Attic', 'Bank', 'Bar', 'Barn', 'Bath', 'Beach', 'Casino', 'Castle', 'Cathedral', 'Church', 'Fort', 'Cliff',
  'Court', 'Embassy', 'Farm', 'Garden', 'Greenhouse', 'Hospital', 'Hotel', 'House', 'Igloo', 'Jail', 'Kitchen', 'Lab', 'Library',
  'Lighthouse', 'Market', 'Mill', 'Monastery', 'Motel', 'Museum', 'Opera', 'Park', 'Pentagon', 'Pool', 'Port', 'Prison', 'Pub',
  'Pyramid', 'Ranch', 'Saloon', 'School', 'Shed', 'Shop', 'Skyscraper', 'Stadium', 'Temple', 'Theatre', 'Tower', 'Tunnel', 'University',
  'Yard',
  // abstract concepts
  'Apathy', 'Beauty', 'Bliss', 'Change', 'Chaos', 'Cold', 'Courage', 'Death', 'Dream', 'Echo', 'Energy', 'Euphoria', 'Fair',
  'Fate', 'Force', 'Genius', 'Grace', 'Gravity', 'Harmony', 'Infinity', 'Irony', 'Life', 'Logic', 'Love', 'Luck', 'Memory',
  'Metaphor', 'Night', 'Paradox', 'Past', 'Peace', 'Point', 'Power', 'Rhythm', 'Secret', 'Shadow', 'Silence', 'Soul', 'Sound',
  'Time', 'Truth', 'Velocity', 'War', 'Wish',
];
