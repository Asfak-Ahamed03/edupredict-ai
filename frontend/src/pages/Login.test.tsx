import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth";
import Login from "./Login";

function renderLogin() {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<p>Caseload page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Mock fetch: the health check succeeds; everything else gets `other`. */
function mockApi(other: (url: string) => Promise<Response>) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith("/api/health")) return json(200, { status: "ok" });
    return other(url);
  });
}
const loginCalls = (spy: ReturnType<typeof mockApi>) => spy.mock.calls.filter(([u]) => String(u).endsWith("/api/auth/login"));

async function fillAndSubmit(email: string, password: string) {
  const user = userEvent.setup();
  if (email) await user.type(screen.getByLabelText("Email"), email);
  if (password) await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("Login", () => {
  it("explains missing fields next to each field instead of disabling the button", async () => {
    const fetchSpy = mockApi(async () => json(500, {}));
    renderLogin();
    await fillAndSubmit("", "");
    expect(screen.getByText("Enter your email.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(loginCalls(fetchSpy)).toHaveLength(0);
  });

  it("asks for a full email address", async () => {
    renderLogin();
    await fillAndSubmit("teacher", "x");
    expect(screen.getByText(/Enter a full email address/)).toBeInTheDocument();
  });

  it("says when the email and password don't match", async () => {
    mockApi(async () => json(401, { detail: "Incorrect email or password" }));
    renderLogin();
    await fillAndSubmit("teacher@edupredict.dev", "wrong");
    expect(await screen.findByRole("alert")).toHaveTextContent("don't match");
  });

  it("tells you to start the API when it can't be reached", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    renderLogin();
    await fillAndSubmit("teacher@edupredict.dev", "Password123!");
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't reach the API");
  });

  it("treats a proxy 502 as unreachable, not as an API error", async () => {
    mockApi(async () => new Response("", { status: 502, statusText: "Bad Gateway" }));
    renderLogin();
    await fillAndSubmit("teacher@edupredict.dev", "Password123!");
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't reach the API");
  });

  it("signs in and opens the caseload", async () => {
    mockApi(async (url) => {
      if (url.endsWith("/api/auth/login")) return json(200, { access_token: "t", token_type: "bearer" });
      if (url.endsWith("/api/auth/me")) return json(200, { id: 2, email: "teacher@edupredict.dev", full_name: "Dr. Malini Perera", role: "teacher" });
      throw new Error(`unexpected ${url}`);
    });
    renderLogin();
    await fillAndSubmit("teacher@edupredict.dev", "Password123!");
    expect(await screen.findByText("Caseload page")).toBeInTheDocument();
    expect(localStorage.getItem("edupredict_token")).toBe("t");
  });

  it("says the server is waking up when the health check doesn't answer", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    renderLogin();
    expect(await screen.findByRole("status")).toHaveTextContent("Waking up the server");
  });

  it("stays quiet when the server is already awake", async () => {
    mockApi(async () => json(500, {}));
    renderLogin();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});