// Rewrites the list of questions in REVIEW-QUEUE.md from the cards in questions/, the one source: `node leitstand/queue.mjs`.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const here = new URL(".", import.meta.url);
const cards = readdirSync(new URL("questions/", here))
    .filter((file) => file.endsWith(".json"))
    .map((file) => JSON.parse(readFileSync(new URL(`questions/${file}`, here), "utf8")))
    .sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2)));
// The page maps over these, so a card that holds one as a string breaks it: stop here instead.
for (const card of cards)
    for (const field of ["options", "look", "pictures", "numbers", "asked"])
        if (card[field] !== undefined && !Array.isArray(card[field]))
            throw new Error(`${card.id}: ${field} must be a list`);
// A table's rows are lists of cells, the first row its header; a picture is an object with its file.
for (const card of cards) {
    for (const row of card.numbers ?? [])
        if (!Array.isArray(row)) throw new Error(`${card.id}: each row of numbers must be a list of cells`);
    for (const picture of card.pictures ?? [])
        if (typeof picture?.file !== "string") throw new Error(`${card.id}: each picture needs a file`);
    for (const asked of card.asked ?? [])
        if (typeof asked?.question !== "string" || typeof asked?.answer !== "string")
            throw new Error(`${card.id}: each asked entry needs a question and an answer`);
}
const KINDS = { look: "to look at", choice: "to choose", claude: "Claude decides unless Daniel objects" };
const line = (card) =>
    card.state === "answered"
        ? `- [x] **${card.id}** ${card.title}. ${card.answer}`
        : `- [ ] **${card.id}** ${card.title}: ${KINDS[card.kind]}, ${card.state}. [Card](http://localhost:4321/leitstand/#${card.id})`;
const list = [
    ...cards.filter((card) => card.state !== "answered"),
    ...cards.filter((card) => card.state === "answered"),
];
const file = new URL("REVIEW-QUEUE.md", here);
const [before, rest] = readFileSync(file, "utf8").split("<!-- questions -->");
const after = rest.split("<!-- /questions -->")[1];
writeFileSync(file, `${before}<!-- questions -->\n${list.map(line).join("\n")}\n<!-- /questions -->${after}`);
