"use client";

import { format } from "date-fns";
import { useEffect, useState } from "react";

/** The time and date in large type, for reading from across the counter. */
export function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <time dateTime={format(now, "yyyy-MM-dd'T'HH:mm")} className="block sm:text-right">
      <span className="display block text-5xl tabular-nums sm:text-6xl">
        {format(now, "h:mm")}
        <span className="ml-2 text-2xl text-ball sm:text-3xl">{format(now, "a")}</span>
      </span>
      <span className="mt-2 block text-lg text-cream">{format(now, "EEEE, MMMM d")}</span>
    </time>
  );
}
