import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useIsMutating } from "@tanstack/react-query";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useServiceWorkerContext } from "@/hooks/useServiceWorkerContext";
import { reloadPage } from "@/lib/reloadPage";

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Registers the service worker and installs new versions silently.
 *
 * A new version waits in the background until the user moves to another page,
 * so a reload never interrupts a half-filled form or a save in progress.
 */
export function useAutoUpdate() {
  const { registration, setRegistration, setRegistrationError } = useServiceWorkerContext();
  const { pathname } = useLocation();
  const isSaving = useIsMutating() > 0;

  // Another tab activated the new version, so this one still runs the old code.
  const [isOutdated, setIsOutdated] = useState(false);
  const requestedHere = useRef(false);
  const lastPathname = useRef(pathname);
  const updateDue = useRef(false);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_swScriptUrl, reg) {
      if (reg) setRegistration(reg);
    },
    onRegisterError(error) {
      setRegistrationError(error instanceof Error ? error : new Error(String(error)));
    },
    // Replaces the plugin's immediate reload; the controllerchange listener below decides when.
    onNeedReload() {},
  });

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const { serviceWorker } = navigator;
    let hadController = serviceWorker.controller !== null;

    const onControllerChange = () => {
      // The very first install also takes control, but there is nothing to update then.
      if (requestedHere.current) reloadPage();
      else if (hadController) setIsOutdated(true);
      hadController = true;
    };

    serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);

  useEffect(() => {
    if (pathname !== lastPathname.current) {
      lastPathname.current = pathname;
      updateDue.current = needRefresh || isOutdated;
    }
    if (!updateDue.current || isSaving) return;

    updateDue.current = false;
    if (isOutdated) {
      reloadPage();
    } else {
      requestedHere.current = true;
      void updateServiceWorker(true);
    }
  }, [pathname, needRefresh, isOutdated, isSaving, updateServiceWorker]);

  // An installed app can stay open for days, so look for new versions ourselves.
  useEffect(() => {
    if (!registration) return;

    const check = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      // A failed check is harmless: the next one tries again.
      registration.update().catch(() => undefined);
    };

    const timer = setInterval(check, UPDATE_CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [registration]);
}
