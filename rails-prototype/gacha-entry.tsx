import { createRoot } from "react-dom/client";
import { GachaGame } from "../src/components/GachaGame";

const mount = document.getElementById("gacha-root");
if (!mount) throw new Error("Missing gacha mount");

createRoot(mount).render(<GachaGame softFinish={mount.hasAttribute("data-gacha-count")} />);
