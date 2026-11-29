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
