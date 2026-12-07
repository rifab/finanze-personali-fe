import { useEffect, useRef, useState } from "react";

const UPDATE_CHECK_INTERVAL = 60 * 60 * 1000;
const UPDATE_TIMEOUT = 10000;

export default function usePwaUpdate(blocked) {
  const [waitingWorker, setWaitingWorker] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activationTimer = useRef(null);

  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return undefined;
    let active = true, registration, updateTimer, installingWorker, resumeTimer, checking = false;
    const offerUpdate = (worker) => {
      if (!active || !worker || !navigator.serviceWorker.controller) return;
      setWaitingWorker(worker); setDismissed(false); setError("");
    };
    const handleInstallingState = () => { if (installingWorker?.state === "installed") offerUpdate(registration?.waiting || installingWorker); };
    const handleUpdateFound = () => {
      installingWorker?.removeEventListener("statechange", handleInstallingState);
      installingWorker = registration?.installing;
      installingWorker?.addEventListener("statechange", handleInstallingState);
      handleInstallingState();
    };
    const exposeCurrentUpdate = () => { offerUpdate(registration?.waiting); if (registration?.installing) handleUpdateFound(); };
    const checkForUpdates = () => {
      if (document.visibilityState !== "visible" || !registration || checking) return;
      exposeCurrentUpdate(); checking = true;
      registration.update().then(exposeCurrentUpdate).catch(() => {}).finally(() => { checking = false; });
    };
    const scheduleUpdateCheck = () => {
      if (document.visibilityState !== "visible") return;
      if (resumeTimer) window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(checkForUpdates, 750);
    };
    navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(__APP_VERSION__)}`, { updateViaCache: "none" }).then((nextRegistration) => {
      if (!active) return;
      registration = nextRegistration;
      registration.addEventListener("updatefound", handleUpdateFound);
      exposeCurrentUpdate();
      document.addEventListener("visibilitychange", scheduleUpdateCheck);
      for (const event of ["focus", "pageshow", "online"]) window.addEventListener(event, scheduleUpdateCheck);
      updateTimer = window.setInterval(checkForUpdates, UPDATE_CHECK_INTERVAL);
      checkForUpdates();
    }).catch(() => {});
    let reloading = false;
    const handleControllerChange = () => {
      if (reloading) return;
      reloading = true;
      if (activationTimer.current) window.clearTimeout(activationTimer.current);
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);
    return () => {
      active = false;
      installingWorker?.removeEventListener("statechange", handleInstallingState);
      registration?.removeEventListener("updatefound", handleUpdateFound);
      document.removeEventListener("visibilitychange", scheduleUpdateCheck);
      for (const event of ["focus", "pageshow", "online"]) window.removeEventListener(event, scheduleUpdateCheck);
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
      if (updateTimer) window.clearInterval(updateTimer);
      if (resumeTimer) window.clearTimeout(resumeTimer);
      if (activationTimer.current) window.clearTimeout(activationTimer.current);
    };
  }, []);

  const activateUpdate = () => {
    if (!waitingWorker || blocked || busy) return;
    setBusy(true); setError("");
    try {
      waitingWorker.postMessage({ type: "SKIP_WAITING" });
      activationTimer.current = window.setTimeout(() => {
        activationTimer.current = null; setBusy(false);
        setError("Aggiornamento non completato. Riprova oppure chiudi e riapri l'app.");
      }, UPDATE_TIMEOUT);
    } catch {
      setBusy(false); setError("Impossibile avviare l'aggiornamento. Riprova oppure chiudi e riapri l'app.");
    }
  };

  return { available: Boolean(waitingWorker) && !dismissed, busy, error, activateUpdate, dismiss: () => setDismissed(true) };
}
