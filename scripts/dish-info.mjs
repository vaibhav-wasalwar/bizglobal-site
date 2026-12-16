// Fills suggested dish details (spice, Jain, ingredients, missing descriptions) for the Drip!n menu (business 3).
// Dishes whose details were already checked or filled by staff are left alone. Usage: node scripts/dish-info.mjs [--write]
import { readFileSync, writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
const BIZ = 3;
const url = readFileSync(".env", "utf8").match(/^DATABASE_URL\s*=\s*"?([^"\r\n]+)/m)[1];
const sql = neon(url);

// id: [spice 0-3, jain, ingredients, description (only used when the dish has none)]
const pancake = "Flour, milk, butter, sugar, baking powder";
const nutella = [0, "yes", `${pancake}, Nutella (hazelnut, cocoa, milk)`, "Fluffy mini pancakes covered in warm Nutella."];
const special = [0, "yes", `${pancake}, chocolate sauce`, "Our house special: fluffy mini pancakes with a generous chocolate drip."];
const oreo = [0, "yes", `${pancake}, Oreo biscuits, chocolate sauce`, "Mini pancakes with chocolate sauce and crushed Oreo."];
const rocher = [0, "yes", `${pancake}, hazelnut chocolate spread, Ferrero Rocher, roasted hazelnuts`, "Mini pancakes with hazelnut chocolate and crunchy Rocher pieces."];
const ohf = [0, "yes", `${pancake}, chocolate sauce, chocolate toppings`, "Our most loaded mini pancakes, piled with sauces and toppings."];
const triple = [0, "yes", `${pancake}, dark, milk and white chocolate`, "Mini pancakes with dark, milk and white chocolate."];
const brownie = "Brownie (flour, cocoa, butter, sugar), chocolate sauce";
const INFO = {
  3: [2, "no", "Corn tortilla chips, cheese sauce, tomato salsa, onion, jalapeño", "Crunchy corn chips with cheese sauce, tomato salsa and jalapeño."],
  4: [2, "no", "Pringles potato chips, onion, tomato, coriander, green and tamarind chutney, sev, chaat masala", "Pringles tossed chaat-style with chutneys, onion, tomato and sev."],
  5: [0, "no", "Potato, vegetable oil, salt", "Crisp golden potato fries with a little salt."],
  6: [1, "no", "Potato, vegetable oil, house sauce, seasoning", "Crisp fries loaded with our house sauce and seasoning."],
  7: [3, "no", "Potato, vegetable oil, red chilli sauce, chilli seasoning", "Fiery red fries tossed in hot chilli sauce. For spice lovers."],
  8: [2, "", "Sourdough bread, cheese, green chilli, butter, herbs", "Toasted sourdough with melted cheese and a green chilli kick."],
  9: [1, "no", "Sourdough bread, mushroom, cheese, butter, black pepper, herbs", "Toasted sourdough with buttery mushrooms and melted cheese."],
  10: [0, "", "Sourdough bread, avocado, lemon, olive oil, salt, black pepper", "Toasted sourdough with creamy mashed avocado, lemon and pepper."],
  11: [0, "yes", `${brownie}, Cadbury Gems`, "Warm chocolate brownie with chocolate sauce and colourful Gems."],
  12: [0, "yes", `${brownie}, KitKat (wheat, milk)`, "Warm chocolate brownie with chocolate sauce and crunchy KitKat."],
  13: [0, "yes", `${brownie}, Ferrero Rocher, hazelnuts`, "Warm chocolate brownie with chocolate sauce and Ferrero Rocher."],
  14: [0, "yes", `${brownie}, fresh strawberries`, "Warm chocolate brownie with chocolate sauce and fresh strawberries."],
  15: [0, "yes", "Flour, butter, milk, sugar, yeast, salt", "Flaky, buttery croissant, golden outside and soft inside."],
  16: [0, "yes", "Flour, butter, milk, sugar, yeast, salt, chocolate", "Flaky, buttery croissant with a rich chocolate filling."],
  17: [0, "yes", "Flour, butter, milk, sugar, yeast, salt, almonds", "Flaky croissant with sweet almond filling and toasted almond flakes."],
  18: [0, "yes", "Banana, chocolate", "Fresh banana dipped in smooth melted chocolate."],
  19: [0, "yes", "Strawberries, chocolate", "Fresh strawberries dipped in smooth melted chocolate."],
  20: nutella, 21: nutella, 22: special, 23: special, 24: oreo, 25: oreo, 26: rocher, 27: rocher, 28: ohf, 29: ohf, 30: triple, 31: triple,
  32: [0, "", "Cream cheese, cream, sugar, Lotus Biscoff biscuits and spread, butter", "Creamy cheesecake on a biscuit base with caramelised Biscoff."],
  33: [0, "", "Cream cheese, cream, sugar, blueberries, biscuit base, butter", "Creamy cheesecake on a biscuit base with blueberry topping."],
  34: [0, "", "Mascarpone, cream, espresso, sponge fingers, sugar, cocoa", "Coffee-soaked sponge layered with mascarpone cream and cocoa."],
  35: [0, "yes", "Espresso"], 36: [0, "yes", "Espresso, hot water"], 37: [0, "yes", "Espresso, milk, milk foam"], 38: [0, "yes", "Espresso, whole milk"],
  39: [0, "yes", "Espresso, cocoa, milk, sugar"], 40: [0, "", "Espresso, tea, milk, chai spices (cardamom, cinnamon, clove, ginger), sugar"],
  41: [0, "yes", "Espresso, milk, vanilla syrup, hazelnut syrup"], 42: [0, "yes", "Espresso, milk, Lotus Biscoff spread (wheat, soya)"],
  43: [0, "yes", "Espresso, milk, chocolate, salted caramel sauce, sea salt"], 44: [0, "yes", "Espresso, filtered water, ice"],
  45: [0, "yes", "Espresso, cold milk, ice"], 46: [0, "yes", "Espresso, condensed milk, ice"], 47: [0, "yes", "Espresso, dark chocolate fudge, sweetened milk, ice"],
  48: [0, "yes", "Cold brew coffee, ice"], 49: [0, "yes", "Cold brew coffee, vanilla, ice"], 50: [0, "yes", "Cold brew coffee, tonic water, orange cordial, ice"],
  51: [0, "yes", "Cold brew coffee, blueberry, sugar, tonic water, ice"], 52: [0, "yes", "Cold brew coffee, fresh basil, ice"],
  53: [0, "yes", "Cold brew coffee, tender coconut water, ice"], 54: [0, "yes", "Espresso, milk, hazelnut syrup, milk foam, ice"],
  55: [0, "yes", "Cold brew coffee, cream, vanilla, sugar, ice"], 56: [0, "yes", "Espresso, milk, vanilla syrup, dark cocoa, cream, ice"],
  57: [0, "yes", "Espresso, milk, caramel sauce, cream, sea salt, ice"], 58: [0, "yes", "Cold brew coffee, strawberry, cream, sugar, ice"],
  59: [0, "yes", "Mint, lime, cane syrup, soda, ice"], 60: [0, "yes", "Passion fruit pulp, peach cordial, soda, ice"],
  61: [0, "yes", "Ice cream, milk, Lotus Biscoff spread and biscuits (wheat, soya)"], 62: [0, "yes", "Vanilla ice cream, milk, chocolate fudge, brownie (flour, cocoa, butter, sugar)"],
};

