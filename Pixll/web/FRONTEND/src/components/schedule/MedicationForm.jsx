import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ChevronLeft, ChevronRight, Check, X, Plus } from "lucide-react";
import { DAYS, FOOD_TIMING, FORMS } from "../../utils/constants";
import { formatTime } from "../../utils/formatTime";

const optionalNumber = z.preprocess(
  (v) => (v === "" || v === null || v === undefined || Number.isNaN(v) ? undefined : Number(v)),
  z.number().min(0, "Can't be below 0").max(100000).optional()
);

const schema = z
  .object({
    name: z.string().trim().min(1, "Please enter the medicine name").max(120),
    strength: z.string().trim().max(60).optional(),
    form: z.string(),
    doseQuantity: z.coerce.number().positive("Enter how much you take each time").max(100),
    doseUnit: z.string().trim().min(1, "For example: tablet"),
    frequency: z.enum(["daily", "days"]),
    days: z.array(z.string()),
    times: z.array(z.string()).min(1, "Choose at least one time"),
    foodTiming: z.enum(Object.keys(FOOD_TIMING)),
    quantityRemaining: optionalNumber,
    refillThresholdDays: z.coerce.number().int().min(0).max(90),
    startDate: z.string().min(1),
    endDate: z.string().optional(),
    instructions: z.string().max(500).optional(),
    reminderEnabled: z.boolean(),
  })
  .refine((v) => v.frequency === "daily" || v.days.length > 0, {
    message: "Choose at least one day",
    path: ["days"],
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, {
    message: "The end date must be after the start date",
    path: ["endDate"],
  });

const STEPS = [
  { title: "What is the medicine?", fields: ["name", "strength", "form"] },
  { title: "How much, and when?", fields: ["doseQuantity", "doseUnit", "frequency", "days", "times", "foodTiming"] },
  { title: "Stock and dates", fields: ["quantityRemaining", "refillThresholdDays", "startDate", "endDate"] },
  { title: "Check and save", fields: ["instructions", "reminderEnabled"] },
];

export function toFormValues(med, today) {
  if (!med) {
    return {
      name: "", strength: "", form: "tablet", doseQuantity: 1, doseUnit: "tablet",
      frequency: "daily", days: [], times: [], foodTiming: "any",
      quantityRemaining: "", refillThresholdDays: 5, startDate: today, endDate: "",
      instructions: "", reminderEnabled: true,
    };
  }
  const days = med.schedule?.daysOfWeek ?? ["EVERY_DAY"];
  return {
    name: med.name,
    strength: med.strength ?? "",
    form: med.form ?? "tablet",
    doseQuantity: med.doseQuantity,
    doseUnit: med.doseUnit,
    frequency: days.includes("EVERY_DAY") ? "daily" : "days",
    days: days.includes("EVERY_DAY") ? [] : days,
    times: med.schedule?.times ?? [],
    foodTiming: med.foodTiming,
    quantityRemaining: med.quantityRemaining ?? "",
    refillThresholdDays: med.refillThresholdDays ?? 5,
    startDate: med.schedule?.startDate ?? today,
    endDate: med.schedule?.endDate ?? "",
    instructions: med.instructions ?? "",
    reminderEnabled: med.schedule?.reminderEnabled ?? true,
  };
}

export function toPayload(v) {
  return {
    name: v.name,
    strength: v.strength || null,
    form: v.form,
    doseQuantity: v.doseQuantity,
    doseUnit: v.doseUnit,
    instructions: v.instructions || "",
    foodTiming: v.foodTiming,
    quantityRemaining: v.quantityRemaining ?? null,
    refillThresholdDays: v.refillThresholdDays,
    schedule: {
      times: v.times,
      daysOfWeek: v.frequency === "daily" ? ["EVERY_DAY"] : v.days,
      startDate: v.startDate,
      endDate: v.endDate || null,
      reminderEnabled: v.reminderEnabled,
    },
  };
}

function MedicationForm({ initialValues, routine, onSubmit, submitLabel = "Save medicine", saving }) {
  const [step, setStep] = useState(0);
  const [customTime, setCustomTime] = useState("09:00");
  const {
    register,
    handleSubmit,
    trigger,
    watch,
    setValue,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: initialValues, mode: "onTouched" });

  const values = watch();
  const r = routine || { breakfast: "08:00", lunch: "13:00", dinner: "20:00", bed: "22:00" };
  const quickTimes = [
    ["Morning", r.breakfast],
    ["Afternoon", r.lunch],
    ["Evening", r.dinner],
    ["Bedtime", r.bed],
  ];

  const setTimes = (times) =>
    setValue("times", [...new Set(times)].sort(), { shouldValidate: true, shouldDirty: true });
  const toggleDay = (day) =>
    setValue(
      "days",
      values.days.includes(day) ? values.days.filter((d) => d !== day) : [...values.days, day],
      { shouldValidate: true }
    );

  const next = async () => {
    if (await trigger(STEPS[step].fields)) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  // Enter on an early step moves forward instead of saving half a form.
  const submit = (e) => {
    if (step < STEPS.length - 1) {
      e.preventDefault();
      next();
      return;
    }
    handleSubmit(onSubmit)(e);
  };

  const error = (name) =>
    errors[name] && (
      <p className="field-error" role="alert">
        {errors[name].message}
      </p>
    );

  return (
    <form className="med-form" onSubmit={submit} noValidate>
      <ol className="stepper" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s.title} className={i === step ? "current" : i < step ? "done" : ""}>
            <span className="step-number">{i < step ? <Check size={16} /> : i + 1}</span>
            <span className="step-title">{s.title}</span>
          </li>
        ))}
      </ol>

      <h2 className="step-heading">
        Step {step + 1} of {STEPS.length}: {STEPS[step].title}
      </h2>

      {step === 0 && (
        <div className="form-grid">
          <label className="field wide">
            Medicine name
            <input {...register("name")} placeholder="For example: Metformin" autoComplete="off" />
            {error("name")}
          </label>
          <label className="field">
            Strength <span className="optional">(optional)</span>
            <input {...register("strength")} placeholder="For example: 500 mg" />
          </label>
          <label className="field">
            Type
            <select {...register("form")}>
              {FORMS.map((f) => (
                <option key={f} value={f}>
                  {f[0].toUpperCase() + f.slice(1)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {step === 1 && (
        <div className="form-grid">
          <label className="field">
            How much each time
            <input type="number" step="0.25" min="0.25" {...register("doseQuantity")} />
            {error("doseQuantity")}
          </label>
          <label className="field">
            Unit
            <input {...register("doseUnit")} placeholder="tablet, ml, drops…" />
            {error("doseUnit")}
          </label>

          <fieldset className="field wide">
            <legend>How often</legend>
            <div className="choice-row">
              <label className={`choice ${values.frequency === "daily" ? "selected" : ""}`}>
                <input type="radio" value="daily" {...register("frequency")} /> Every day
              </label>
              <label className={`choice ${values.frequency === "days" ? "selected" : ""}`}>
                <input type="radio" value="days" {...register("frequency")} /> Only on some days
              </label>
            </div>
            {values.frequency === "days" && (
              <div className="choice-row days">
                {DAYS.map(([value, label]) => (
                  <button
                    type="button"
                    key={value}
                    className={`filter-chip ${values.days.includes(value) ? "active" : ""}`}
                    aria-pressed={values.days.includes(value)}
                    onClick={() => toggleDay(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {error("days")}
          </fieldset>

          <fieldset className="field wide">
            <legend>At what times?</legend>
            <div className="choice-row">
              {quickTimes.map(([label, time]) => (
                <button
                  type="button"
                  key={label}
                  className={`filter-chip ${values.times.includes(time) ? "active" : ""}`}
                  aria-pressed={values.times.includes(time)}
                  onClick={() =>
                    setTimes(values.times.includes(time) ? values.times.filter((t) => t !== time) : [...values.times, time])
                  }
                >
                  {label} · {formatTime(time)}
                </button>
              ))}
            </div>
            <div className="custom-time">
              <input
                type="time"
                value={customTime}
                onChange={(e) => setCustomTime(e.target.value)}
                aria-label="Another time"
              />
              <button type="button" className="secondary-button" onClick={() => setTimes([...values.times, customTime])}>
                <Plus size={17} /> Add this time
              </button>
            </div>
            {values.times.length > 0 && (
              <ul className="time-chips">
                {values.times.map((t) => (
                  <li key={t} className="time-chip">
                    {formatTime(t)}
                    <button
                      type="button"
                      aria-label={`Remove ${formatTime(t)}`}
                      onClick={() => setTimes(values.times.filter((x) => x !== t))}
                    >
                      <X size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {error("times")}
          </fieldset>

          <fieldset className="field wide">
            <legend>With food?</legend>
            <div className="choice-row">
              {Object.entries(FOOD_TIMING).map(([value, label]) => (
                <label key={value} className={`choice ${values.foodTiming === value ? "selected" : ""}`}>
                  <input type="radio" value={value} {...register("foodTiming")} /> {label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      )}

      {step === 2 && (
        <div className="form-grid">
          <label className="field">
            How many {values.doseUnit || "tablets"} do you have now? <span className="optional">(optional)</span>
            <input type="number" min="0" {...register("quantityRemaining")} placeholder="For example: 30" />
            {error("quantityRemaining")}
          </label>
          <label className="field">
            Remind me to refill when this many days are left
            <input type="number" min="0" max="90" {...register("refillThresholdDays")} />
          </label>
          <label className="field">
            Start date
            <input type="date" {...register("startDate")} />
          </label>
          <label className="field">
            End date <span className="optional">(leave empty if ongoing)</span>
            <input type="date" {...register("endDate")} />
            {error("endDate")}
          </label>
        </div>
      )}

      {step === 3 && (
        <div className="review">
          <dl className="review-list">
            <div><dt>Medicine</dt><dd>{values.name} {values.strength}</dd></div>
            <div><dt>Each time</dt><dd>{values.doseQuantity} {values.doseUnit}</dd></div>
            <div><dt>When</dt><dd>{values.times.map(formatTime).join(", ")} · {values.frequency === "daily" ? "every day" : values.days.join(", ")}</dd></div>
            <div><dt>Food</dt><dd>{FOOD_TIMING[values.foodTiming]}</dd></div>
            <div><dt>Stock</dt><dd>{values.quantityRemaining === "" ? "Not tracked" : `${values.quantityRemaining} ${values.doseUnit}s`}</dd></div>
          </dl>
          <label className="field wide">
            Doctor's instructions <span className="optional">(copy them from the label or prescription)</span>
            <textarea rows={3} {...register("instructions")} placeholder="For example: Take after breakfast" />
          </label>
          <label className="toggle-row">
            <input type="checkbox" {...register("reminderEnabled")} />
            <span>Remind me on my phone at these times</span>
          </label>
        </div>
      )}

      <div className="form-nav">
        {step > 0 && (
          <button type="button" className="secondary-button" onClick={() => setStep((s) => s - 1)}>
            <ChevronLeft size={18} /> Back
          </button>
        )}
        {step < STEPS.length - 1 ? (
          <button key="next" type="button" className="primary-button big" onClick={next}>
            Next <ChevronRight size={18} />
          </button>
        ) : (
          <button key="save" type="submit" className="primary-button big" disabled={saving}>
            <Check size={18} /> {saving ? "Saving…" : submitLabel}
          </button>
        )}
      </div>
    </form>
  );
}

export default MedicationForm;
