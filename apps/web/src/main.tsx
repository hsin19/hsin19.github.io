import "@fontsource-variable/cinzel";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/jetbrains-mono";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { router } from "./router.tsx";
import "./styles/index.css";

const rootEl = document.getElementById("root");
if (!rootEl) {
    throw new Error("Root element #root not found");
}

createRoot(rootEl).render(
    <StrictMode>
        <RouterProvider router={router} />
    </StrictMode>,
);