const cols = await sql`SELECT 1 FROM information_schema.columns WHERE table_name = 'menu_items' AND column_name = 'info_checked'`;
const write = process.argv.includes("--write");
if (write) {
  // Same statements as in db/schema.sql.
  await sql.transaction([
    sql`ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS spice smallint NOT NULL DEFAULT 0`,
    sql`ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS jain text NOT NULL DEFAULT ''`,
    sql`ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS ingredients text NOT NULL DEFAULT ''`,
    sql`ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS info_checked boolean NOT NULL DEFAULT true`,
  ]);
}
const rows = await sql`SELECT * FROM menu_items WHERE business_id = ${BIZ} ORDER BY id`;
const missing = rows.filter((r) => !INFO[r.id]).map((r) => `${r.id} ${r.name}`), gone = Object.keys(INFO).filter((id) => !rows.some((r) => String(r.id) === id));
console.log(`${rows.length} dishes, ${Object.keys(INFO).length} with details. Without details: ${missing.join(", ") || "none"}. Not on the menu: ${gone.join(", ") || "none"}`);
if (!write) { console.log(cols.length ? "Columns exist." : "Columns will be added.", "Nothing written (add --write)."); process.exit(0); }
const backup = process.argv[process.argv.indexOf("--write") + 1];
if (backup) writeFileSync(backup, JSON.stringify(rows, null, 1));
const payload = Object.entries(INFO).map(([id, [spice, jain, ingredients, description = ""]]) => ({ id: Number(id), spice, jain, ingredients, description }));
const done = await sql`UPDATE menu_items m SET spice = s.spice, jain = s.jain, ingredients = s.ingredients, info_checked = false,
    description = CASE WHEN trim(m.description) IN ('', 'spicy') THEN s.description ELSE m.description END
  FROM jsonb_to_recordset(${JSON.stringify(payload)}::jsonb) AS s(id bigint, spice int, jain text, ingredients text, description text)
  WHERE m.id = s.id AND m.business_id = ${BIZ} AND m.ingredients = '' RETURNING m.id`;
console.log(`Updated ${done.length} dishes.`);
