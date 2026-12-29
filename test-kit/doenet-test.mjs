#!/usr/bin/env node
// Checks a DoenetML activity from the terminal. Nothing to install besides Node 20 or later.
// Usage: see HELP below, or START-HERE.md. It never changes an activity file.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const HELP = `How to use it (PowerShell; keep the single quotes):

  node test-kit/doenet-test.mjs check 'FILE'
      errors and warnings with line numbers, and every answer: name, line, kind
  node test-kit/doenet-test.mjs show 'FILE' --versions '1'
      the question text, random numbers and named points of a version
  node test-kit/doenet-test.mjs try 'FILE' ANSWERNAME --right 'ENTRY' --wrong 'ENTRY' --versions '1,2,3'
      types each entry, submits it and prints the credit
      (repeat --right and --wrong as often as you like; without --versions: version 1)

Entries
  typed box      as a student types it: '(-infinity,3)', '[2,5)\\union(7,infinity)', 'x<=4', '3/4'
                 a/b takes one number, letter or parenthesis below the bar: write 3/(2x) for 3 over 2x
  choices        the words of the choice, or its number in the list; several: 'first; third'
  several boxes  separate them with a semicolon: '2; 5'
  graph          move the named points: 'A=(2,3); B=(1,-4)'; an endpoint can also be A=open or A=closed`;

const HERE = path.dirname(fileURLToPath(import.meta.url));
const say = (text = "") => process.stdout.write(ascii(String(text)) + "\n");
class Problem extends Error {} // a mistake we can explain in plain words
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// Old Windows terminals garble symbols, so print plain letters.
function ascii(text) {
  const map = { "∞": "infinity", "∪": " union ", "∩": " intersect ", "≤": "<=", "≥": ">=", "≠": " not= ", "−": "-", "–": "-", "—": "-",
    "‘": "'", "’": "'", "“": '"', "”": '"', "⋅": "*", "·": "*", "×": "*", "÷": "/", "√": "sqrt", "π": "pi", "∈": " in ", "ℝ": "R",
    "＿": "(empty)", "\u00a0": " ", "…": "...", "→": "->" };
  return text.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (s) => "^" + [...s].map((c) => "-0123456789"["⁻⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)]).join(""))
    .replace(/[^\x00-\x7f]/g, (c) => map[c] ?? c);
}

// ---------- the engine: unpacked once from engine.tgz ----------

function untar(archive, folder) {
  let tar;
  try { tar = zlib.gunzipSync(archive); } catch { throw new Problem("engine.tgz is damaged. Get the newest files again."); }
  const field = (at, length) => tar.toString("utf8", at, at + length).replace(/\0[\s\S]*$/, "");
  for (let at = 0; at + 512 <= tar.length && tar[at] !== 0; ) {
    const prefix = field(at + 345, 155);
    const name = (prefix ? prefix + "/" : "") + field(at, 100);
    const size = parseInt(field(at + 124, 12).trim(), 8);
    const parts = name.split("/");
    if (tar[at + 156] !== 48 || !Number.isInteger(size) || at + 512 + size > tar.length)
      throw new Problem("engine.tgz is damaged. Get the newest files again.");
    if (parts.some((p) => p === "" || p === "." || p === ".." || /[\\:]/.test(p)))
      throw new Problem(`engine.tgz holds an unsafe file name (${name}). Do not use it.`);
    const file = path.join(folder, ...parts);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, tar.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
}

function isRunning(pid) {
  try { return process.kill(pid, 0); } catch (e) { return e.code === "EPERM"; }
}

// A folder named engine-<id> is always complete: files are written to engine-<id>.part-<process>, which is
// renamed only at the end. A run that was cut off leaves only a .part folder, which the next run removes.
async function engineFolder() {
  const packed = path.join(HERE, "engine.tgz");
  if (!fs.existsSync(packed)) throw new Problem("test-kit/engine.tgz is missing. Get the newest files again.");
  const archive = fs.readFileSync(packed);
  const id = createHash("sha256").update(archive).digest("hex").slice(0, 8);
  const ready = path.join(HERE, `engine-${id}`);
  for (const name of fs.readdirSync(HERE)) {
    const part = /^engine-\w+\.part-(\d+)$/.exec(name);
    if (part && !isRunning(Number(part[1])))
      try { fs.rmSync(path.join(HERE, name), { recursive: true, force: true, maxRetries: 3 }); } catch { /* next time */ }
  }
  if (fs.existsSync(ready)) return ready;
  say("First use: unpacking the engine (once, a few seconds)...");
  const part = `${ready}.part-${process.pid}`;
  untar(archive, part);
  for (let attempt = 1; ; attempt++) {
    try {
      fs.renameSync(part, ready);
      return ready;
    } catch (e) {
      if (fs.existsSync(ready)) { // another run finished first
        fs.rmSync(part, { recursive: true, force: true, maxRetries: 3 });
        return ready;
      }
      // Virus scanners and OneDrive hold new files for a moment.
      if (attempt === 40) throw new Problem(`Windows would not let the unpacked engine be renamed (${e.code}). Wait a minute and run the command again.`);
      await sleep(500);
    }
  }
}

async function loadEngine() {
  const folder = await engineFolder();
  for (const name of ["log", "info", "debug", "warn", "error"]) console[name] = () => {}; // the engine's own chatter
  try {
    return await import(pathToFileURL(path.join(folder, "index.js")).href);
  } catch (e) {
    if (process.platform === "win32" && folder.length > 140) // the longest file inside adds about 100 letters; Windows' old limit is 260
      throw new Problem("The engine did not start, most likely because the folder of this repository lies too deep for this version of Node.\n" +
        "Install the newest LTS version of Node, or move the repository to a shorter place, such as a folder directly under Documents.");
    throw new Problem(`The engine did not start (${e.message}).\nDelete the folder ${folder} and run the command again.`);
  }
}

// ---------- reading what a student types ----------

const LETTER_COMMANDS = ("alpha beta gamma delta epsilon zeta eta mu nu xi omega rho sigma tau phi chi psi iota kappa lambda Gamma Delta Xi " +
  "Omega Sigma Phi Psi Lambda sqrt pi Pi theta Theta integral infinity forall exists").split(" ");
const FUNCTIONS = ("arg deg det dim exp gcd hom ker lg lim ln log max min Pr cos cosh cot coth csc sec sin sinh tan tanh " +
  "arccos arcsin arctan").split(" ");
const MORE_FUNCTIONS = ("acos acosh arccosh acot acoth arccot arccoth csch acsc acsch arccsc arccsch sech asec asech arcsec arcsech " +
  "asin asinh arcsinh atan atanh arctanh nPr nCr").split(" ");
const WORDS = [...LETTER_COMMANDS, ...FUNCTIONS, ...MORE_FUNCTIONS].sort((a, b) => b.length - a.length);
const RENAMED = { infinity: "infty", union: "cup", leq: "le", geq: "ge", neq: "ne", integral: "int" };

/** What the page's math box makes of typed text, as LaTeX. */
export function toLatex(typed) {
  let at = 0;
  const sequence = (closers) => {
    const items = []; // { t: LaTeX, op: true for whatever ends a numerator }
    while (at < typed.length && !closers.includes(typed[at])) {
      if (typed[at] === "/") {
        at++;
        const above = [];
        while (items.length && !items[items.length - 1].op) above.unshift(items.pop().t);
        items.push({ t: `\\frac{${above.join("")}}{${operand(closers)}}` });
      } else items.push(atom(closers));
    }
    return items;
  };
  const script = (closers) => { const mark = typed[at++]; return `${mark}{${operand(closers)}}`; };
  // One thing after / or ^ : a signed number, letter or parenthesis, with its own exponent.
  const operand = (closers) => {
    if (at >= typed.length || closers.includes(typed[at])) return "";
    let text = typed[at] === "-" ? typed[at++] : "";
    if (at < typed.length && !closers.includes(typed[at])) text += atom(closers).t;
    while (typed[at] === "^" && at < typed.length) text += script(closers);
    return text;
  };
  const inside = (closers) => sequence(closers).map((i) => i.t).join("");
  const atom = (closers) => {
    const c = typed[at], rest = typed.slice(at);
    const number = /^(\d+\.?\d*|\.\d+)/.exec(rest);
    if (number) { at += number[0].length; return { t: number[0] }; }
    if ("([{".includes(c)) {
      at++;
      const body = inside([")", "]", "}"]);
      const close = typed[at++] ?? "";
      const show = (b) => (b === "{" || b === "}" ? "\\" + b : b);
      return { t: show(c) + body + show(close) };
    }
    if (c === "|" && !closers.includes("|") && rest.indexOf("|", 1) > 0) {
      at++;
      const body = inside(["|"]);
      at++;
      return { t: `\\left|${body}\\right|` };
    }
    if (c === "^" || c === "_") return { t: script(closers) };
    const pair = { "<=": "\\le ", ">=": "\\ge " }[rest.slice(0, 2)];
    if (pair) { at += 2; return { t: pair, op: true }; }
    const command = /^\\([A-Za-z]+) ?/.exec(rest);
    const word = command ? command[1] : WORDS.find((w) => rest.startsWith(w));
    if (word) {
      at += command ? command[0].length : word.length;
      if (word === "sqrt") {
        if (typed[at] !== "(") return { t: `\\sqrt{${operand(closers)}}` };
        at++;
        const body = inside([")"]);
        at++;
        return { t: `\\sqrt{${body}}` };
      }
      if (MORE_FUNCTIONS.includes(word)) return { t: `\\operatorname{${word}}` };
      const name = RENAMED[word] ?? word;
      return { t: `\\${name} `, op: ["cup", "cap", "le", "ge", "ne", "in", "pm", "cdot", "times"].includes(name) };
    }
    at++;
    if (c === "*") return { t: "\\cdot ", op: true };
    if (c === " ") return { t: "\\ ", op: true };
    if ("$%&#".includes(c)) return { t: "\\" + c };
    return { t: c, op: "+-=<>,;:∪∩≤≥≠−".includes(c) };
  };
  return inside([]);
}

// ---------- the activity file ----------

function readActivity(file) {
  if (!file) throw new Problem("Name the activity file, in single quotes.\n\n" + HELP);
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (e) {
    if (e.code === "EISDIR") throw new Problem(`This is a folder, not an activity file: ${file}`);
    if (e.code !== "ENOENT") throw new Problem(`Could not read ${file} (${e.code}).`);
    let near = [];
    try { near = fs.readdirSync(path.dirname(file)).filter((n) => n.endsWith(".doenet")); } catch { /* no such folder */ }
    throw new Problem(`File not found: ${file}\n` + (near.length ? `In that folder there is:\n${near.map((n) => "  " + n).join("\n")}`
      : "Check that the terminal is in the main folder of the repository, and that the whole path is in single quotes."));
  }
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"); // same lines, whichever line ends the file has
  const blank = (s) => s.replace(/[^\n]/g, " ");
  const bare = source.replace(/<!--[\s\S]*?-->/g, blank);
  const lineOf = (at) => source.slice(0, at).split("\n").length;
  const tags = (names) => [...bare.matchAll(new RegExp(`<(${names})(?=[\\s/>])((?:"[^"]*"|'[^']*'|[^>"'])*)>`, "g"))].map((m) => ({
    type: m[1], at: m.index, line: lineOf(m.index), name: /(?:^|\s)name\s*=\s*["']([^"']+)["']/.exec(m[2])?.[1] ?? null }));
  // Parts that open after a right answer are opened from the start, in memory only, so their answers can be tried.
  let opened = 0;
  const doenetML = source.replace(/<!--[\s\S]*?-->|(<conditionalContent\b[^>]*?\scondition\s*=\s*)("[^"]*"|'[^']*')/g, (all, head, condition) => {
    if (!head || !/creditAchieved|numSubmissions|responseHasBeenSubmitted/.test(condition)) return all;
    opened++;
    return `${head}"true"${condition.replace(/[^\n]/g, "")}`;
  });
  return { source, doenetML, opened, tags };
}

