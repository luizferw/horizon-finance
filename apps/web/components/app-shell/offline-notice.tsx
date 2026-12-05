"use client";

import * as React from "react";

function timeNow() {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
}

/**
 * The offline pill of frame 16. When the connection drops, what is on screen
 * stays, and this says how old it is: the time the page last loaded.
 */
export function OfflineNotice() {
  const [loadedAt] = React.useState(timeNow);
  const [offline, setOffline] = React.useState(false);

  React.useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;
  return (
    <div role="status" className="px-4 pt-3 lg:px-0 lg:pt-0 lg:pb-4">
      <p className="flex h-11 items-center gap-2.5 rounded-full bg-raised px-4 text-[13px] font-medium text-ink-2">
        <span aria-hidden className="size-2 rounded-full bg-ink-3" />
        Offline · showing data from {loadedAt}
      </p>
    </div>
  );
}
