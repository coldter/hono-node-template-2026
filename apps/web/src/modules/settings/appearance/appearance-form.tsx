import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { useTheme } from "@/context/theme-provider";
import { Button } from "@/modules/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/modules/ui/field";
import { RadioGroup, RadioGroupItem } from "@/modules/ui/radio-group";

const appearanceFormSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
});

type AppearanceFormValues = z.infer<typeof appearanceFormSchema>;

export const AppearanceForm = () => {
  const { setTheme, theme } = useTheme();

  const form = useForm<AppearanceFormValues>({
    defaultValues: { theme },
    resolver: zodResolver(appearanceFormSchema),
  });

  useEffect(() => {
    form.reset({ theme });
  }, [theme, form]);

  const onSubmit = (data: AppearanceFormValues) => {
    if (data.theme !== theme) {
      setTheme(data.theme);
    }

    toast.success("Appearance preferences updated");
  };

  return (
    <form className="space-y-8" onSubmit={form.handleSubmit(onSubmit)}>
      <Controller
        control={form.control}
        name="theme"
        render={({ field, fieldState }) => (
          <FieldSet data-invalid={fieldState.invalid}>
            <FieldLegend variant="label">Theme</FieldLegend>
            <FieldDescription>
              Select the theme for the application.
            </FieldDescription>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            <RadioGroup
              className="grid max-w-xl grid-cols-1 gap-6 pt-2 sm:grid-cols-3"
              onValueChange={(value) => field.onChange(value)}
              value={field.value}
            >
              <Field>
                <FieldLabel
                  className="[&:has([data-state=checked])>div]:border-primary block w-full cursor-pointer"
                  htmlFor="theme-light"
                >
                  <RadioGroupItem
                    className="sr-only"
                    id="theme-light"
                    value="light"
                  />
                  <div className="border-muted hover:border-accent items-center rounded-md border-2 p-1">
                    <div className="space-y-2 rounded-sm bg-[#ecedef] p-2">
                      <div className="space-y-2 rounded-md bg-white p-2 shadow-xs">
                        <div className="h-2 w-[80px] rounded-lg bg-[#ecedef]" />
                        <div className="h-2 w-[100px] rounded-lg bg-[#ecedef]" />
                      </div>
                      <div className="flex items-center space-x-2 rounded-md bg-white p-2 shadow-xs">
                        <div className="h-4 w-4 rounded-full bg-[#ecedef]" />
                        <div className="h-2 w-[100px] rounded-lg bg-[#ecedef]" />
                      </div>
                    </div>
                  </div>
                  <span className="block w-full p-2 text-center font-normal">
                    Light
                  </span>
                </FieldLabel>
              </Field>
              <Field>
                <FieldLabel
                  className="[&:has([data-state=checked])>div]:border-primary block w-full cursor-pointer"
                  htmlFor="theme-dark"
                >
                  <RadioGroupItem
                    className="sr-only"
                    id="theme-dark"
                    value="dark"
                  />
                  <div className="border-muted bg-popover hover:bg-accent hover:text-accent-foreground items-center rounded-md border-2 p-1">
                    <div className="space-y-2 rounded-sm bg-slate-950 p-2">
                      <div className="space-y-2 rounded-md bg-slate-800 p-2 shadow-xs">
                        <div className="h-2 w-[80px] rounded-lg bg-slate-400" />
                        <div className="h-2 w-[100px] rounded-lg bg-slate-400" />
                      </div>
                      <div className="flex items-center space-x-2 rounded-md bg-slate-800 p-2 shadow-xs">
                        <div className="h-4 w-4 rounded-full bg-slate-400" />
                        <div className="h-2 w-[100px] rounded-lg bg-slate-400" />
                      </div>
                    </div>
                  </div>
                  <span className="block w-full p-2 text-center font-normal">
                    Dark
                  </span>
                </FieldLabel>
              </Field>
              <Field>
                <FieldLabel
                  className="[&:has([data-state=checked])>div]:border-primary block w-full cursor-pointer"
                  htmlFor="theme-system"
                >
                  <RadioGroupItem
                    className="sr-only"
                    id="theme-system"
                    value="system"
                  />
                  <div className="border-muted hover:border-accent items-center rounded-md border-2 p-1">
                    <div className="grid grid-cols-2 overflow-hidden rounded-sm">
                      <div className="space-y-2 bg-[#ecedef] p-2">
                        <div className="h-6 rounded-sm bg-white shadow-xs" />
                        <div className="h-6 rounded-sm bg-white shadow-xs" />
                      </div>
                      <div className="space-y-2 bg-slate-950 p-2">
                        <div className="h-6 rounded-sm bg-slate-800 shadow-xs" />
                        <div className="h-6 rounded-sm bg-slate-800 shadow-xs" />
                      </div>
                    </div>
                  </div>
                  <span className="block w-full p-2 text-center font-normal">
                    System
                  </span>
                </FieldLabel>
              </Field>
            </RadioGroup>
          </FieldSet>
        )}
      />

      <Button type="submit">Update preferences</Button>
    </form>
  );
};
