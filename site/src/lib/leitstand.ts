import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";

// The road to 1.0 is kept in `leitstand/` at the repository's root; Astro runs in `site/`.
export const OPS = resolve(process.cwd(), "../leitstand");

export type State = "todo" | "wip" | "check" | "ok" | "n/a";
export interface Cell {
    state: State;
    note?: string;
    tasks?: string[];
}
export interface Criterion {
    id: string;
    label: string;
    group: "library" | "chapter";
    what: string;
}
export interface Track {
    id: string;
    label: string;
    state: State;
    note?: string;
}
export interface Milestone {
    id: string;
    title: string;
    state: State;
    note?: string;
}
export interface Status {
    updated: string;
    goal: string;
    criteria: Criterion[];
    /** A library's row, with how far its two steps are: the API's freeze, then the hardening that follows it. */
    rows: { id: string; prefix: string; freeze?: State; harden?: State }[];
    cells: Record<string, Record<string, Cell>>;
    tracks: Track[];
    milestones: Milestone[];
}
/** What somebody is on right now, from `now.json`: written when work starts, emptied when it ends, never committed. */
export interface Work {
    who: string;
    what: string;
    tasks?: string[];
    /** Matrix cells as `row.criterion`, e.g. `sternenheer.api`. */
    cells?: string[];
    since?: string;
}
export interface Task {
    id: string;
    priority: string;
    title: string;
    done: boolean;
}
export interface TaskFile {
    name: string;
    path: string;
    tasks: Task[];
}

const read = (file: string) => (existsSync(resolve(OPS, file)) ? readFileSync(resolve(OPS, file), "utf8") : "");

export const readStatus = (): Status | undefined => (read("status.json") ? JSON.parse(read("status.json")) : undefined);

/** A question for Daniel as its card shows it, one file in `questions/`: what is asked, what Claude recommends, what
 *  to look at. Pictures lie in the site's `public/leitstand/`, which is not committed. */
export interface Question {
    id: string;
    title: string;
    /** "look": the answer depends on a picture; "choice": yes, no or one of a few; "claude": Claude decides, a veto is welcome. */
    kind: "look" | "choice" | "claude";
    /** "ready" to answer, "preparing" while what it needs is in work, "answered". */
    state: "ready" | "preparing" | "answered";
    ask: string;
    recommend?: string;
    options?: string[];
    look?: string[];
    pictures?: { file: string; caption: string }[];
    numbers?: string[][];
    report?: string;
    /** What Daniel asked about it, each with its answer in a sentence or two. */
    asked?: { question: string; answer: string }[];
    answer?: string;
}

export const readQuestions = (): Question[] =>
    (existsSync(resolve(OPS, "questions")) ? readdirSync(resolve(OPS, "questions")) : [])
        .filter((file) => file.endsWith(".json"))
        .map((file) => JSON.parse(read(`questions/${file}`)) as Question)
        .sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2)));

export const readWork = (): Work[] => (read("now.json") ? JSON.parse(read("now.json")) : []);

/** A task is a line `- [ ] **dk-012** [P1] What to do`; anything else in a task file is prose. */
const TASK = /^- \[( |x)\] \*\*([a-z]+-\d+)\*\* \[(P\d)\] (.*)$/;

export function readTasks(): TaskFile[] {
    const directory = resolve(OPS, "tasks");
    if (!existsSync(directory)) return [];
    return readdirSync(directory)
        .filter((file) => file.endsWith(".md"))
        .map((file) => ({
            name: basename(file, ".md"),
            path: resolve(directory, file),
            tasks: readFileSync(resolve(directory, file), "utf8")
                .split("\n")
                .flatMap((line) => {
                    const match = TASK.exec(line);
                    return match ? [{ done: match[1] === "x", id: match[2], priority: match[3], title: match[4] }] : [];
                }),
        }));
}

/** The unticked lines of a checklist file: what waits for Daniel, or the braindump's inbox. */
export const openItems = (file: string, section?: string) => {
    const text = read(file);
    const from = section ? text.split(`## ${section}`)[1]?.split(/^## /m)[0] : text;
    return (from ?? "")
        .split("\n")
        .filter((line) => /^- (\[ \] )?\S/.test(line) && !line.startsWith("- [x]"))
        .map((line) => line.replace(/^- (\[ \] )?/, ""));
};
