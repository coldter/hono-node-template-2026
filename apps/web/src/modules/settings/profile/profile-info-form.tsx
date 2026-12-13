import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { getGetMyAccountQueryKey } from "@/api.gen/users";
import { authClient } from "@/lib/auth-client";
import { getInitials } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/modules/ui/avatar";
import { Badge } from "@/modules/ui/badge";
import { Button } from "@/modules/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/modules/ui/field";
import { Input } from "@/modules/ui/input";
import { sessionQueryOptions } from "@/query/session-query";

const profileInfoSchema = z.object({
  name: z
    .string()
    .min(2, "Name must be at least 2 characters.")
    .max(50, "Name must not be longer than 50 characters."),
});

type ProfileInfoValues = z.infer<typeof profileInfoSchema>;

export const ProfileInfoForm = () => {
  const queryClient = useQueryClient();
  const { data: session } = useQuery(sessionQueryOptions);
  const user = session?.user;

  const form = useForm<ProfileInfoValues>({
    defaultValues: {
      name: user?.name ?? "",
    },
    resolver: zodResolver(profileInfoSchema),
  });

  useEffect(() => {
    if (user?.name !== undefined) {
      form.reset({ name: user.name });
    }
  }, [user?.name, form]);

  const onSubmit = async (data: ProfileInfoValues) => {
    try {
      const { error } = await authClient.updateUser({
        name: data.name,
      });

      if (error) {
        toast.error(error.message || "Failed to update profile");

        return;
      }

      form.reset({ name: data.name });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: sessionQueryOptions.queryKey,
        }),
        queryClient.invalidateQueries({ queryKey: getGetMyAccountQueryKey() }),
      ]);
      toast.success("Profile updated");
    } catch {
      toast.error("Failed to update profile");
    }
  };

  return (
    <form className="space-y-6" onSubmit={form.handleSubmit(onSubmit)}>
      <div className="flex items-center gap-4">
        <Avatar className="size-16">
          <AvatarImage alt={user?.name ?? ""} src={user?.image ?? ""} />
          <AvatarFallback className="text-lg">
            {getInitials(user?.name ?? "", { maxLength: 2 })}
          </AvatarFallback>
        </Avatar>
        <div className="space-y-1">
          <p className="leading-none font-medium">{user?.name ?? ""}</p>
          <div className="flex items-center gap-2">
            <p className="text-muted-foreground text-sm">{user?.email ?? ""}</p>
            {user?.emailVerified ? (
              <Badge variant="success-light">Verified</Badge>
            ) : (
              <Badge variant="outline">Unverified</Badge>
            )}
          </div>
        </div>
      </div>
      <FieldGroup>
        <Controller
          control={form.control}
          name="name"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="profile-name">Display name</FieldLabel>
              <Input
                aria-invalid={fieldState.invalid}
                id="profile-name"
                placeholder="Your name"
                {...field}
              />
              <FieldDescription>
                This is the name displayed on your profile and in emails.
              </FieldDescription>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      </FieldGroup>
      <Button
        disabled={form.formState.isSubmitting || !form.formState.isDirty}
        type="submit"
      >
        {form.formState.isSubmitting ? "Saving..." : "Save changes"}
      </Button>
    </form>
  );
};
