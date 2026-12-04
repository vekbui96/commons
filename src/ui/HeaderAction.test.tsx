import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HeaderAction } from "./HeaderAction";
import { setHeaderAction } from "./headerActionStore";

afterEach(() => act(() => setHeaderAction(null)));

describe("HeaderAction", () => {
  it("renders nothing until a build module sets an action, then that action", () => {
    const { container } = render(<HeaderAction />);
    expect(container).toBeEmptyDOMElement();
    act(() => setHeaderAction(() => <button type="button">Extra</button>));
    expect(screen.getByRole("button", { name: "Extra" })).toBeInTheDocument();
    act(() => setHeaderAction(null));
    expect(container).toBeEmptyDOMElement();
  });
});
