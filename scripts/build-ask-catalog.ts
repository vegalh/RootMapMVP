// Writes ask-api/catalog.json, the catalog Ask RootMap's Vercel function sends the model, from the app's own catalog
// (compactCatalog in src/lib/ask.ts), so the server never drifts from the app. Run after changing activities or music:
//   npm run ask:catalog
// tests/unit/ask.test.ts fails while the committed file is out of date.
import { writeFileSync } from "node:fs";
import { compactCatalog } from "../src/lib/ask.ts";

const out = new URL("../ask-api/catalog.json", import.meta.url);
writeFileSync(out, JSON.stringify(compactCatalog()) + "\n");
console.log(`ask-api/catalog.json: ${compactCatalog().length} items`);
