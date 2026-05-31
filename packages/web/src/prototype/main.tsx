// PROTOTYPE — entry. Reachable at /prototype.html in `vite dev`. Throwaway.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Prototype } from "./Prototype";

const root = document.getElementById("proto-root");
if (!root) throw new Error("prototype root missing");
createRoot(root).render(
  <StrictMode>
    <Prototype />
  </StrictMode>
);
