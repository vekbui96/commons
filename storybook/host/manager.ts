import { addons } from "storybook/manager-api";
import { registerFeedbackAddon } from "../feedback/manager.tsx";

addons.setConfig({ sidebar: { showRoots: true } });
registerFeedbackAddon();
