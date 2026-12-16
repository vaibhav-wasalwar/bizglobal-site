// Pictures and groups for stock items (and dishes) without their own photo. Shared by the server and the forms.
export const GROUPS = ["Vegetable", "Fruit", "Meat", "Dairy", "Grocery", "Bakery", "Drinks", "Packaging", "Other"];
type Art = { emoji: string; rgb: string; group: string };
// The first match wins, so dishes ("tomato soup") come before single ingredients ("tomato").
const ART: [RegExp, string, string, string][] = [
  [/wrap|roll|frankie|shawarma|burrito/, "🌯", "224,138,60", ""], [/sandwich|toastie/, "🥪", "190,150,90", ""], [/burger(?! bun)/, "🍔", "205,145,80", ""], [/pizza/, "🍕", "220,80,70", ""],
  [/fries|wedges/, "🍟", "220,80,70", ""], [/pasta|spaghetti|penne|macaroni/, "🍝", "224,138,60", "Grocery"], [/noodle|maggi|ramen|chowmein/, "🍜", "224,138,60", "Grocery"], [/soup|shorba/, "🍲", "220,80,70", ""],
  [/momo|dumpling/, "🥟", "190,150,90", ""], [/omelette|bhurji/, "🍳", "240,190,50", ""], [/salad/, "🥗", "110,170,90", ""], [/biryani|pulao|curry|masala gravy|bowl|thali/, "🍛", "205,145,80", ""],
  [/cake|pastry|brownie/, "🍰", "220,130,160", "Bakery"], [/ice ?cream|kulfi|sundae/, "🍨", "220,130,160", "Dairy"], [/cookie|biscuit/, "🍪", "190,140,90", "Bakery"], [/cold coffee|shake|smoothie|mojito|soda|\bcola\b|coke|pepsi|sprite/, "🥤", "90,150,220", "Drinks"],
  [/coffee|latte|cappuccino|espresso/, "☕", "160,110,70", "Grocery"], [/tea\b|chai/, "🍵", "120,170,110", "Grocery"], [/juice/, "🧃", "240,160,50", "Drinks"], [/water(?!melon)/, "💧", "90,150,220", "Drinks"],
  [/chicken|murg/, "🍗", "224,138,60", "Meat"], [/mutton|lamb|keema|beef|pork|bacon|sausage|salami|\bham\b|meat/, "🥩", "210,90,90", "Meat"], [/prawn|shrimp/, "🍤", "240,140,90", "Meat"], [/fish|salmon|tuna|surmai|pomfret/, "🐟", "90,150,220", "Meat"],
  [/\beggs?\b|\banda\b/, "🥚", "214,170,110", "Grocery"], [/butter(?!milk)|makhan/, "🧈", "240,200,90", "Dairy"], [/cheese|paneer/, "🧀", "240,190,50", "Dairy"], [/milk|doodh|cream|curd|dahi|yogh?urt/, "🥛", "90,150,220", "Dairy"],
  [/bread|bun|pav\b|toast/, "🍞", "205,145,80", "Bakery"], [/roti|naan|tortilla|paratha/, "🫓", "205,145,80", "Bakery"], [/capsicum|bell pepper|shimla/, "🫑", "90,160,90", "Vegetable"], [/chill?i|mirch/, "🌶️", "220,80,70", "Vegetable"],
  [/tomato|tamatar/, "🍅", "220,80,70", "Vegetable"], [/onion|pyaa?z|kanda/, "🧅", "190,120,170", "Vegetable"], [/garlic|lahsun|lehsun/, "🧄", "180,170,150", "Vegetable"], [/potato|aloo|batata/, "🥔", "190,150,90", "Vegetable"],
  [/carrot|gajar/, "🥕", "240,140,50", "Vegetable"], [/cucumber|kheera|kakdi/, "🥒", "90,160,90", "Vegetable"], [/broccoli|cauliflower|gobi/, "🥦", "90,160,90", "Vegetable"], [/brinjal|eggplant|baingan/, "🍆", "140,100,180", "Vegetable"],
  [/corn|makka/, "🌽", "240,190,50", "Vegetable"], [/mushroom/, "🍄", "200,110,90", "Vegetable"], [/lettuce|cabbage|spinach|palak|coriander|dhaniya|mint|pudina|leaf|leaves/, "🥬", "110,170,90", "Vegetable"], [/ginger|adrak/, "🫚", "205,160,90", "Vegetable"], [/\bpeas\b|matar/, "🫛", "110,170,90", "Vegetable"],
  [/lemon|lime|nimbu/, "🍋", "235,205,60", "Vegetable"], [/\bapple/, "🍎", "220,80,70", "Fruit"], [/banana|kela/, "🍌", "240,200,60", "Fruit"], [/mango|aam\b/, "🥭", "240,160,50", "Fruit"], [/orange/, "🍊", "240,150,50", "Fruit"], [/strawberr|berry/, "🍓", "220,80,90", "Fruit"], [/grape/, "🍇", "140,100,180", "Fruit"], [/watermelon/, "🍉", "220,80,90", "Fruit"], [/pineapple/, "🍍", "235,190,60", "Fruit"], [/avocado/, "🥑", "110,160,80", "Fruit"], [/coconut|nariyal/, "🥥", "160,120,90", "Fruit"],
  [/rice|chawal/, "🍚", "130,160,190", "Grocery"], [/flour|atta|maida|besan|wheat/, "🌾", "205,165,90", "Grocery"], [/\boils?\b|ghee/, "🫙", "235,190,60", "Grocery"], [/salt|sugar|masala|spice|powder|haldi|jeera/, "🧂", "160,160,170", "Grocery"], [/dal\b|beans|rajma|chana|chole/, "🫘", "180,110,80", "Grocery"], [/nut|kaju|cashew|badam|almond/, "🥜", "205,155,90", "Grocery"], [/honey/, "🍯", "240,170,50", "Grocery"], [/chocolate|cocoa/, "🍫", "150,100,70", "Grocery"], [/sauce|ketchup|mayo|chutney|syrup|vinegar/, "🥫", "220,90,70", "Grocery"],
  [/box|bag|cup|glass|straw|tissue|napkin|packag|container|foil|lid/, "📦", "190,150,100", "Packaging"], [/^ice\b/, "🧊", "90,170,220", "Grocery"],
];
const GROUP_ART: Record<string, [string, string]> = { Vegetable: ["🥬", "110,170,90"], Fruit: ["🍎", "220,80,70"], Meat: ["🥩", "210,90,90"], Dairy: ["🥛", "90,150,220"], Grocery: ["🛒", "130,160,190"], Bakery: ["🍞", "205,145,80"], Drinks: ["🥤", "90,150,220"], Packaging: ["📦", "190,150,100"] };
export function artFor(name: string, group = "", other = "📦"): Art {
  const hit = ART.find(([re]) => re.test(name.toLowerCase()));
  if (hit) return { emoji: hit[1], rgb: hit[2], group: hit[3] };
  const g = GROUP_ART[group];
  return { emoji: g?.[0] ?? other, rgb: g?.[1] ?? "130,150,180", group: "" };
}
/** "V004": the first letter of the group and the next free number. */
export function nextCode(group: string, taken: string[]) {
  const p = !group || group === "Other" ? "I" : group[0].toUpperCase();
  const top = Math.max(0, ...taken.map((c) => (new RegExp(`^${p}\\d+$`).test(c) ? Number(c.slice(1)) : 0)));
  return `${p}${String(top + 1).padStart(3, "0")}`;
}
