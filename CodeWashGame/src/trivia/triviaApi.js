/**
 * Fetches trivia questions from the Open Trivia Database (https://opentdb.com).
 *
 * This is the only module of the trivia game that does I/O. `fetchFn` is
 * injected so tests never hit the network.
 *
 * `encode=url3986` makes the API percent-encode every string; the default
 * encoding is HTML entities ("&quot;", "&#039;"...), which would need an HTML
 * parser to decode. decodeURIComponent is enough here.
 *
 * Limits worth knowing (see RUNBOOK.md):
 * - one request every 5 seconds per IP, answered with response_code 5;
 * - questions are English only, whatever the game language (DEBT.md).
 */
export const API_URL = "https://opentdb.com/api.php";
export const QUESTIONS_PER_ROUND = 10;
export const DIFFICULTIES = ["easy", "medium", "hard"];
export const DEFAULT_TIMEOUT_MS = 10000;

// response_code values documented on https://opentdb.com/api_config.php.
// 3 and 4 concern session tokens, which this client does not use.
const ERRORS_BY_CODE = {
  1: "no_results",
  2: "invalid_parameter",
  5: "rate_limited",
};

/** The request URL for one round. Unknown difficulties fall back to easy. */
export const buildTriviaUrl = ({
  amount = QUESTIONS_PER_ROUND,
  difficulty = "easy",
} = {}) => {
  const params = new URLSearchParams({
    amount: String(amount),
    type: "multiple",
    difficulty: DIFFICULTIES.includes(difficulty) ? difficulty : "easy",
    encode: "url3986",
  });
  return `${API_URL}?${params}`;
};

/** One API result, decoded, in the shape the game logic uses. */
export const decodeQuestion = (raw) => ({
  category: decodeURIComponent(raw.category),
  difficulty: decodeURIComponent(raw.difficulty),
  question: decodeURIComponent(raw.question),
  correctAnswer: decodeURIComponent(raw.correct_answer),
  incorrectAnswers: raw.incorrect_answers.map((a) => decodeURIComponent(a)),
});

/**
 * Never throws: { ok: true, questions } or { ok: false, error } where error is
 * one of "rate_limited", "no_results", "invalid_parameter", "timeout",
 * "network", "bad_response".
 */
export const fetchTriviaQuestions = async (
  options = {},
  { fetchFn = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {},
) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetchFn(buildTriviaUrl(options), {
      signal: controller.signal,
    });
  } catch (error) {
    const reason = error?.name === "AbortError" ? "timeout" : "network";
    return { ok: false, error: reason };
  } finally {
    clearTimeout(timer);
  }

  // The API also answers HTTP 429 when it rate-limits.
  if (response.status === 429) return { ok: false, error: "rate_limited" };
  if (!response.ok) return { ok: false, error: "bad_response" };

  // From here the connection worked: anything malformed (bad JSON, missing
  // fields, broken percent-encoding) is the API's fault, so the player is not
  // told to check their connection.
  try {
    const body = await response.json();
    if (body.response_code !== 0) {
      return {
        ok: false,
        error: ERRORS_BY_CODE[body.response_code] ?? "bad_response",
      };
    }
    if (!Array.isArray(body.results) || body.results.length === 0) {
      return { ok: false, error: "no_results" };
    }
    return { ok: true, questions: body.results.map(decodeQuestion) };
  } catch {
    return { ok: false, error: "bad_response" };
  }
};
