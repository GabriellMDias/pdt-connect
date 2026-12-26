import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import { AuthProvider } from "../src/context/AuthProvider";
import { useAuth } from "../src/hooks/useAuth";
import FluxoRealPage from "../src/pages/financeiro/fluxo-real/FluxoRealPage";

declare const JOURNEY_LOGIN: { email: string; password: string };

export function Entry() {
  const { isAuthenticated, loginUser } = useAuth();
  if (isAuthenticated) return <><FluxoRealPage /><ToastContainer /></>;
  return (
    <button onClick={() => void loginUser(JOURNEY_LOGIN.email, JOURNEY_LOGIN.password)}>
      Entrar
    </button>
  );
}

createRoot(document.getElementById("root")!).render(
  <BrowserRouter><AuthProvider><Entry /></AuthProvider></BrowserRouter>,
);
