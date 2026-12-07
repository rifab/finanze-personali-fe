import { useEffect, useRef, useState } from "react";

export default function useOnlineStatus(onBackOnline) {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const callbackRef = useRef(onBackOnline);
  const wasOffline = useRef(!online);
  callbackRef.current = onBackOnline;

  useEffect(() => {
    const handleOffline = () => { wasOffline.current = true; setOnline(false); };
    const handleOnline = () => {
      setOnline(true);
      if (wasOffline.current) { wasOffline.current = false; callbackRef.current?.(); }
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => { window.removeEventListener("offline", handleOffline); window.removeEventListener("online", handleOnline); };
  }, []);
  return online;
}