const startLine = (item) => item.position?.start?.line ?? item.position?.lineBegin ?? null;

// ---------- check ----------

async function check(engine, file) {
  const activity = readActivity(file);
  const result = await engine.check(activity.doenetML, { variantIndex: 1 });
  const problems = result.diagnostics.filter((d) => d.type !== "info");
  const errors = problems.filter((d) => d.type === "error").length;
  say(`${path.basename(file)}: ${result.numVariants} version(s), ${errors} error(s), ${problems.length - errors} warning(s)`);
  for (const d of problems.sort((a, b) => (startLine(a) ?? 0) - (startLine(b) ?? 0)))
    say(`  line ${startLine(d) ?? "?"}  ${d.type}: ${d.message.replace(/\s+/g, " ")}`);
  say(`\nAnswers: ${result.answers.length}`);
  const tags = activity.tags("answer");
  table(["line", "answer name", "kind"], result.answers.map((a) => {
    const named = tags.find((t) => t.line === startLine(a) && t.name);
    return [startLine(a) ?? "?", a.stableKey ?? (named ? `${named.name} (name used more than once: cannot be tried)` : "(no name: cannot be tried until it has one)"),
      a.inputs.map((i) => i.componentType).join(", ") || "graph or other"];
  }));
  const seen = new Set(result.answers.map(startLine));
  const missing = tags.filter((t) => !seen.has(t.line));
  if (activity.opened) say(`\n${activity.opened} part(s) that open only after a right answer were opened for this check.`);
  if (missing.length) {
    say("\nNot reached in version 1 (inside a solution, a choice between versions, or a part with its own condition).");
    say("To try one, make a copy of the file and take the answer out of that part:");
    for (const t of missing) say(`  line ${t.line}  ${t.name ?? "(no name)"}`);
  }
  return errors ? 1 : 0;
}

