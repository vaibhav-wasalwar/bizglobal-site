/**
 * Drawn dish pictures for menus without photos. The kind of dish and its colour are worked out
 * from the category and dish name; a real photo always wins over these.
 */
type Kind = "nachos" | "fries" | "toast" | "brownie" | "croissant" | "fruit" | "banana" | "pancake" | "cake" | "tiramisu"
  | "cooler" | "shake" | "iced" | "cup" | "pizza" | "burger" | "rice" | "bowl" | "plate";

// First match wins, so the more specific words come first.
const KINDS: [RegExp, Kind][] = [
  [/nacho|chaat|pringle|chips/, "nachos"], [/fries|wedges/, "fries"], [/pizza/, "pizza"], [/burger|slider|vada ?pav/, "burger"],
  [/brownie bowl/, "brownie"], [/mojito|refresher|tonic|fizz|soda|lemonade|juice|\blassi\b|coconut/, "cooler"], [/shake|smoothie/, "shake"],
  [/iced|cold|frappe/, "iced"], [/espresso|coffee|latte|cappuccino|mocha|americano|\bhot\b|chai|\btea\b/, "cup"],
  [/pancake|waffle/, "pancake"], [/croissant|bakery|puff|\bbuns?\b/, "croissant"], [/tiramisu/, "tiramisu"], [/cheesecake|cake|pastry/, "cake"],
  [/banana/, "banana"], [/strawberr|choco dip/, "fruit"], [/brownie/, "brownie"], [/toast|sandwich|bread|sourdough/, "toast"],
  [/biryani|\brice\b|pulao/, "rice"], [/curry|paneer|\bdal\b|masala|soup|noodle|pasta|gravy|chicken|kofta|maggi|ice cream/, "bowl"],
  [/beverage|drink/, "cooler"], [/dessert|sweet/, "cake"],
];
const kindOf = (text: string): Kind => KINDS.find(([re]) => re.test(text.toLowerCase()))?.[1] ?? "plate";

/** [words, colour of the drink, topping or filling, soft colour behind the picture] */
const TINTS: [RegExp, string, string][] = [
  [/blueberr|berry fizz/, "#6d5bb8", "#e9e5fb"], [/strawberr|rose|velvet/, "#e8506a", "#ffe3e7"], [/mojito|mint|basil|avocado|green/, "#7fb548", "#e7f4d9"],
  [/orange|citrus|passion|peach|mango/, "#f49a2c", "#ffecd0"], [/coconut|vanilla|clouds/, "#f0dcae", "#e2f0f5"], [/red |chilli|peri/, "#d9412f", "#ffe1d6"],
  [/biscoff|caramel|salt|crumble|almond|chai/, "#c98642", "#fdebd3"], [/hazelnut|nutella|rocher/, "#9a6237", "#f6e6d5"],
  [/oreo|dark|midnight|black|triple|choco|mocha|kitkat/, "#50301f", "#f0e3da"], [/gems/, "#3f8fd9", "#e0effc"],
];
const PLAIN = "#e9a23b";
const tintOf = (name: string, kind: Kind): [string, string] => {
  const t = TINTS.find(([re]) => re.test(name.toLowerCase()));
  if (t) return [t[1], t[2]];
  if (kind === "cup" || kind === "iced" || kind === "shake") return ["#8a5a35", "#f7e8d8"];
  if (kind === "cooler") return ["#f0a63a", "#ffefd2"];
  if (kind === "pancake" || kind === "brownie") return ["#6a3d25", "#fde9d6"];
  return [PLAIN, "#fff0cf"];
};

const Glass = ({ c, children }: { c: string; children?: React.ReactNode }) => (
  <>
    <path d="M72 8 62 50" stroke="#e2574c" strokeWidth="5" strokeLinecap="round" />
    <path d="M36 32h48l-6 70a6 6 0 0 1-6 5H48a6 6 0 0 1-6-5z" fill="#fff" opacity=".85" />
    <path d="M38.5 46h43l-4.6 54a4 4 0 0 1-4 3.6H47a4 4 0 0 1-4-3.600z" fill={c} />
    {children}
    <path d="M43 42l4.500 52" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".5" />
  </>
);
const Ice = () => (
  <g fill="#fff" opacity=".42">
    <rect x="50" y="50" width="14" height="14" rx="3" transform="rotate(-12 57 57)" />
    <rect x="64" y="62" width="13" height="13" rx="3" transform="rotate(18 70 68)" />
    <rect x="49" y="71" width="12" height="12" rx="3" transform="rotate(10 55 77)" />
  </g>
);

