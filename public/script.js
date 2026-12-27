const $ = (id) => document.getElementById(id);
let token, game, level, settings, busy = false;

// Saved in this browser: only the 5 latest score updates, plus the total.
const KEY = "andaza-scores";
let total = 0, updates = [];
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved && Array.isArray(saved.updates)) ({ total, updates } = saved);
} catch {}

function showScores() {
  $("total").textContent = total;
  $("recent").textContent = updates.length
    ? "Last 5 rounds: " + updates.map((u) => `${u.level} +${u.points}`).join(", ")
    : "";
}

function saveScore(points) {
  total += points;
  updates = [{ level, points, total }, ...updates].slice(0, 5); // oldest drops off
  try {
    localStorage.setItem(KEY, JSON.stringify({ total, updates }));
  } catch {}
  showScores();
}
showScores();

// Frontend-to-backend connection.
async function api(data) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const out = await res.json();
  if (!res.ok) throw new Error(out.error);
  return out;
}

function screen(playing) {
  $("modes").hidden = playing;
  $("game").hidden = !playing;
  $("back").hidden = !playing;
}

function update(attempts, score) {
  $("tries").textContent = attempts === null ? "∞" : `${attempts} / ${game.max ?? attempts}`;
  $("score").textContent = score === null ? "—" : `${score} pts`;
  const size = game.end - game.start + 1;
  $("range").textContent = `${game.low} – ${game.high}`;
  $("fill").style.left = `${((game.low - game.start) / size) * 100}%`;
  $("fill").style.width = `${((game.high - game.low + 1) / size) * 100}%`;
}

function say(title, sub) {
  $("title").textContent = title;
  $("sub").textContent = sub;
}

async function start() {
  if (busy) return;
  busy = true;
  try {
    const g = await api({ action: "start", level, ...settings });
    token = g.token;
    game = { start: g.start, end: g.end, low: g.start, high: g.end, max: g.attempts };
    update(g.attempts, g.score);
    say("Make your guess", `Pick a number between ${g.start} and ${g.end}.`);
    $("history").textContent = "";
    $("error").textContent = "";
    $("guess").value = "";
    $("form").hidden = false;
    $("again").hidden = true;
    screen(true);
  } catch (e) {
    $("error").textContent = e.message;
    screen(false);
  }
  busy = false;
}

document.querySelectorAll("[data-level]").forEach((button) => {
  button.onclick = () => {
    level = button.dataset.level;
    settings = { start: $("min").value, end: $("max").value };
    start();
  };
});

$("form").onsubmit = async (event) => {
  event.preventDefault();
  if (busy) return;
  busy = true;
  $("send").disabled = true;
  const guess = Number($("guess").value);
  const played = token;
  try {
    const r = await api({ action: "guess", token: played, guess });
    if (played !== token) return;
    let mark = "✓";
    if (r.result === "wrong") {
      token = r.token;
      const up = r.hint === "higher";
      mark = up ? "↑" : "↓";
      if (up) game.low = Math.max(game.low, guess + 1);
      else game.high = Math.min(game.high, guess - 1);
      update(r.attempts, r.score);
      say(`${guess} is too ${up ? "low" : "high"}, try ${r.hint}`,
          `Pick a number between ${game.low} and ${game.high}.`);
    } else {
      $("form").hidden = true;
      $("again").hidden = false;
      if (r.result === "win") {
        if (r.score !== null) saveScore(r.score);
        say("You won!", `${guess} is the secret number.`);
      } else {
        mark = "✗";
        $("tries").textContent = `0 / ${game.max}`;
        $("score").textContent = "0 pts";
        saveScore(0);
        say("Game over", `The number was ${r.number}.`);
      }
    }
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = `${guess} ${mark}`;
    $("history").append(chip);
    $("guess").value = "";
  } catch (e) {
    $("sub").textContent = e.message;
  } finally {
    busy = false;
    $("send").disabled = false;
  }
};

$("again").onclick = start;
$("back").onclick = () => { token = null; screen(false); };
$("theme").onclick = () => document.documentElement.classList.toggle("light");
