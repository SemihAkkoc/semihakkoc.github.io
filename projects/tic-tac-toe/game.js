import { Game, Learner } from "./learner.js";

const storageKey = "semihakkoc.tic-tac-toe.v1";
const batch = 1000;

const select = (selector) => document.querySelector(selector);
const board = select("#board");
const startButtons = [...document.querySelectorAll("[data-first]")];
const newGame = select("#new");
const practice = select("#practice");
const restart = select("#restart");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const format = (n) => n.toLocaleString("en-US");
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
let state = new Game();
let learner = new Learner();
let scores = {X: 0, O: 0, draw: 0};
let practiceGames = 0;
let busy = false;
let noticeTimer;

const cells = Array.from({length: 9}, (_, i) => {
  const cell = document.createElement("button");
  cell.className = "square";
  cell.disabled = true;
  cell.innerHTML = '<svg aria-hidden="true"><use href="#X"/></svg>';
  cell.addEventListener("click", () => play(i));
  board.append(cell);
  return cell;
});

function draw(boardText, line) {
  cells.forEach((cell, i) => {
    const mark = boardText[i];
    const occupied = mark !== ".";
    const icon = cell.firstChild;
    if (cell.dataset.mark !== mark) {
      icon.querySelector("use").setAttribute("href", occupied ? "#" + mark : "#X");
      icon.setAttribute("class", occupied ? "pop" : "preview");
      cell.dataset.mark = mark;
      const contents = {X: "your X", O: "Byte’s O", ".": "empty"}[mark];
      const location = "Row " + (1 + Math.floor(i / 3)) + ", column " + (1 + i % 3);
      cell.setAttribute("aria-label", location + ", " + contents);
    }
    cell.classList.toggle("win", Boolean(line?.includes(i)));
    cell.disabled = busy || occupied || Boolean(state.result);
  });
}

function statusText(text, mark) {
  select("#status").textContent = text;
  const icon = select("#turn-mark");
  icon.toggleAttribute("hidden", !mark);
  if (mark) icon.firstElementChild.setAttribute("href", "#" + mark);
}

function lockControls() {
  newGame.disabled = practice.disabled = busy;
  startButtons.forEach(button => {
    button.disabled = busy;
    button.setAttribute("aria-pressed", String(state.first === button.dataset.first));
  });
}

function render(note) {
  draw(state.board, state.line);
  const result = state.result;
  const labels = {X: "You win!", O: "Byte wins!", draw: "It’s a draw!"};
  statusText(labels[result] || "Your turn", result === "draw" ? null : result || "X");
  lockControls();
  let games = practiceGames;
  for (const [name, score] of Object.entries(scores)) {
    select("#score-" + name).textContent = format(score);
    games += score;
  }
  newGame.querySelector("span").textContent = result ? "Play again" : "New game";
  practice.querySelector("span").textContent = "Self-play " + format(batch) + " games";
  select("#games").textContent = format(games);
  select("#positions").textContent = format(Object.keys(learner.values).length);
  select("#training-message").textContent = note ||
    (result ? "Byte learned from this game." : "Byte learns after every game.");
}

function notify(message) {
  const notice = select("#notice");
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 5500);
}

function save() {
  try {
    const data = {scores, practiceGames, values: learner.values};
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch {
    notify("Browser storage is unavailable. Progress will last only in this tab.");
  }
}

function load() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return;
    const data = JSON.parse(saved);
    const counts = [data.practiceGames, data.scores.X, data.scores.O, data.scores.draw];
    if (!counts.every(n => Number.isSafeInteger(n) && n >= 0) ||
        !Object.entries(data.values).every(([key, value]) =>
          /^[XO.]{9}$/.test(key) && Number.isFinite(value) && Math.abs(value) <= 1)) {
      throw new Error("Invalid training data.");
    }
    scores = {X: counts[1], O: counts[2], draw: counts[3]};
    practiceGames = counts[0];
    learner = new Learner(data.values);
  } catch {
    notify("Couldn’t load saved training. You can still play in this tab.");
  }
}

function setBusy(value) {
  busy = value;
  lockControls();
  draw(state.board, state.line);
}

async function play(cell) {
  if (busy || state.result) return;
  if (cell !== undefined) state.play(cell);
  if (!state.result && state.turn === "O") {
    setBusy(true);
    statusText("Byte’s turn", "O");
    if (!reduceMotion.matches) await wait(385);
    state.play(learner.choose(state));
  }
  if (state.result) {
    learner.learn(state);
    scores[state.result]++;
    save();
  }
  busy = false;
  render();
}

async function train() {
  if (busy) return;
  setBusy(true);
  const label = practice.querySelector("span");
  label.textContent = "Training…";
  // Give slower phones a chance to repaint between groups of games.
  for (let i = 0; i < batch; i += 100) {
    await wait(0);
    learner.practice(100);
    label.textContent = "Training… " + format(i + 100);
  }
  practiceGames += batch;
  save();
  busy = false;
  render("Trained on " + format(batch) + " more games.");
}

async function start(first) {
  if (busy) return;
  if (!state.result && state.board.includes("X")) {
    restart.returnValue = "";
    restart.showModal();
    await new Promise(resolve => restart.addEventListener("close", resolve, {once: true}));
    if (restart.returnValue !== "yes") return;
  }
  state = new Game(first);
  play();
}

startButtons.forEach(button => button.addEventListener("click", () => {
  if (button.dataset.first !== state.first) start(button.dataset.first);
}));
newGame.addEventListener("click", () => start(state.first));
practice.addEventListener("click", train);
select("#help").addEventListener("click", () => select("#guide").showModal());

window.addEventListener("storage", event => {
  if (event.key === storageKey && !busy) {
    load();
    render();
  }
});

load();
render();
