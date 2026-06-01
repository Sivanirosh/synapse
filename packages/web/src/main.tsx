import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MountedApp } from "./App";
import "./tailwind.css";
import "./styles.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Synapse root element is missing");
}

createRoot(root).render(
  <StrictMode>
    <MountedApp />
  </StrictMode>
);
