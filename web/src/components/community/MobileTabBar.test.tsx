// Signed out, the You tab opened the community's front page, the same place as
// the wordmark. It asks for a sign-in now.

import { fireEvent, render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import MobileTabBar from "./MobileTabBar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/community/patterns",
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/community/auth-client", () => ({ authClient: {}, dummyEmailFor: () => "" }));

describe("the You tab", () => {
  it("leads to your own profile when you are signed in", () => {
    render(<MobileTabBar username="dora" />);
    expect(screen.getByRole("link", { name: "You" })).toHaveAttribute("href", "/community/u/dora");
  });

  it("asks a signed-out visitor to sign in", () => {
    render(<MobileTabBar username={null} />);
    expect(screen.queryByRole("link", { name: "You" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "You" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Create account");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
