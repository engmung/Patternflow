import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";

// A deck can be liked, and so can Basics, which has no row in the database.
// Driven through the real routes with real sessions, on a database of its own.

const ENV_KEYS = ["COMMUNITY_DB_PATH", "COMMUNITY_ENABLED", "BETTER_AUTH_SECRET"] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
let tmp = "";
let closeDb = () => {};

type Answer = { status: number; liked?: boolean; count?: number; error?: string };

/** Signs somebody up and returns their Cookie header. */
let enrol: (username: string) => Promise<string>;
/** Puts a deck in the database as that person's. */
let seed: (deckId: string, username: string, visibility: string) => Promise<void>;
let like: (deckId: string, cookie?: string) => Promise<Answer>;
let likePattern: (cookie: string) => Promise<number>;
let remove: (deckId: string, cookie: string) => Promise<number>;
let likesOn: (deckId: string) => Promise<number>;

beforeAll(async () => {
  // The database is a lazy singleton keyed off these variables, so they are
  // set before anything imports it.
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pf-deck-like-"));
  process.env.COMMUNITY_DB_PATH = path.join(tmp, "test.db");
  process.env.COMMUNITY_ENABLED = "1";
  process.env.BETTER_AUTH_SECRET = "deck-like-test-secret-not-a-real-one";

  const { eq } = await import("drizzle-orm");
  const { getAuth } = await import("@/lib/community/server/auth");
  const { getDb } = await import("@/lib/community/server/db");
  const { countDeckLikes } = await import("@/lib/community/server/queries");
  const schema = await import("@/lib/community/server/schema");
  const likeRoute = await import("./route");
  const patternLikeRoute = await import("../../../patterns/[id]/like/route");
  const deckRoute = await import("../route");

  const db = getDb();
  closeDb = () => db.$client.close();
  likesOn = countDeckLikes;

  enrol = async (username) => {
    const response = await getAuth().api.signUpEmail({
      body: {
        email: `${username}@patternflow.local`,
        password: "deck-like-test-password",
        name: username,
        username,
      },
      asResponse: true,
    });
    const setCookie = response.headers.get("set-cookie");
    if (!setCookie) throw new Error(`no session cookie for ${username}`);
    return setCookie.split(";")[0];
  };

  seed = async (deckId, username, visibility) => {
    const [owner] = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.username, username))
      .limit(1);
    const now = new Date();
    await db.insert(schema.decks).values({
      id: deckId,
      userId: owner!.id,
      title: deckId,
      visibility,
      createdAt: now,
      updatedAt: now,
    });
  };

  // No Origin header below, which is the same-origin case originBlocked()
  // lets through.
  const post = (url: string, cookie?: string) =>
    new Request(url, { method: "POST", headers: cookie ? { cookie } : {} });

  like = async (deckId, cookie) => {
    const response = await likeRoute.POST(
      post(`http://localhost:3000/api/community/decks/${deckId}/like`, cookie),
      { params: Promise.resolve({ id: deckId }) },
    );
    return { status: response.status, ...((await response.json()) as Omit<Answer, "status">) };
  };

  likePattern = async (cookie) => {
    const response = await patternLikeRoute.POST(
      post("http://localhost:3000/api/community/patterns/nothing/like", cookie),
      { params: Promise.resolve({ id: "nothing" }) },
    );
    return response.status;
  };

  remove = async (deckId, cookie) => {
    const response = await deckRoute.DELETE(
      new Request(`http://localhost:3000/api/community/decks/${deckId}`, {
        method: "DELETE",
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: deckId }) },
    );
    return response.status;
  };
}, 30_000);

afterAll(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  closeDb();
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

it("counts each person once, and a second press takes the like back", async () => {
  const ada = await enrol("ada");
  const bea = await enrol("bea");
  await seed("d-ada", "ada", "public");

  expect(await like("d-ada", ada)).toEqual({ status: 200, liked: true, count: 1 });
  expect(await like("d-ada", bea)).toEqual({ status: 200, liked: true, count: 2 });
  expect(await like("d-ada", ada)).toEqual({ status: 200, liked: false, count: 1 });
}, 30_000);

it("takes a like for Basics, which has no row among the decks", async () => {
  const cyd = await enrol("cyd");
  expect(await like("basics", cyd)).toEqual({ status: 200, liked: true, count: 1 });
  expect(await like("basics", cyd)).toEqual({ status: 200, liked: false, count: 0 });
}, 30_000);

it("asks for a sign-in, and leaves no like behind", async () => {
  expect(await like("basics")).toEqual({ status: 401, error: "Sign in to like a deck." });
  expect(await likesOn("basics")).toBe(0);
});

it("answers for a private deck as for one that is not there, except to its owner", async () => {
  const dee = await enrol("dee");
  const eve = await enrol("eve");
  await seed("d-dee", "dee", "private");

  const missing = await like("nothing", eve);
  expect(missing).toEqual({ status: 404, error: "Deck not found." });
  expect(await like("d-dee", eve)).toEqual(missing);
  expect(await like("d-dee", dee)).toEqual({ status: 200, liked: true, count: 1 });
}, 30_000);

it("takes a deck's likes with it when the deck is deleted", async () => {
  const fay = await enrol("fay");
  const gus = await enrol("gus");
  await seed("d-fay", "fay", "public");
  await like("d-fay", gus);
  await like("basics", gus);

  expect(await remove("d-fay", fay)).toBe(200);
  expect(await likesOn("d-fay")).toBe(0);
  expect(await likesOn("basics")).toBe(1);
}, 30_000);

it("counts likes on decks and on patterns against the same sixty a minute", async () => {
  const hal = await enrol("hal");
  // An even number of presses, so Basics is as it was after them.
  for (let n = 0; n < 30; n += 1) expect((await like("basics", hal)).status).toBe(200);
  for (let n = 0; n < 30; n += 1) expect(await likePattern(hal)).toBe(404);
  expect((await like("basics", hal)).status).toBe(429);
  expect(await likePattern(hal)).toBe(429);
}, 30_000);
