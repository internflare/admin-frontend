import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { cn } from "@/lib/utils";

/**
 * Shared date/time input built on react-datepicker.
 *
 * Modes:
 * - "datetime" (default): value is an ISO-8601 UTC instant ("" when unset).
 * - "date": value is a local calendar date "YYYY-MM-DD" ("" when unset).
 * - "time": value is "HH:mm" ("" when unset).
 */

type Mode = "datetime" | "date" | "time";

const pad = (n: number) => String(n).padStart(2, "0");

function parseValue(value: string, mode: Mode): Date | null {
  if (!value) return null;
  if (mode === "datetime") {
    const d = new Date(value);
    return Number.isFinite(d.getTime()) ? d : null;
  }
  if (mode === "date") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) return null;
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const match = /^(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;
  return new Date(2000, 0, 1, Number(match[1]), Number(match[2]), 0);
}

function serializeValue(date: Date | null, mode: Mode): string {
  if (!date || !Number.isFinite(date.getTime())) return "";
  if (mode === "datetime") {
    // Drop seconds so stored values match minute-level input precision.
    const trimmed = new Date(date.getTime());
    trimmed.setSeconds(0, 0);
    return trimmed.toISOString();
  }
  if (mode === "date") {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface DateTimeFieldProps {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Same format as `value`. */
  min?: string;
  /** Same format as `value`. */
  max?: string;
  mode?: Mode;
  hint?: string;
  error?: string;
  disabled?: boolean;
  className?: string;
}

export function DateTimeField({
  id, label, value, onChange, min, max, mode = "datetime", hint, error, disabled, className,
}: DateTimeFieldProps) {
  const parsed = parseValue(value, mode);
  const inputId = id ?? `dtf-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const minDate = mode === "time" ? null : parseValue(min ?? "", mode);
  const maxDate = mode === "time" ? null : parseValue(max ?? "", mode);

  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={inputId} className="block text-sm font-medium leading-none">{label}</label>
      <div
        className={cn(
          "internflare-datepicker w-full",
          error && "has-error",
          disabled && "is-disabled",
        )}
      >
        <DatePicker
          id={inputId}
          selected={parsed}
          onChange={(date: Date | null) => onChange(serializeValue(date, mode))}
          showTimeSelect={mode !== "date"}
          showTimeSelectOnly={mode === "time"}
          timeIntervals={1}
          timeCaption="Time"
          dateFormat={mode === "date" ? "yyyy-MM-dd" : mode === "time" ? "HH:mm" : "yyyy-MM-dd HH:mm"}
          placeholderText={mode === "date" ? "Select a date" : mode === "time" ? "Select a time" : "Select a date and time"}
          minDate={minDate ?? undefined}
          maxDate={maxDate ?? undefined}
          shouldCloseOnSelect
          popperProps={{ strategy: "fixed" }}
          showPopperArrow={false}
          autoComplete="off"
          disabled={disabled}
          wrapperClassName="w-full"
          className={cn(
            "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground",
            "placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
            error && "border-destructive",
          )}
          calendarClassName="internflare-datepicker__calendar"
          popperClassName="internflare-datepicker__popper"
        />
      </div>
      {error
        ? <p id={`${inputId}-error`} role="alert" className="text-xs text-destructive">{error}</p>
        : hint
          ? <p id={`${inputId}-hint`} className="text-xs text-muted-foreground">{hint}</p>
          : null}
    </div>
  );
}
