"use client";

import { useState } from "react";
import { Camera } from "lucide-react";
import { workoutDayOptions } from "@courtside/shared";
import { useForm } from "@/lib/use-form";
import { Errors, FormMessage } from "@/components/form";
import { generateWorkout } from "../../actions";

export function WorkoutForm() {
  const { state, onSubmit, pending } = useForm(generateWorkout);
  const [photoName, setPhotoName] = useState("");
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <fieldset>
        <legend className="label">Length</legend>
        <div className="flex gap-2">
          {workoutDayOptions.map((d) => (
            <label key={d} className="chip cursor-pointer">
              <input type="radio" name="days" value={d} defaultChecked={d === 3} className="sr-only" />
              {d} days
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="equipment" className="label">Your equipment</label>
        <textarea id="equipment" name="equipment" rows={2} maxLength={1000} placeholder="e.g. Resistance bands, 20 lb dumbbells, agility ladder" className="input" />
        <Errors state={state} name="equipment" />
      </div>
      <div>
        <p className="label">…or a photo of it</p>
        <label className="btn-quiet w-full cursor-pointer gap-2 text-sm">
          <Camera size={16} strokeWidth={1.5} aria-hidden />
          {photoName || "Add a photo"}
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/gif" capture="environment" className="sr-only" onChange={(e) => setPhotoName(e.target.files?.[0]?.name ?? "")} />
        </label>
        <Errors state={state} name="photo" />
      </div>
      <div>
        <label htmlFor="gymName" className="label">…or your local gym</label>
        <input id="gymName" name="gymName" maxLength={160} placeholder="e.g. Life Time Schaumburg" className="input" />
      </div>
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className="btn">{pending ? "Building your plan…" : "Build my plan"}</button>
    </form>
  );
}
