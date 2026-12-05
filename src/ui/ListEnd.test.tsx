import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ListEnd } from "./ListEnd";
import { setListEnd } from "./listEndStore";

afterEach(() => act(() => setListEnd(null)));

describe("ListEnd", () => {
  it("renders nothing until a build module sets a row, then that row with the list's visibility", () => {
    const { container } = render(
      <ul>
        <ListEnd visibility="private" />
      </ul>,
    );
    expect(container.querySelector("ul")).toBeEmptyDOMElement();
    act(() => setListEnd(({ visibility }) => <li>Row for {visibility}</li>));
    expect(screen.getByText("Row for private")).toBeInTheDocument();
    act(() => setListEnd(null));
    expect(container.querySelector("ul")).toBeEmptyDOMElement();
  });
});
