const $ = (id) => document.getElementById(id);
let token = null;

// This function is the frontend-to-backend connection.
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

const status = (attempts, score) =>
  attempts === null ? "Unlimited attempts." : `Attempts: ${attempts}. Score: ${score}.`;

$("level").onchange = () => ($("custom").hidden = $("level").value !== "custom");

$("play").onclick = async () => {
  try {
    const g = await api({ action: "start", level: $("level").value,
                          start: $("start").value, end: $("end").value });
    token = g.token;
    $("game").hidden = false;
    $("guess").value = "";
    $("info").textContent = `Guess from ${g.start} to ${g.end}. ${status(g.attempts, g.score)}`;
    $("message").textContent = "";
  } catch (e) {
    $("message").textContent = e.message;
  }
};

$("send").onclick = async () => {
  $("send").disabled = true;
  try {
    const r = await api({ action: "guess", token, guess: $("guess").value });
    if (r.result === "wrong") {
      token = r.token;
      $("message").textContent =
        `Wrong. The number is ${r.hint}. ${status(r.attempts, r.score)}`;
    } else {
      $("game").hidden = true;
      $("message").textContent = r.result === "win"
        ? "You won!" + (r.score === null ? "" : ` Score: ${r.score}.`)
        : `Game over. The number was ${r.number}.`;
    }
  } catch (e) {
    $("message").textContent = e.message;
  }
  $("send").disabled = false;
};

$("guess").onkeydown = (e) => {
  if (e.key === "Enter" && !$("send").disabled) $("send").click();
};
