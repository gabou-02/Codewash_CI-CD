import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { I18nProvider } from "./i18n/I18nProvider";
import AppErrorBoundary from "./components/ui/AppErrorBoundary";
import "./index.css";
import { logCollector } from "./bugReport/logCollector";

// Before the first render, so errors during startup reach bug reports too.
logCollector.install(window);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <I18nProvider>
        <App />
      </I18nProvider>
    </AppErrorBoundary>
  </React.StrictMode>,
);
