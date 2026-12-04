import React from "react";
import { cn } from "./cn";
import { DateInput } from "./date-input";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  // dates are shown day/month/year everywhere, whatever the Windows region says
  if (p.type === "date") return <DateInput ref={ref} className={className} {...p} />;
  return <input ref={ref} className={cn("input", className)} {...p} />;
});
