import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Root } from "./App.tsx";
import { lang, t } from "./lang.ts";
import "./styles.css";

document.documentElement.lang = lang;
document.title = t("Magazyn", "Assets");
const saved = localStorage.getItem("theme");
document.documentElement.dataset.theme = saved === "dark" || saved === "light" ? saved : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

createRoot(document.getElementById("root")!).render(<StrictMode><Root /></StrictMode>);
