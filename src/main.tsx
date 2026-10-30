import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/inter";
import "./app/styles/theme.css";
import { App } from "./app/App";
import { ScreenPipView } from "./features/scrcpy/components/ScreenPipView";

const isPip = new URLSearchParams(window.location.search).get("pip") === "true";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isPip ? <ScreenPipView /> : <App />}
  </React.StrictMode>,
);
