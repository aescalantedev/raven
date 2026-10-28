import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/inter";
import "./app/styles/theme.css";
import { App } from "./app/App";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
