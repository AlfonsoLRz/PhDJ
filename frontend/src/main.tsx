import { createRoot } from "react-dom/client"
import "@fontsource/kalam/latin-400.css"
import "@fontsource/kalam/latin-700.css"
import "./styles/tokens.css"
import "./styles/shell.css"
import "./styles/board.css"
import "./styles/widgets.css"
import { Deck } from "./Deck"

createRoot(document.getElementById("root")!).render(<Deck />)
