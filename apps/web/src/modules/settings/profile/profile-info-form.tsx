import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { authClient } from "@/lib/auth-client";
import { getInitials } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/modules/ui/avatar";
import { Badge } from "@/modules/ui/badge";
import { Button } from "@/modules/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/modules/ui/form";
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
        queryClient.invalidateQueries({ queryKey: ["account", "me"] }),
      ]);
      toast.success("Profile updated");
    } catch {
      toast.error("Failed to update profile");
    }
  };

  return (
    <Form {...form}>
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
              <p className="text-muted-foreground text-sm">
                {user?.email ?? ""}
              </p>
              {user?.emailVerified ? (
                <Badge variant="secondary">Verified</Badge>
              ) : (
                <Badge variant="outline">Unverified</Badge>
              )}
            </div>
          </div>
        </div>
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Display name</FormLabel>
              <FormControl>
                <Input placeholder="Your name" {...field} />
              </FormControl>
              <FormDescription>
                This is the name displayed on your profile and in emails.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button
          disabled={form.formState.isSubmitting || !form.formState.isDirty}
          type="submit"
        >
          {form.formState.isSubmitting ? "Saving..." : "Save changes"}
        </Button>
      </form>
    </Form>
  );
};
