import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Button } from "./Button";
import { Toast } from "./Toast";
import { useToast } from "./useToast";

const meta = {
  title: "UI/Toast",
  component: Toast,
  parameters: { layout: "fullscreen" },
  args: { message: "Saved.", tone: "neutral", duration: 0, onDismiss: fn() },
  argTypes: { tone: { control: "inline-radio", options: ["neutral", "ok", "warn", "danger"] } },
} satisfies Meta<typeof Toast>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = {};
export const Ok: Story = { args: { tone: "ok", message: "Sent. Thanks!" } };
export const Warn: Story = { args: { tone: "warn", message: "Saved on this device only." } };
export const Danger: Story = { args: { tone: "danger", message: "That didn't work. Try again." } };
/** Nothing to say: the live region stays mounted but empty. */
export const Empty: Story = { args: { message: null } };

function Demo() {
  const toast = useToast();
  return (
    <div style={{ padding: "var(--space-4)" }}>
      <Button onClick={() => toast.show("Saved.", "ok")}>Show a toast</Button>
      <Toast {...toast.toast} />
    </div>
  );
}
/** With useToast(): auto-dismisses after 3 seconds. */
export const WithHook: Story = { render: () => <Demo /> };
