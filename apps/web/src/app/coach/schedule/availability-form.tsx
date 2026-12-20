"use client";

import { DAY_NAMES } from "@courtside/shared";
import { useForm } from "@/lib/use-form";
import { addAvailability } from "../actions";
import { Errors } from "../profile-form";

export function AvailabilityForm() {
  const { state, onSubmit, pending } = useForm(addAvailability);
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <div>
        <label htmlFor="dayOfWeek" className="label">Day</label>
        <select id="dayOfWeek" name="dayOfWeek" className="input">
          {DAY_NAMES.map((d, i) => <option key={d} value={i}>{d}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="slotStart" className="label">From</label>
        <input id="slotStart" name="startTime" type="time" required className="input" />
      </div>
      <div>
        <label htmlFor="slotEnd" className="label">To</label>
        <input id="slotEnd" name="endTime" type="time" required className="input" />
      </div>
      <button type="submit" disabled={pending} className="btn">Add hours</button>
      <div className="w-full">
        <Errors state={state} name="startTime" />
        <Errors state={state} name="endTime" />
      </div>
    </form>
  );
}
