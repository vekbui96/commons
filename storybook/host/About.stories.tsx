import type { Meta, StoryObj } from "@storybook/react-vite";

/** The host's one local page: what this library is and how feedback works. */
function About() {
  return (
    <div style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, lineHeight: 1.5, padding: 16 }}>
      <h1 style={{ fontSize: 24 }}>Components</h1>
      <p>
        Every reusable component across the sites, one Storybook per app, grouped in the sidebar by app.
        Search covers them all.
      </p>
      <p>
        On any story, <strong>Give feedback</strong> (toolbar) opens a short form: a note and, if you like, a
        screenshot of the story. It goes to the Commons feedback inbox like any Live feedback batch and shows
        up in Ops.
      </p>
      <p>Private: only on the private Commons, never on the public site.</p>
    </div>
  );
}

const meta = {
  title: "About",
  component: About,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof About>;
export default meta;

export const ComponentsLibrary: StoryObj<typeof meta> = { name: "Components library" };
