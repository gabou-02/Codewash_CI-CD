import React from "react";

/**
 * Last-resort net for render errors (D03): instead of a white screen, the
 * player gets a short message and two ways out, reload as-is or reset the
 * saved data and reload.
 *
 * It mounts outside I18nProvider in main.jsx so a crash anywhere, provider
 * included, is caught; the strings are therefore hardcoded in both
 * languages instead of going through `t()`. Styling is inline for the same
 * reason: GlobalStyles lives inside the crashed tree.
 *
 * Resetting keeps the `<key>.corrupt` entries written by
 * `src/utils/safeStorage.js`, so a quarantined save survives the reset and
 * can still be recovered by hand.
 *
 * `storage` and `reload` are injectable for tests (D06); the app passes
 * neither.
 */
const styles = {
  screen: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "16px",
    padding: "32px",
    textAlign: "center",
    background: "#1a1a2e",
    color: "#f1f1f1",
    fontFamily: "sans-serif",
  },
  button: {
    padding: "12px 24px",
    fontSize: "16px",
    borderRadius: "8px",
    border: "2px solid #FFD700",
    background: "transparent",
    color: "#FFD700",
    cursor: "pointer",
  },
};

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { crashed: false };
  }

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error, info) {
    // console is wrapped by logCollector in main.jsx, so the crash reaches
    // bug reports (D24) even though the screen stays friendly.
    console.error("[AppErrorBoundary] Render crashed:", error);
    console.error("[AppErrorBoundary] Component stack:", info.componentStack);
  }

  reload = () => {
    const reload = this.props.reload ?? (() => window.location.reload());
    reload();
  };

  handleReset = () => {
    const storage = this.props.storage ?? window.localStorage;
    const keys = [];
    for (let i = 0; i < storage.length; i += 1) keys.push(storage.key(i));
    keys
      // Quarantined corrupt saves survive the reset (see safeStorage.js).
      .filter((key) => !key.endsWith(".corrupt"))
      .forEach((key) => storage.removeItem(key));
    this.reload();
  };

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div style={styles.screen} role="alert">
        <h1 style={{ fontSize: "24px", margin: 0 }}>
          Oops! The game hit a problem.
        </h1>
        <p style={{ margin: 0 }}>
          Oups ! Le jeu a rencontré un problème.
          <br />
          Try reloading. If that fails, reset the saved data. / Essaie de
          recharger. Sinon, réinitialise les données sauvegardées.
        </p>
        <button type="button" style={styles.button} onClick={this.reload}>
          Reload / Recharger
        </button>
        <button type="button" style={styles.button} onClick={this.handleReset}>
          Reset saved data and reload / Réinitialiser et recharger
        </button>
      </div>
    );
  }
}

export default AppErrorBoundary;
