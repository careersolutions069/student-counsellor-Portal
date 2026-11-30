import test from "node:test";
import assert from "node:assert/strict";
import { endSessionsAfterReset, resetDoneMessage, OPEN_SESSION_NOTE } from "../lib/recovery";

type Scope = "global" | "local";
/** A stand-in for Supabase Auth whose sign-out result is chosen per scope. */
function fakeAuth(result: Record<Scope, "ok" | "error" | "throws">) {
  const calls: Scope[] = [];
  return {
    calls,
    async signOut({ scope }: { scope: Scope }) {
      calls.push(scope);
      if (result[scope] === "throws") throw new TypeError("fetch failed");
      return { error: result[scope] === "error" ? { status: 500, message: "Internal error" } : null };
    },
  };
}
function quiet<T>(run: () => Promise<T>) {
  const original = console.error;
  console.error = () => {};
  return run().finally(() => (console.error = original));
}

test("global sign-out confirmed: reports all devices and stops there", async () => {
  const auth = fakeAuth({ global: "ok", local: "ok" });
  assert.equal(await endSessionsAfterReset(auth), "everywhere");
  assert.deepEqual(auth.calls, ["global"]);
});

test("global sign-out fails: this browser is still signed out and the result says so", async () => {
  for (const failure of ["error", "throws"] as const) {
    const auth = fakeAuth({ global: failure, local: "ok" });
    assert.equal(await quiet(() => endSessionsAfterReset(auth)), "this_browser", failure);
    assert.deepEqual(auth.calls, ["global", "local"]);
  }
});

test("both sign-outs fail: nothing is claimed", async () => {
  for (const [global, local] of [["error", "error"], ["throws", "throws"], ["error", "throws"]] as const) {
    const auth = fakeAuth({ global, local });
    assert.equal(await quiet(() => endSessionsAfterReset(auth)), "not_confirmed", `${global}/${local}`);
  }
});

test("wording matches what happened", () => {
  const all = resetDoneMessage("everywhere"), browser = resetDoneMessage("this_browser"), none = resetDoneMessage("not_confirmed");
  assert.match(all, /signed out on all devices/);
  assert.match(browser, /signed out on this browser, but we couldn’t confirm that your other devices were signed out/);
  assert.match(none, /couldn’t confirm that you were signed out, so this browser may still be signed in/);
  for (const text of [browser, none]) assert.doesNotMatch(text, /signed out on all devices|signed out everywhere/);
  for (const text of [all, browser, none]) {
    assert.ok(text.includes(OPEN_SESSION_NOTE), "every outcome says an open session may remain active");
    assert.match(text, /new password/);
    assert.doesNotMatch(text, /hour|minute|\d/, "no fixed session lifetime is promised");
  }
  assert.equal(OPEN_SESSION_NOTE, "An already-open session may remain active until it expires.");
});
