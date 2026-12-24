// Browser port of the Python game's rules and tabular Monte Carlo learner.
const lines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

const keys = new Map();
const other = mark => mark === "X" ? "O" : "X";
const put = (board, cell, mark) => board.slice(0, cell) + mark + board.slice(cell + 1);

// Label the player who just moved X. Use one key across all eight symmetries.
export function positionKey(board, mover) {
  const id = mover + board;
  if (keys.has(id)) return keys.get(id);
  if (mover === "O") board = board.replace(/[XO]/g, other);
  let key = board;
  for (let rotation = 0; rotation < 4; rotation++) {
    const reflected = board.slice(6) + board.slice(3, 6) + board.slice(0, 3);
    if (board < key) key = board;
    if (reflected < key) key = reflected;
    board = [6, 3, 0, 7, 4, 1, 8, 5, 2].map(i => board[i]).join("");
  }
  keys.set(id, key);
  return key;
}

export class Game {
  constructor(first = "X") {
    this.first = this.turn = first;
    this.board = ".........";
    this.history = [];
    this.result = null;
    this.line = null;
  }

  play(cell) {
    if (this.result || !Number.isInteger(cell) || this.board[cell] !== ".") {
      throw new Error("Choose an empty square in an active game.");
    }
    this.board = put(this.board, cell, this.turn);
    this.history.push(positionKey(this.board, this.turn));
    this.line = lines.find(line => line.every(i => this.board[i] === this.turn));
    if (this.line) this.result = this.turn;
    else if (this.history.length === 9) this.result = "draw";
    this.turn = other(this.turn);
  }
}

export class Learner {
  constructor(values = {}) {
    this.values = values;
  }

  choose(game, exploration = 0.08) {
    if (game.result) throw new Error("This game is over.");
    const explore = Math.random() < exploration;
    let best = -Infinity;
    const moves = [];
    for (let cell = 0; cell < 9; cell++) {
      if (game.board[cell] !== ".") continue;
      const board = put(game.board, cell, game.turn);
      const value = explore ? 0 : (this.values[positionKey(board, game.turn)] ?? 0);
      if (value > best) {
        best = value;
        moves.length = 0;
      }
      if (value === best) moves.push(cell);
    }
    return moves[Math.floor(Math.random() * moves.length)];
  }

  learn(game) {
    if (!game.result) throw new Error("Finish the game before training.");
    // Each earlier move belongs to the other player, so flip and discount the reward.
    let reward = game.result === "draw" ? 0 : 1;
    for (let i = game.history.length - 1; i >= 0; i--) {
      const key = game.history[i];
      const old = this.values[key] ?? 0;
      this.values[key] = old + 0.25 * (reward - old);
      reward *= -0.90;
    }
  }

  practice(count) {
    for (let i = 0; i < count; i++) {
      const game = new Game();
      while (!game.result) game.play(this.choose(game, 0.30));
      this.learn(game);
    }
  }
}
