import { readFileSync, writeFileSync } from "fs";

// New pairs to add to wordPairs.js
const newPairs = [
  // ========= CARTOONS & ANIME =========
  { civilian: "Shinchan", undercover: "Doraemon", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Tom", undercover: "Jerry", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Ben 10", undercover: "Generator Rex", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Heatblast", undercover: "Four Arms", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Diamondhead", undercover: "XLR8", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Upgrade", undercover: "Ghostfreak", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Wildmutt", undercover: "Stinkfly", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Cannonbolt", undercover: "Ripjaws", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Way Big", undercover: "Humungousaur", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Swampfire", undercover: "Big Chill", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Echo Echo", undercover: "Jetray", category: "Cartoons & Anime", difficulty: 2 },
  { civilian: "Chromastone", undercover: "Brainstorm", category: "Cartoons & Anime", difficulty: 2 },
  { civilian: "Alien X", undercover: "Feedback", category: "Cartoons & Anime", difficulty: 2 },
  { civilian: "Naruto", undercover: "Goku", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Luffy", undercover: "Naruto", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Sasuke", undercover: "Vegeta", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Pikachu", undercover: "Charizard", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Mewtwo", undercover: "Lucario", category: "Cartoons & Anime", difficulty: 2 },
  { civilian: "Nobita", undercover: "Shinchan", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Oggy", undercover: "Cockroaches", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Chota Bheem", undercover: "Mighty Raju", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Motu", undercover: "Patlu", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Phineas", undercover: "Ferb", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "SpongeBob", undercover: "Patrick", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Bugs Bunny", undercover: "Daffy Duck", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Mickey Mouse", undercover: "Donald Duck", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Scooby Doo", undercover: "Shaggy", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Power Rangers", undercover: "Kamen Rider", category: "Cartoons & Anime", difficulty: 2 },
  { civilian: "Dora", undercover: "Diego", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Courage", undercover: "Scooby Doo", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Dexter", undercover: "Johnny Bravo", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Beyblade", undercover: "Bakugan", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Pokemon", undercover: "Digimon", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Itachi", undercover: "Kakashi", category: "Cartoons & Anime", difficulty: 2 },
  { civilian: "Gojo", undercover: "Sukuna", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Tanjiro", undercover: "Zenitsu", category: "Cartoons & Anime", difficulty: 2 },
  { civilian: "Eren", undercover: "Levi", category: "Cartoons & Anime", difficulty: 2 },
  { civilian: "One Piece", undercover: "Dragon Ball Z", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Death Note", undercover: "Attack on Titan", category: "Cartoons & Anime", difficulty: 1 },
  { civilian: "Jujutsu Kaisen", undercover: "Demon Slayer", category: "Cartoons & Anime", difficulty: 1 },

  // ========= SUPERHEROES & MARVEL/DC =========
  { civilian: "Iron Man", undercover: "Captain America", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Spider-Man", undercover: "Batman", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Thor", undercover: "Superman", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Hulk", undercover: "Thanos", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Black Panther", undercover: "Doctor Strange", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Avengers", undercover: "Justice League", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Wolverine", undercover: "Deadpool", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Joker", undercover: "Green Goblin", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Loki", undercover: "Ultron", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Captain Marvel", undercover: "Wonder Woman", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Black Widow", undercover: "Catwoman", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Flash", undercover: "Quicksilver", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Groot", undercover: "Rocket Raccoon", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Vision", undercover: "Jarvis", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Ant-Man", undercover: "Wasp", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Eternals", undercover: "Guardians of the Galaxy", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Wakanda", undercover: "Asgard", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Mjolnir", undercover: "Stormbreaker", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Infinity Stone", undercover: "Chaos Emerald", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Aquaman", undercover: "Namor", category: "Superheroes & Marvel/DC", difficulty: 2 },
  { civilian: "Venom", undercover: "Carnage", category: "Superheroes & Marvel/DC", difficulty: 2 },
  { civilian: "Hawkeye", undercover: "Green Arrow", category: "Superheroes & Marvel/DC", difficulty: 2 },
  { civilian: "Thanos", undercover: "Darkseid", category: "Superheroes & Marvel/DC", difficulty: 2 },
  { civilian: "Nick Fury", undercover: "Alfred", category: "Superheroes & Marvel/DC", difficulty: 2 },
  { civilian: "Shang-Chi", undercover: "Moon Knight", category: "Superheroes & Marvel/DC", difficulty: 2 },
  { civilian: "Vibranium", undercover: "Adamantium", category: "Superheroes & Marvel/DC", difficulty: 2 },
  { civilian: "Scarlet Witch", undercover: "Jean Grey", category: "Superheroes & Marvel/DC", difficulty: 2 },
  { civilian: "Gotham", undercover: "Metropolis", category: "Superheroes & Marvel/DC", difficulty: 1 },
  { civilian: "Tony Stark", undercover: "Bruce Wayne", category: "Superheroes & Marvel/DC", difficulty: 1 },

  // ========= INDIAN LEADERS & HISTORY =========
  { civilian: "Narendra Modi", undercover: "Jawaharlal Nehru", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "Mahatma Gandhi", undercover: "Subhash Chandra Bose", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "APJ Abdul Kalam", undercover: "Vikram Sarabhai", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "Indira Gandhi", undercover: "Rajiv Gandhi", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "Atal Bihari Vajpayee", undercover: "Manmohan Singh", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "Sardar Patel", undercover: "Bhagat Singh", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "Chandrashekhar Azad", undercover: "Mangal Pandey", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "Shivaji", undercover: "Maharana Pratap", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "Akbar", undercover: "Aurangzeb", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "Ashoka", undercover: "Chandragupta", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "Tipu Sultan", undercover: "Rani Laxmi Bai", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "Ambedkar", undercover: "Periyar", category: "Indian Leaders & History", difficulty: 2 },
  { civilian: "Ratan Tata", undercover: "Dhirubhai Ambani", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "Sachin Tendulkar", undercover: "Virat Kohli", category: "Indian Leaders & History", difficulty: 1 },
  { civilian: "MS Dhoni", undercover: "Kapil Dev", category: "Indian Leaders & History", difficulty: 1 },

  // ========= FUNNY COMPARISONS & DESI MEMES =========
  { civilian: "Monday", undercover: "Sunday", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Exam", undercover: "Holiday", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Maggi", undercover: "Top Ramen", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Parle G", undercover: "Marie Gold", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Frooti", undercover: "Maaza", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Thums Up", undercover: "Coca Cola", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Pepsi", undercover: "Sprite", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Kurkure", undercover: "Lays", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Hide and Seek", undercover: "Bourbon", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Good Day", undercover: "50-50", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Hajmola", undercover: "Pudin Hara", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Vicks", undercover: "Zandu Balm", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Fevicol", undercover: "Dendrite", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Nirma", undercover: "Surf Excel", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Bournvita", undercover: "Horlicks", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Amul Butter", undercover: "Mother Dairy", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Haldiram", undercover: "Bikano", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Baleno", undercover: "Swift", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Activa", undercover: "Jupiter", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Royal Enfield", undercover: "KTM", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Jio", undercover: "Airtel", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "BSNL", undercover: "Vi", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Auto Wala", undercover: "Ola Driver", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Chai Tapri", undercover: "Starbucks", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Dmart", undercover: "Reliance Fresh", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Croma", undercover: "Vijay Sales", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Old Monk", undercover: "Royal Stag", category: "Funny Comparisons & Desi Memes", difficulty: 2 },
  { civilian: "Kingfisher", undercover: "Budweiser", category: "Funny Comparisons & Desi Memes", difficulty: 2 },
  { civilian: "Pan Masala", undercover: "Gutka", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Hawai Chappal", undercover: "Crocs", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Jugaad", undercover: "Innovation", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Sharma Ji Ka Beta", undercover: "Topper", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Aunty", undercover: "Uncle", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Baraat", undercover: "Reception", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Arranged Marriage", undercover: "Love Marriage", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
  { civilian: "Gold Jewellery", undercover: "Property", category: "Funny Comparisons & Desi Memes", difficulty: 1 },
];

// Read existing file
const content = readFileSync("src/data/wordPairs.js", "utf-8");

// Generate new pair objects
const catCounters = {};
const pairObjects = newPairs.map(p => {
  const catKey = p.category.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/_$/, "");
  if (!catCounters[catKey]) catCounters[catKey] = 1;
  const num = String(catCounters[catKey]++).padStart(3, "0");
  return {
    id: `${catKey}_${num}`,
    civilian: p.civilian,
    undercover: p.undercover,
    category: p.category,
    timesPlayed: 0,
    lastPlayedSession: null,
    tags: [],
    difficulty: p.difficulty,
  };
});

// Insert before the closing ];
const insertPoint = content.lastIndexOf("];");
const before = content.slice(0, insertPoint - 1); // remove last newline before ];
const newEntries = pairObjects.map(p => "  " + JSON.stringify(p, null, 2).replace(/\n/g, "\n  ")).join(",\n");
const updated = before + ",\n" + newEntries + "\n];\n";

// Update total comment
const finalContent = updated.replace(
  /\/\/ Total pairs: \d+/,
  `// Total pairs: ${2791 + newPairs.length}`
);

writeFileSync("src/data/wordPairs.js", finalContent);
console.log(`Added ${newPairs.length} new pairs. Total: ${2791 + newPairs.length}`);
