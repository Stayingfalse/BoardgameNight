// That's Not a Hat: the gifts, as [picture, name]. Pictures: assets/thatsnotahat-cards.svg (Fluent Emoji by Microsoft, MIT licence).
'use strict';
module.exports = `top-hat Hat|billed-cap Cap|womans-hat Sun hat|crown Crown|socks Socks|gloves Gloves|scarf Scarf|womans-boot Boot
running-shoe Trainer|thong-sandal Flip-flop|high-heeled-shoe High heel|umbrella Umbrella|handbag Handbag|backpack Backpack|briefcase Briefcase|t-shirt T-shirt
jeans Jeans|dress Dress|glasses Glasses|sunglasses Sunglasses|necktie Tie|ring Ring|lipstick Lipstick|key Key
locked Padlock|hammer Hammer|axe Axe|screwdriver Screwdriver|carpentry-saw Saw|ladder Ladder|bucket Bucket|broom Broom
basket Basket|toothbrush Toothbrush|soap Soap|sponge Sponge|plunger Plunger|candle Candle|flashlight Torch|light-bulb Light bulb
alarm-clock Alarm clock|watch Watch|hourglass-done Egg timer|telephone Telephone|camera Camera|radio Radio|television Television|guitar Guitar
trumpet Trumpet|drum Drum|saxophone Saxophone|maracas Maracas|teddy-bear Teddy bear|balloon Balloon|kite Kite|yo-yo Yo-yo
soccer-ball Football|basketball Basketball|skateboard Skateboard|sled Sledge|teapot Teapot|hot-beverage Cup of tea|wine-glass Wine glass|spoon Spoon
banana Banana|pineapple Pineapple|pizza Pizza|hot-dog Hot dog|doughnut Doughnut|birthday-cake Cake|pretzel Pretzel|cactus Cactus
sunflower Sunflower|mushroom Mushroom|closed-book Book|newspaper Newspaper|envelope Envelope|pencil Pencil|paintbrush Paintbrush|scissors Scissors
magnet Magnet|telescope Telescope|chair Chair|bed Bed|toilet Toilet|bathtub Bath|door Door|mirror Mirror
trophy Trophy|bell Bell|razor Razor|roll-of-paper Toilet roll|toolbox Toolbox|boomerang Boomerang|banjo Banjo|bone Bone
croissant Croissant|cooking Frying pan|goggles Goggles|purse Purse|coat Coat`.split(/[|\n]/).map(x => [x.slice(0, x.indexOf(' ')), x.slice(x.indexOf(' ') + 1)]);
