"use client";

import { useState } from "react";
import { authClient } from "@/lib/community/auth-client";
import { COMMUNITY_FETCH_INIT, communityApiUrl, readApiError } from "@/lib/community/apiBase";

// A like, wherever it is pressed: the LIK button on a pattern's or a deck's
// page, and the heart on either one's card.
//
// The count is public and only the act needs a session, so a signed-out press
// asks for one at that moment, the same rule as publishing and commenting.
//
// The flip is optimistic. One the server turns down comes undone and `say`
// gets the reason: before it did, the flip came back inside 150 ms with
// nothing on the page, so a 429 ("Too many likes — slow down a moment.") read
// as a button that ignored the press.

export type Likeable = "pattern" | "deck";

export function useLike({
  kind,
  id,
  initialCount,
  initialLiked,
  say,
}: {
  kind: Likeable;
  id: string;
  initialCount: number;
  initialLiked: boolean;
  /** Puts up why a like did not stick. */
  say: (reason: string) => void;
}) {
  const { data: session } = authClient.useSession();
  const [count, setCount] = useState(initialCount);
  const [liked, setLiked] = useState(initialLiked);
  const [busy, setBusy] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const toggle = async () => {
    if (!session) {
      setSigningIn(true);
      return;
    }
    if (busy) return;
    const undo = (reason: string) => {
      setLiked(liked);
      setCount(count);
      say(reason);
    };
    setLiked(!liked);
    setCount(count + (liked ? -1 : 1));
    setBusy(true);
    try {
      const response = await fetch(communityApiUrl(`/api/community/${kind}s/${id}/like`), {
        method: "POST",
        ...COMMUNITY_FETCH_INIT,
      });
      if (!response.ok) {
        undo(await readApiError(response, "Like not saved"));
        return;
      }
      const payload = (await response.json()) as { liked: boolean; count: number };
      setLiked(payload.liked);
      setCount(payload.count);
    } catch {
      undo("Network error.");
    } finally {
      setBusy(false);
    }
  };

  return { count, liked, toggle, signingIn, closeSignIn: () => setSigningIn(false) };
}
