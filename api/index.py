import base64, hashlib, hmac, json, os, random, uuid
from http.server import BaseHTTPRequestHandler

SECRET = os.environ.get("GAME_SECRET", "").encode()
#        start, end, attempts, score, penalty
LEVELS = {"easy": (1, 25, 5, 5, 1),
          "medium": (1, 30, 3, 15, 5),
          "hard": (1, 50, 1, 25, 25)}

def sign(text):
    return hmac.new(SECRET, text.encode(), hashlib.sha256).hexdigest()

def pack(state):
    body = base64.urlsafe_b64encode(json.dumps(state).encode()).decode()
    return body + "." + sign(body)

def unpack(token):
    body, sig = token.split(".")
    if not hmac.compare_digest(sig, sign(body)):
        raise ValueError("Invalid game. Start a new one.")
    return json.loads(base64.urlsafe_b64decode(body))

def bot_number(s):
    # Same game id always gives the same number; players cannot compute it.
    return random.Random(sign("number:" + s["id"])).randint(s["start"], s["end"])

def start_game(data):
    level = data.get("level")
    if level == "custom":
        start, end = int(data["start"]), int(data["end"])
        if not 0 <= start < end <= 1000000:
            raise ValueError("Use 0 to 1000000, with start below end.")
        attempts = score = penalty = None
    elif level in LEVELS:
        start, end, attempts, score, penalty = LEVELS[level]
    else:
        raise ValueError("Unknown level.")
    s = {"id": uuid.uuid4().hex, "start": start, "end": end,
         "attempts": attempts, "score": score, "penalty": penalty}
    return {"token": pack(s), "start": start, "end": end,
            "attempts": attempts, "score": score}

def make_guess(data):
    s = unpack(data["token"])
    guess = int(data["guess"])
    if not s["start"] <= guess <= s["end"]:
        raise ValueError(f"Guess from {s['start']} to {s['end']}.")
    number = bot_number(s)
    if guess == number:
        return {"result": "win", "score": s["score"]}
    hint = "higher" if number > guess else "lower"
    if s["attempts"] is not None:
        s["attempts"] -= 1
        s["score"] = max(0, s["score"] - s["penalty"])
        if s["attempts"] == 0:
            return {"result": "lose", "number": number, "score": 0}
    return {"result": "wrong", "hint": hint, "token": pack(s),
            "attempts": s["attempts"], "score": s["score"]}

class handler(BaseHTTPRequestHandler):
    def reply(self, code, payload):
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode())

    def do_POST(self):
        if not SECRET:
            return self.reply(500, {"error": "GAME_SECRET is not set."})
        try:
            size = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(size))
            action = start_game if data.get("action") == "start" else make_guess
            self.reply(200, action(data))
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            self.reply(400, {"error": str(e)})
