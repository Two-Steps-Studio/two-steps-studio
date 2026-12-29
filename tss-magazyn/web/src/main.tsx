import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Root } from "./App.tsx";
import "./styles.css";

const saved = localStorage.getItem("theme");
document.documentElement.dataset.theme = saved === "dark" || saved === "light" ? saved : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

createRoot(document.getElementById("root")!).render(<StrictMode><Root /></StrictMode>);
