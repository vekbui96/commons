import { useEffect } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ListEnd } from "./ListEnd";
import { ListRow } from "./ListRow";
import { setListEnd, type ListEndProps } from "./listEndStore";

/** The last row of an apps list, set by a build module (the private build: "Propose an app"). */
function SampleEnd({ visibility }: ListEndProps) {
  return (
    <li className="ui-listrow">
      <span className="ui-listrow__link">
        <span className="ui-listrow__text">
          <span className="ui-listrow__title">Sample last row ({visibility} list)</span>
        </span>
      </span>
    </li>
  );
}

function Demo({ on, visibility }: { on: boolean } & ListEndProps) {
  useEffect(() => {
    setListEnd(on ? SampleEnd : null);
    return () => setListEnd(null);
  }, [on]);
  return (
    <ul className="ui-list">
      <ListRow to="/apps/sample" title="Sample app" description="A row above the end." icon="S" />
      <ListEnd visibility={visibility} />
    </ul>
  );
}

const meta = {
  title: "UI/ListEnd",
  component: Demo,
  args: { on: true, visibility: "private" },
} satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Filled: Story = {};
export const Empty: Story = { args: { on: false } };
