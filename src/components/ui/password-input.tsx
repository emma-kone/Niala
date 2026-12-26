"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/utils/cn";
import { Input } from "./input";

/** Champ de mot de passe avec un bouton toujours visible pour l'afficher ou le masquer. */
export function PasswordInput({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const [shown, setShown] = useState(false);
  const label = shown ? "Masquer le mot de passe" : "Afficher le mot de passe";
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} className={cn("pr-11", className)} />
      <button type="button" onClick={() => setShown(!shown)} aria-label={label} title={label} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Icon className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
