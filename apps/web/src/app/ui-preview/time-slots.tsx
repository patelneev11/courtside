"use client";

import { useState } from "react";
import { Chip } from "@courtside/ui";
import styles from "./preview.module.css";

export function TimeSlots() {
  const [selected, setSelected] = useState<string | null>("9:00 AM");
  return (
    <div className={styles.row} role="group" aria-label="Court times">
      {["9:00 AM", "10:00 AM"].map((time) => (
        <Chip key={time} pressed={selected === time} onClick={() => setSelected(selected === time ? null : time)}>
          {time}
        </Chip>
      ))}
      <Chip disabled>11:00 AM</Chip>
    </div>
  );
}
