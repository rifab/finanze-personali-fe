import { useCallback, useEffect, useRef, useState } from "react";
import { removeSchedule, saveSchedule } from "../repository.js";
import { today } from "../model.js";

const browserNotificationPermission = () => typeof Notification === "undefined" ? "unsupported" : Notification.permission;

export default function useSchedules(userId, { schedulesLoaded = false, scheduledDue = 0, onNotice } = {}) {
  const [notificationPermission, setNotificationPermission] = useState(browserNotificationPermission);
  const noticeRef = useRef(onNotice);
  noticeRef.current = onNotice;
  const save = useCallback((schedule) => saveSchedule(userId, schedule), [userId]);
  const remove = useCallback((scheduleId) => removeSchedule(userId, scheduleId), [userId]);

  useEffect(() => {
    if (!userId || !schedulesLoaded || scheduledDue === 0 || notificationPermission !== "granted") return;
    const key = `finance-schedule-notification-${userId}-${today()}`;
    if (localStorage.getItem(key)) return;
    const show = async () => {
      const options = { body: `${scheduledDue} ${scheduledDue === 1 ? "scadenza richiede" : "scadenze richiedono"} la tua attenzione.`, icon: "/icon.svg", lang: "it-IT", tag: `finance-schedules-${today()}` };
      if (import.meta.env.PROD && "serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.ready;
        await registration.showNotification("Pianificazioni in scadenza", options);
      } else new Notification("Pianificazioni in scadenza", options);
      localStorage.setItem(key, "shown");
    };
    show().catch(() => {});
  }, [userId, schedulesLoaded, scheduledDue, notificationPermission]);

  const enableNotifications = useCallback(async () => {
    if (typeof Notification === "undefined") { setNotificationPermission("unsupported"); return; }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    if (permission === "granted") noticeRef.current?.("Notifiche di scadenza attivate.");
  }, []);

  return { saveSchedule: save, removeSchedule: remove, notificationPermission, enableNotifications };
}