function Shape({ kind, c }: { kind: Kind; c: string }) {
  switch (kind) {
    case "nachos": return <>
      <g stroke="#d98a1f" strokeWidth="2" strokeLinejoin="round"><path d="M28 66 44 24l20 40z" fill="#f7bd45" /><path d="M52 62 74 20l18 44z" fill="#fbcb5c" /><path d="M40 68 60 34l20 34z" fill="#f9c352" /></g>
      <path d="M44 50c8-8 24-9 32 0 3 5-2 8-5 5-2 6-8 5-9 0-3 6-9 6-10 0-4 3-10 1-8-5z" fill="#ffe48a" />
      <g fill="#d9412f"><circle cx="56" cy="42" r="3.5" /><circle cx="72" cy="47" r="3.5" /></g><g fill="#5d9c3c"><circle cx="64" cy="51" r="3" /><circle cx="46" cy="58" r="3" /></g>
      <path d="M20 64h80c0 22-14 36-40 36S20 86 20 64z" fill="#c9503c" /><path d="M26 74h68" stroke="#fff" strokeWidth="4" opacity=".35" /></>;
    case "fries": return <>
      <g fill="#f9c74f" stroke="#e2a52b" strokeWidth="1.5">{[[36, 28, -8], [46, 18, -4], [56, 24, 2], [65, 15, 3], [75, 25, 8]].map(([x, y, r]) => <rect key={x} x={x} y={y} width="9" height="52" rx="2" transform={`rotate(${r} ${x} 80)`} />)}</g>
      <path d="M30 54q30 16 60 0l-7 46a6 6 0 0 1-6 5H43a6 6 0 0 1-6-5z" fill={c === PLAIN ? "#d9412f" : c} /><circle cx="60" cy="83" r="10" fill="#fff" opacity=".9" /></>;
    case "toast": return <>
      <path d="M24 46c-8-16 8-26 20-22 10-6 24-6 32 0 14-4 28 8 20 22v46a8 8 0 0 1-8 8H32a8 8 0 0 1-8-8z" fill="#b9733a" />
      <path d="M32 48c-6-12 6-18 14-15 9-5 20-5 28 0 10-3 20 5 14 15v38a6 6 0 0 1-6 6H38a6 6 0 0 1-6-6z" fill="#f6d9a6" />
      <path d="M38 50c6-12 38-14 44 0 4 10-2 12-2 20 0 12-8 8-10 2-3 10-12 12-14 2-4 8-14 6-14-4 0-8-7-10-4-20z" fill={c} />
      <g fill="#fff" opacity=".55"><circle cx="50" cy="52" r="3" /><circle cx="66" cy="60" r="2.5" /><circle cx="60" cy="48" r="2" /></g></>;
    case "brownie": return <>
      <path d="M36 34 62 26l24 10v24H36z" fill="#5b3220" /><path d="M36 34 62 26l24 10-25 8z" fill="#7a4830" />
      <circle cx="48" cy="46" r="15" fill="#fff6e6" /><path d="M33 45c2-18 28-18 30 0 0 7-5 5-6 0-2 9-8 8-9 1-2 6-6 6-8 0-2 5-7 5-7-1z" fill="#4a2818" />
      <g stroke="#fff" strokeWidth="1.5"><circle cx="72" cy="40" r="5.5" fill={c} /><circle cx="82" cy="50" r="5.5" fill={c} /><circle cx="69" cy="54" r="5" fill="#f2b233" /></g>
      <path d="M18 60h84c0 24-16 40-42 40S18 84 18 60z" fill="#fff" /><path d="M18 60h84c0 4-.5 7-1.5 10h-81c-1-3-1.5-6-1.5-10z" fill="#e6dfd6" /></>;
    case "croissant": return <>
      <path d="M14 82C16 48 36 28 60 28s44 20 46 54c0 8-10 8-13 2-5-12-17-20-33-20s-28 8-33 20c-3 6-13 6-13-2z" fill="#dc9341" />
      <path d="M45 31 38 69c5-3 10-5 16-5l2-36c-4 0-8 1-11 3zM75 31l7 38c-5-3-10-5-16-5l-2-36c4 0 8 1 11 3zM24 48l3 34c2-5 5-9 9-12l-4-30c-3 2-6 5-8 8zM96 48l-3 34c-2-5-5-9-9-12l4-30c3 2 6 5 8 8z" fill="#f0b663" />
      {c !== PLAIN && <path d="M34 48c10-12 42-12 52 0" stroke={c} strokeWidth="6" strokeLinecap="round" strokeDasharray="13 8" />}</>;
    case "fruit": return <>{[[40, 44, -14], [78, 48, 14], [59, 66, 0]].map(([x, y, r]) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(${r})`}>
        <path d="M0 32C-18 20-23 4-19-8c8-8 30-8 38 0C23 4 18 20 0 32z" fill="#e8445a" /><path d="M0 32C-17 21-22 9-20 0c7 6 11-2 20 3 8-5 13 2 20-3 2 9-3 21-20 32z" fill="#4a2818" />
        <path d="M-13-13C-6-11-4-17 0-21c4 4 6 10 13 8-4 7-22 7-26 0z" fill="#5d9c3c" /><path d="M-10 10q4 6 8 10" stroke="#8a5a3d" strokeWidth="3" strokeLinecap="round" />
      </g>))}</>;
    case "banana": return <>
      <path d="M26 26c2 44 28 66 68 62 6-1 6-9 0-11C68 74 48 56 40 24c-2-7-14-6-14 2z" fill="#fbd35a" /><path d="M30 46c8 30 32 45 64 42 6-1 6-9 0-11C72 75 56 63 46 43c-6 6-11-2-16 3z" fill="#4a2818" />
      <path d="M28 27l2-11 8 1 1 9z" fill="#7a5a2a" /><g fill="#fff" opacity=".8"><circle cx="52" cy="66" r="2.2" /><circle cx="64" cy="76" r="2.2" /><circle cx="80" cy="81" r="2.2" /></g></>;
    case "pancake": return <>
      <ellipse cx="60" cy="94" rx="50" ry="11" fill="#fff" />{[82, 69, 56].map((y) => <g key={y}><rect x="26" y={y - 5} width="68" height="15" rx="7.5" fill="#c9803a" /><rect x="26" y={y - 7} width="68" height="11" rx="5.5" fill="#f3c27a" /></g>)}
      <path d="M28 50c0-16 64-16 64 0 0 6-5 8-5 16 0 7-8 7-8 0 0-5-7-5-7 1 0 14-10 14-10 2 0-6-8-6-8 0 0 8-9 8-9-1s-17-8-17-18z" fill={c} />
      <path d="M40 46c8-5 18-6 26-5" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".4" /><circle cx="60" cy="33" r="9" fill="#e8445a" /><path d="M53 26q7-9 14 0-7 5-14 0z" fill="#5d9c3c" /></>;
    case "cake": return <>
      <ellipse cx="60" cy="98" rx="48" ry="9" fill="#fff" /><path d="M16 52 92 34c8 5 12 12 12 20v6H16z" fill={c} /><path d="M16 58h88v26H16z" fill="#fff3d6" /><path d="M16 82h88v10a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4z" fill="#b9733a" />
      <path d="M16 56h88v8c-5 8-9 0-13 4s-9 9-13 0-9 4-14 2-8 8-13 0-8 2-12 2-7 4-11-2-8 2-12-4z" fill={c} /><circle cx="82" cy="36" r="8" fill={c} stroke="#fff" strokeWidth="2" /><circle cx="68" cy="39" r="6" fill={c} stroke="#fff" strokeWidth="2" /></>;
    case "tiramisu": return <>
      <ellipse cx="60" cy="98" rx="48" ry="9" fill="#fff" /><rect x="24" y="38" width="72" height="10" rx="3" fill="#5b3220" /><rect x="24" y="47" width="72" height="15" fill="#fff3d6" /><rect x="24" y="62" width="72" height="10" fill="#b9733a" /><rect x="24" y="72" width="72" height="14" fill="#fff3d6" /><rect x="24" y="86" width="72" height="10" rx="3" fill="#a5632e" />
      <g fill="#8a5a3d"><circle cx="36" cy="42" r="1.6" /><circle cx="52" cy="44" r="1.6" /><circle cx="84" cy="42" r="1.6" /></g><ellipse cx="66" cy="34" rx="9" ry="6" fill="#3a2014" /><path d="M58 35q8-5 16-2" stroke="#8a5a3d" strokeWidth="2" /></>;
    case "cooler": return <><Glass c={c}><Ice /></Glass>
      <circle cx="84" cy="34" r="14" fill="#f7d154" /><circle cx="84" cy="34" r="10.5" fill="#fff3b8" /><path d="M84 24v20M74 34h20M77 27l14 14M91 27 77 41" stroke="#f0bb2c" strokeWidth="2" />
      <path d="M40 34c-12-2-14-12-12-18 9 0 15 7 12 18zM44 33c-2-9 3-15 10-17 3 8-1 15-10 17z" fill="#5d9c3c" /></>;
    case "iced": return <Glass c={c}><path d="M38.5 46h43l-1.3 15c-7 8-11-2-19 4s-13-6-21.4 0z" fill="#fff3dc" /><Ice /></Glass>;
    case "shake": return <><Glass c={c}><path d="M42 74q18 10 36 0M44 90q16 8 32 0" stroke="#fff" strokeWidth="3" opacity=".3" /></Glass>
      <path d="M34 44c-6-9 4-15 9-14 1-11 14-14 19-8 8-5 18 2 16 10 9 0 12 9 7 14-8 5-43 5-51-2z" fill="#fffaf0" /><path d="M46 33c6-6 10 4 16-2s9 5 14 3" stroke="#4a2818" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="58" cy="17" r="6.5" fill="#e8445a" /><path d="M59 11q2-7 8-8" stroke="#5d9c3c" strokeWidth="2" /></>;
    case "cup": return <>
      <path d="M46 30q-6-7 0-13t0-11M62 30q-6-7 0-13t0-11" stroke="#b79a82" strokeWidth="4" strokeLinecap="round" opacity=".6" />
      <ellipse cx="56" cy="100" rx="46" ry="8" fill="#fff" /><path d="M84 54h8a14 14 0 0 1 0 28H80" stroke="#fff" strokeWidth="8" />
      <path d="M20 42h70v18c0 22-14 36-35 36S20 82 20 60z" fill="#fff" /><ellipse cx="55" cy="43" rx="35" ry="11" fill="#eee3d8" /><ellipse cx="55" cy="44" rx="30" ry="8.5" fill={c} />
      <path d="M55 51c-12-4-12-10-6-11 3 0 5 1 6 3 1-2 3-3 6-3 6 1 6 7-6 11z" fill="#fff3dc" /></>;
    case "pizza": return <>
      <path d="M18 34q42-24 84 0L60 106z" fill="#f9cf5f" /><path d="M14 36q46-28 92 0l-6 9q-40-22-80 0z" fill="#c9803a" />
      <g fill="#d9412f"><circle cx="48" cy="52" r="7" /><circle cx="72" cy="56" r="7" /><circle cx="59" cy="78" r="6" /></g><g fill="#5d9c3c"><circle cx="60" cy="44" r="3" /><circle cx="60" cy="64" r="3" /></g></>;
    case "burger": return <>
      <path d="M20 54c0-38 80-38 80 0z" fill="#dc9341" /><g fill="#fff3d6"><circle cx="46" cy="38" r="2" /><circle cx="60" cy="33" r="2" /><circle cx="75" cy="39" r="2" /></g>
      <path d="M16 56h88q-4 10-12 4-8 8-16 0-8 8-16 0-8 8-16 0-8 8-16 0-8 6-12-4z" fill="#7fb548" /><path d="M22 64h76l-14 10-10-6z" fill="#f9c74f" /><rect x="18" y="70" width="84" height="14" rx="7" fill="#6a3d25" /><path d="M20 86h80c0 12-6 16-14 16H34c-8 0-14-4-14-16z" fill="#dc9341" /></>;
    case "rice": case "bowl": return <>
      <path d="M26 58c2-26 66-26 68 0z" fill={kind === "rice" ? "#f7d06a" : "#e07b2e"} /><g fill={kind === "rice" ? "#c9503c" : "#fff3d6"}><rect x="42" y="42" width="13" height="10" rx="3" /><rect x="64" y="46" width="13" height="10" rx="3" /></g>
      <path d="M58 38c-8-3-8-12-4-15 6 3 9 9 4 15z" fill="#5d9c3c" /><path d="M16 56h88c0 26-16 44-44 44S16 82 16 56z" fill="#b5563a" /><path d="M22 68h76" stroke="#fff" strokeWidth="4" opacity=".35" /></>;
    default: return <>
      <ellipse cx="60" cy="90" rx="50" ry="9" fill="#fff" /><path d="M20 84c0-54 80-54 80 0z" fill={c} /><circle cx="60" cy="38" r="6" fill={c} /><path d="M32 72c3-13 11-19 20-21" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".5" /></>;
  }
}

export default function DishArt({ name, category, image, hint = "" }: { name: string; category: string; image?: string; hint?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (image) return <span className="gm-art"><img src={image} alt="" loading="lazy" /></span>;
  let kind = kindOf(`${category} ${name}`);
  if (kind === "plate" && hint) kind = kindOf(hint); // a category like "Sides" takes the picture of its first dish
  const [c, bg] = tintOf(name || category, kind);
  return <span className="gm-art" style={{ background: bg }} aria-hidden="true"><svg viewBox="0 0 120 120" fill="none"><Shape kind={kind} c={c} /></svg></span>;
}
