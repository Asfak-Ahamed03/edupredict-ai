import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button, RiskPill } from "./ui";

describe("RiskPill", () => {
  it("shows the plain label and the estimate", () => {
    render(<RiskPill level="high" probability={0.84} />);
    expect(screen.getByText("Needs attention")).toBeInTheDocument();
    expect(screen.getByText("· 84%")).toBeInTheDocument();
  });
  it("calls low risk 'No flag', never a grade", () => {
    render(<RiskPill level="low" />);
    expect(screen.getByText("No flag")).toBeInTheDocument();
  });
  it("says so when there isn't enough data", () => {
    render(<RiskPill level={null} />);
    expect(screen.getByText("Not enough data")).toBeInTheDocument();
  });
});

describe("Button", () => {
  it("is disabled and marked busy while loading", async () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Save</Button>);
    const btn = screen.getByRole("button", { name: "Save" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });
});
