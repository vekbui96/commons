import type { Meta, StoryObj } from "@storybook/react-vite";
import { ListRow } from "./ListRow";
import type { AppTint } from "./tints";

interface DemoProps {
  title: string;
  description?: string;
  icon?: string;
  tint?: AppTint;
  /** A route inside Commons... */
  to?: string;
  /** ...or a link out (new tab). */
  href?: string;
}

/** ListRow takes `to` or `href`; this wrapper lets the controls offer both. */
function Row({ href, to = "/apps/sample", ...rest }: DemoProps) {
  return href ? <ListRow href={href} {...rest} /> : <ListRow to={to} {...rest} />;
}

const meta = {
  title: "UI/ListRow",
  component: Row,
  decorators: [
    (Story) => (
      <ul className="ui-list">
        <Story />
      </ul>
    ),
  ],
  args: {
    to: "/apps/sample",
    title: "Sample app",
    description: "One line about what it does.",
    icon: "S",
    tint: "cobalt",
  },
} satisfies Meta<typeof Row>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Internal: Story = {};
export const External: Story = {
  args: { href: "https://example.com/", title: "A site elsewhere", icon: "↗", tint: "indigo" },
};
export const NoIcon: Story = { args: { icon: undefined, description: undefined } };
export const LongText: Story = {
  args: {
    title: "An app with a rather long name that wraps on phones",
    description: "A description long enough to wrap onto a second line at 390px, to check the row grows.",
  },
};
/** The "Components" row on the private Private tab: a same-origin link out to the library. */
export const ComponentsRow: Story = {
  args: {
    href: "/components/",
    title: "Components",
    description: "Every reusable component across my sites, with a feedback button",
    icon: "◫",
    tint: "steel",
  },
};
/** Several rows, as on a homepage tab. */
export const List: Story = {
  render: () => (
    <>
      <ListRow to="/apps/one" title="Unit converter" description="Lengths, weights, temperatures." icon="U" />
      <ListRow to="/apps/two" title="Sample diagram" description="A wide page." icon="D" tint="slate" />
      <ListRow
        href="https://example.com/"
        title="Sample link"
        description="Opens elsewhere."
        icon="L"
        tint="stone"
      />
    </>
  ),
};