function table(head, rows) {
  const all = [head, ...rows].map((r) => r.map((c) => ascii(String(c))));
  const width = head.map((_, i) => Math.max(...all.map((r) => r[i].length)));
  for (const r of all) say("  " + r.map((c, i) => c.padEnd(width[i])).join("  ").trimEnd());
}

// ---------- show ----------

const NOT_SHOWN = new Set(["setup", "award", "when", "description", "stylePalette", "solution", "hint", "feedback", "label", "choice"]);
const SHOWN_AS_TEXT = new Set(["title", "p", "me", "men", "md", "mdn", "cell", "li", "caption", "pre"]);
const oneLine = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

async function show(engine, file, versions) {
  const activity = readActivity(file);
  const random = [...new Set(activity.tags("selectFromSequence|selectPrimeNumbers|sampleRandomNumbers").map((t) => t.name).filter(Boolean))];
  // An extra hidden part at the end reads the random numbers; the lines above it stay where they are.
  const extra = `<setup>${random.map((n) => `<text name="kitValue_${n}">$${n}</text>`).join("")}</setup>`;
  const end = activity.doenetML.lastIndexOf("</document>");
  const doenetML = end < 0 ? activity.doenetML + extra : activity.doenetML.slice(0, end) + extra + activity.doenetML.slice(end);
  for (const version of versions) {
    await withCore(engine, doenetML, version, async (core) => {
      const answers = new Map((await core.getAnswers()).map((a) => [a.componentIdx, a]));
      const read = (idx, names) => core.readProperties(idx, names);
      const find = async (name) => { const r = await core.resolvePath(name); return r.status === "resolved" ? r.component.componentIdx : null; };
      say(`===== Version ${version} =====`);
      const walk = async (idx, inside) => {
        for (const child of await core.getChildren(idx)) {
          const type = child.componentType;
          if (NOT_SHOWN.has(type)) continue;
          const p = await read(child.componentIdx, ["hidden", "text", "label", "choiceTexts"]);
          if (p.hidden) continue;
          if (type === "shortDescription") { if (inside === "graph" || inside === "image") say(`  [picture: ${oneLine(p.text)}]`); continue; }
          if (type === "title") say();
          if (SHOWN_AS_TEXT.has(type) && oneLine(p.text)) say(oneLine(p.text));
          const answer = answers.get(child.componentIdx);
          if (answer) say(`  [answer ${answer.stableKey ?? "(no name)"}, line ${startLine(answer)}] ${oneLine(p.label)}`.trimEnd());
          if (p.choiceTexts) say(`      ${!answer && p.label ? oneLine(p.label) + " " : ""}choices: ${p.choiceTexts.map((c, i) => `${i + 1}. ${oneLine(c)}`).join("   ")}`);
          await walk(child.componentIdx, type);
        }
      };
      await walk((await find("_document1")) ?? 0);
      const values = [];
      for (const n of random) {
        const idx = await find(`kitValue_${n}`);
        const value = idx === null ? "" : oneLine((await read(idx, ["value"])).value);
        if (value) values.push(`${n} = ${value}`);
      }
      if (values.length) say(`\nRandom numbers of this version:\n  ${values.join("\n  ")}`);
      const points = [];
      for (const t of activity.tags("point|endpoint").filter((t) => t.name)) {
        const idx = await find(t.name);
        if (idx === null) continue;
        const p = await read(idx, ["xs", "open", "draggable", "fixed"]);
        if (p.draggable === false || p.fixed) continue;
        points.push(`${t.name} (line ${t.line}) at (${(p.xs ?? []).map(numberOf).join(", ")})${t.type === "endpoint" ? (p.open ? ", open" : ", closed") : ""}`);
      }
      if (points.length) say(`\nNamed points where they start:\n  ${points.join("\n  ")}`);
      say();
    });
  }
  return 0;
}

