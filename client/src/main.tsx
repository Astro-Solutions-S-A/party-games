import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/components.css";
import "./styles/dialog.css";
import "./styles/platform-ux.css";
import "./styles/forms.css";
import "./styles/screens.css";
import "./styles/game-shared.css";
import "./styles/impostor.css";
import "./styles/numero.css";
import "./styles/spectrum.css";
import "./styles/onda.css";
import "./styles/veintiuno.css";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
