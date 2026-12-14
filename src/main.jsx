import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import "./index.css";

import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import { SuccessPopupProvider } from "./context/SuccessPopupContext";
import { ActionPopupProvider } from "./context/ActionPopupContext";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>

    <BrowserRouter>

      <ActionPopupProvider>

        <SuccessPopupProvider>

          <App />

          <ToastContainer
            position="top-right"
            autoClose={2500}
            hideProgressBar={false}
            newestOnTop
            closeOnClick
            pauseOnHover
            draggable
            theme="dark"
          />

        </SuccessPopupProvider>

      </ActionPopupProvider>

    </BrowserRouter>

  </React.StrictMode>
);