const numberOf = (x) => (typeof x === "number" ? x : Number(x?.evaluate_to_constant?.() ?? x));

/** Runs work on one version and always frees its memory. */
async function withCore(engine, doenetML, version, work) {
  const core = await engine.createHeadlessCore({ doenetML, variantIndex: version });
  try { return await work(core); } finally { await core.terminate(); }
}

// ---------- try ----------

function distance(a, b) { // how many letters differ
  let row = [...b, ""].map((_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}

function findAnswer(answers, wanted, activity) {
  const keys = answers.map((a) => a.stableKey).filter(Boolean);
  const ending = keys.filter((k) => k.split(".").pop() === wanted);
  const key = keys.includes(wanted) ? wanted : ending.length === 1 ? ending[0] : null;
  if (key) return key;
  const tag = activity.tags("answer").find((t) => t.name === wanted);
  if (tag) throw new Problem(`The answer ${wanted} (line ${tag.line}) cannot be reached in this version: its name is used more than once, or it sits in a part that is not open.\nRun check on the file to see which, or make a copy of the file and take the answer out of that part.`);
  const low = wanted.toLowerCase();
  const near = keys.map((k) => ({ k, d: k.toLowerCase().includes(low) || low.includes(k.toLowerCase()) ? 1 : distance(k.toLowerCase(), low) }))
    .filter((x) => x.d <= Math.max(3, wanted.length / 3)).sort((a, b) => a.d - b.d).slice(0, 5).map((x) => "  " + x.k);
  throw new Problem(`There is no answer named ${wanted}.\n` + (near.length ? `Did you mean:\n${near.join("\n")}` : "Run check on the file to see all names."));
}

/** Types one entry. Returns how it was read. */
async function enter(engine, core, answer, entry) {
  const pieces = entry.split(";").map((s) => s.trim());
  const typeInto = async (target, idx, type, text) => {
    if (type === "mathInput") {
      await engine.setInput(core, target, toLatex(text));
      return oneLine((await core.readProperties(idx, ["text"])).text);
    }
    if (type === "textInput") { await engine.setInput(core, target, text); return text; }
    if (type === "booleanInput") { await engine.setInput(core, target, /^(true|yes|checked)$/i.test(text)); return ""; }
    if (type !== "choiceInput") throw new Problem(`This script cannot fill in a <${type}>. Try it on the page.`);
    const choices = (await core.readProperties(idx, ["choiceTexts"])).choiceTexts.map(oneLine);
    const same = (s) => ascii(oneLine(s)).toLowerCase();
    // The whole entry may be one choice that itself holds a semicolon.
    const whole = choices.findIndex((c) => same(c) === same(text));
    const picked = whole >= 0 ? [whole + 1] : text.split(";").map((part) => {
      const at = choices.findIndex((c) => same(c) === same(part));
      const number = at >= 0 ? at + 1 : Number(part);
      if (Number.isInteger(number) && number >= 1 && number <= choices.length) return number;
      throw new Problem(`"${oneLine(part)}" is not one of the choices:\n${choices.map((c, i) => `  ${i + 1}. ${c}`).join("\n")}`);
    });
    await engine.setInput(core, target, picked);
    return picked.map((n) => choices[n - 1]).join("; ");
  };
  const { inputs, stableKey } = answer;
  if (inputs.length === 1) return typeInto({ answer: stableKey, position: 1 }, inputs[0].componentIdx, inputs[0].componentType, entry);
  if (inputs.length > 1) {
    if (pieces.length !== inputs.length) throw new Problem(`This answer has ${inputs.length} boxes. Give ${inputs.length} entries separated by semicolons, in one pair of quotes.`);
    const read = [];
    for (const [i, input] of inputs.entries()) read.push(await typeInto({ answer: stableKey, position: i + 1 }, input.componentIdx, input.componentType, pieces[i]));
    return read.join("; ");
  }
  // No box of its own: it reads named points or named boxes elsewhere.
  const read = [];
  for (const piece of pieces) {
    const m = /^([\w.[\]]+)\s*=\s*(.+)$/.exec(piece);
    if (!m) throw new Problem(`This answer has no box of its own; it reads named points or boxes. Write for example 'A=(2,3); B=(1,-4)'. Run show to see the names of the points.`);
    const [, name, value] = m;
    const found = await core.resolvePath(name);
    if (found.status !== "resolved") throw new Problem(`There is no point or box named ${name}. Run show to see the names of the points.`);
    const { componentIdx: idx, componentType: type } = found.component;
    if (/^(open|closed)$/i.test(value)) {
      const open = value.toLowerCase() === "open";
      const now = (await core.readProperties(idx, ["open"])).open;
      if (now === undefined) throw new Problem(`${name} is not an endpoint that can be open or closed.`);
      if (now !== open) await core.dispatchAction({ componentIdx: idx, actionName: "switchPoint", args: {} });
      if ((await core.readProperties(idx, ["open"])).open !== open) throw new Problem(`${name} did not switch to ${value}.`);
      read.push(`${name} ${value.toLowerCase()}`);
    } else if (/point$/i.test(type)) {
      const spot = /^\((.*)\)$/.exec(value)?.[1].split(",").map((s) => { const [a, b = 1] = s.split("/"); return a.trim() === "" ? NaN : a / b; });
      if (!spot || spot.some((n) => !Number.isFinite(n))) throw new Problem(`Write the place of ${name} as numbers: ${name}=(2,-3)`);
      if (type === "point") await engine.setInput(core, name, spot);
      else await core.dispatchAction({ componentIdx: idx, actionName: "movePoint", args: { x: spot[0], y: spot[1] } });
      read.push(`${name} at (${(await core.readProperties(idx, ["xs"])).xs.map(numberOf).join(", ")})`);
    } else read.push(`${name}: ${await typeInto(name, idx, type, value)}`);
  }
  return read.join("; ");
}

async function tryEntries(engine, file, name, entries, versions) {
  if (!name) throw new Problem("Name the answer to try, after the file. Run check on the file to see the names.");
  if (!entries.length) throw new Problem("Give at least one --right 'ENTRY' or --wrong 'ENTRY'.");
  const activity = readActivity(file);
  const rows = [], notes = new Set();
  let line = "?";
  for (const version of versions) {
    let core = null;
    const close = async () => { const old = core; core = null; await old?.terminate(); };
    try {
      for (const { entry, right } of entries) {
        let answer, read;
        // A new page for each graph entry (points start afresh) and whenever a used box no longer takes entries.
        for (let fresh = core === null; ; fresh = true) {
          if (!core) core = await engine.createHeadlessCore({ doenetML: activity.doenetML, variantIndex: version });
          const answers = await core.getAnswers();
          const key = findAnswer(answers, name, activity);
          answer = answers.find((a) => a.stableKey === key);
          if (!fresh && !answer.inputs.length) { await close(); continue; }
          try {
            read = await enter(engine, core, answer, entry);
            break;
          } catch (e) {
            if (e instanceof Problem || fresh) throw e;
            await close();
          }
        }
        line = startLine(answer) ?? "?";
        const now = async () => (await core.getAnswers()).find((a) => a.componentIdx === answer.componentIdx);
        const before = (await now()).creditAchievedIfSubmit;
        await engine.submit(core, answer.stableKey);
        const credit = Math.round(before * 1000) / 1000;
        if (Math.abs((await now()).stored.creditAchieved - before) > 1e-9)
          notes.add("The page would record another credit than shown for some entries (a limit on attempts, or less credit for later ones).");
        if (/!=/.test(entry) && answer.inputs[0]?.componentType === "mathInput")
          notes.add("The page's box reads != as a factorial sign and an equals sign. Students get the not equal sign by typing \\ne and a space.");
        const agrees = credit === (right ? 1 : 0);
        const squash = (s) => ascii(s).replace(/[\s*]/g, "").toLowerCase();
        rows.push([version, entry, squash(read) === squash(entry) && !entry.includes("!=") ? "same" : read, right ? "right" : "wrong", credit,
          agrees ? "ok" : credit > 0 && credit < 1 ? "<<< CHECK (partial credit)" : "<<< CHECK"]);
      }
    } finally { await close(); }
  }
  say(`${name}, line ${line} of ${path.basename(file)}\n`);
  table(["version", "entry", "read as", "expected", "credit", "result"], rows);
  const bad = rows.filter((r) => r[5] !== "ok").length;
  say(bad ? `\n${bad} of ${rows.length} entries did not get the expected credit. Confirm each one by hand on the page.` : `\nAll ${rows.length} entries got the expected credit.`);
  for (const n of notes) say(`Note: ${n}`);
  return bad ? 1 : 0;
}

// ---------- the command line ----------

function readVersions(texts) {
  const versions = [];
  for (const piece of texts.join(",").split(/[\s,]+/).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(piece);
    const from = Number(m?.[1]), to = Number(m?.[2] ?? m?.[1]);
    if (!m || from < 1 || to < from || to - from >= 1000) throw new Problem(`Write versions as '1,2,3' or '1-5', not "${piece}".`);
    for (let v = from; v <= to; v++) versions.push(v);
  }
  return versions.length ? [...new Set(versions)] : [1];
}

async function main(argv) {
  if (Number(process.versions.node.split(".")[0]) < 20)
    throw new Problem(`This needs Node 20 or later; this computer runs ${process.version}. Install the LTS version from https://nodejs.org.`);
  const words = [], entries = [], versionTexts = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--right" || a === "--wrong") {
      const entry = argv[++i];
      if (entry === undefined || /^--(right|wrong|versions?)$/.test(entry)) throw new Problem(`${a} needs an entry after it, in single quotes.`);
      entries.push({ entry, right: a === "--right" });
    } else if (a === "--versions" || a === "--version") {
      // PowerShell turns an unquoted 1,2,3 into three words, so take every number that follows.
      while (/^[\d,\s-]+$/.test(argv[i + 1] ?? "")) versionTexts.push(argv[++i]);
      if (!versionTexts.length) throw new Problem("--versions needs numbers after it, for example --versions '1,2,3'.");
    } else if (a.startsWith("--") && a !== "--help") throw new Problem(`Unknown option ${a}.\n\n${HELP}`);
    else words.push(a);
  }
  const [command, file, name, ...rest] = words;
  if (!command || command === "help" || argv.includes("--help")) { say(HELP); return 0; }
  if (!["check", "show", "try"].includes(command)) throw new Problem(`Unknown command ${command}.\n\n${HELP}`);
  if (rest.length || (command !== "try" && name)) throw new Problem("There are too many words. Put the file name, and each entry, in single quotes.");
  if (command !== "try" && entries.length) throw new Problem("--right and --wrong go with try.");
  const versions = readVersions(versionTexts);
  readActivity(file); // complain about the file before unpacking or loading anything
  const engine = await loadEngine();
  if (command === "check") return check(engine, file);
  if (Math.max(...versions) > 1) {
    const { numVariants } = await engine.check(readActivity(file).doenetML, { variantIndex: 1 });
    if (Math.max(...versions) > numVariants) throw new Problem(`This activity has ${numVariants} version(s).`);
  }
  return command === "show" ? show(engine, file, versions) : tryEntries(engine, file, name, entries, versions);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  let code;
  try {
    code = await main(process.argv.slice(2));
  } catch (e) {
    say(e instanceof Problem ? e.message : `Something unexpected went wrong: ${e.message}`);
    code = 2;
  }
  process.stdout.write("", () => process.exit(code)); // the engine keeps timers running
}
