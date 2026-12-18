import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { startWorker } from "./notify";
import "./style.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode><App /></StrictMode>,
);

startWorker();
