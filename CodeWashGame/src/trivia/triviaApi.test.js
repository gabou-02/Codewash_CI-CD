import { describe, it, expect, vi, afterEach } from "vitest";
import {
  API_URL,
  buildTriviaUrl,
  decodeQuestion,
  fetchTriviaQuestions,
} from "./triviaApi";

// One result as the API sends it with encode=url3986.
const RAW = {
  type: "multiple",
  difficulty: "easy",
  category: "General%20Knowledge",
  question: "What%20is%20%22H2O%22%3F",
  correct_answer: "Water",
  incorrect_answers: ["Salt", "Sugar", "Rock%20%26%20Roll"],
};

const jsonResponse = (body, { status = 200 } = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

afterEach(() => {
  vi.useRealTimers();
});

describe("buildTriviaUrl", () => {
  it("asks for 10 easy multiple-choice questions, URL-encoded, by default", () => {
    const url = new URL(buildTriviaUrl());
    expect(`${url.origin}${url.pathname}`).toBe(API_URL);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      amount: "10",
      type: "multiple",
      difficulty: "easy",
      encode: "url3986",
    });
  });

  it("passes a known difficulty and amount through", () => {
    const url = new URL(buildTriviaUrl({ amount: 5, difficulty: "hard" }));
    expect(url.searchParams.get("amount")).toBe("5");
    expect(url.searchParams.get("difficulty")).toBe("hard");
  });

  it("falls back to easy for an unknown difficulty", () => {
    const url = new URL(buildTriviaUrl({ difficulty: "nightmare" }));
    expect(url.searchParams.get("difficulty")).toBe("easy");
  });
});

describe("decodeQuestion", () => {
  it("decodes every string and renames fields to camelCase", () => {
    expect(decodeQuestion(RAW)).toEqual({
      category: "General Knowledge",
      difficulty: "easy",
      question: 'What is "H2O"?',
      correctAnswer: "Water",
      incorrectAnswers: ["Salt", "Sugar", "Rock & Roll"],
    });
  });
});

describe("fetchTriviaQuestions", () => {
  it("returns the decoded questions on success", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(jsonResponse({ response_code: 0, results: [RAW] }));

    const result = await fetchTriviaQuestions(
      { difficulty: "medium" },
      { fetchFn },
    );

    expect(result).toEqual({ ok: true, questions: [decodeQuestion(RAW)] });
    const [url, init] = fetchFn.mock.calls[0];
    expect(new URL(url).searchParams.get("difficulty")).toBe("medium");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    [1, "no_results"],
    [2, "invalid_parameter"],
    [5, "rate_limited"],
    [3, "bad_response"],
    [4, "bad_response"],
  ])("maps response_code %i to %s", async (code, error) => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(jsonResponse({ response_code: code, results: [] }));
    expect(await fetchTriviaQuestions({}, { fetchFn })).toEqual({
      ok: false,
      error,
    });
  });

  it("treats HTTP 429 as rate limiting", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(jsonResponse({}, { status: 429 }));
    expect(await fetchTriviaQuestions({}, { fetchFn })).toEqual({
      ok: false,
      error: "rate_limited",
    });
  });

  it("treats any other HTTP error as a bad response", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(jsonResponse({}, { status: 503 }));
    expect(await fetchTriviaQuestions({}, { fetchFn })).toEqual({
      ok: false,
      error: "bad_response",
    });
  });

  it("reports an empty result list as no results", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(jsonResponse({ response_code: 0, results: [] }));
    expect(await fetchTriviaQuestions({}, { fetchFn })).toEqual({
      ok: false,
      error: "no_results",
    });
  });

  it("reports a missing result list as no results", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(jsonResponse({ response_code: 0 }));
    expect(await fetchTriviaQuestions({}, { fetchFn })).toEqual({
      ok: false,
      error: "no_results",
    });
  });

  it("reports unparsable JSON as a bad response, not a network error", async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    });
    expect(await fetchTriviaQuestions({}, { fetchFn })).toEqual({
      ok: false,
      error: "bad_response",
    });
  });

  it("reports malformed questions as a bad response", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ response_code: 0, results: [{ question: "Q" }] }),
      );
    expect(await fetchTriviaQuestions({}, { fetchFn })).toEqual({
      ok: false,
      error: "bad_response",
    });
  });

  it("reports a failed connection as a network error", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await fetchTriviaQuestions({}, { fetchFn })).toEqual({
      ok: false,
      error: "network",
    });
  });

  it("gives up with a timeout when the API does not answer", async () => {
    vi.useFakeTimers();
    const fetchFn = vi.fn(
      (url, { signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );

    const pending = fetchTriviaQuestions({}, { fetchFn, timeoutMs: 50 });
    await vi.advanceTimersByTimeAsync(50);

    expect(await pending).toEqual({ ok: false, error: "timeout" });
  });

  it("uses the global fetch when none is injected", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ response_code: 0, results: [RAW] }));
    const result = await fetchTriviaQuestions();
    expect(result.ok).toBe(true);
    spy.mockRestore();
  });
});
