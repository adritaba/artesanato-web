"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

type Variant = "default" | "destructive" | "outline";

type Props = {
  /** Server Action que recebe o FormData com os campos `fields`. */
  action: (formData: FormData) => Promise<void>;
  fields: Record<string, string>;
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  variant?: Variant;
};

/** Botão que pede confirmação num diálogo antes de enviar uma Server Action. */
export function ConfirmActionForm({ action, fields, label, title, description, confirmLabel, variant = "default" }: Props) {
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form ref={formRef} action={action}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <TriggerButton label={label} variant={variant} />
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              variant={variant === "outline" ? "default" : variant}
              onClick={() => formRef.current?.requestSubmit()}
            >
              {confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

function TriggerButton({ label, variant, ...props }: { label: string; variant: Variant } & React.ComponentProps<"button">) {
  const { pending } = useFormStatus();
  return (
    <Button type="button" variant={variant} disabled={pending} {...props}>
      {pending ? "Aguarde…" : label}
    </Button>
  );
}
