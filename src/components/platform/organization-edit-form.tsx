"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/label";
import { Input, SelectNative, Textarea } from "@/components/ui/input";
import { updatePlatformOrganization } from "@/app/platform/actions";
import type { Organization } from "@/types/domain";

const timezones = [
  "UTC", "Africa/Cairo", "Africa/Lagos", "America/Chicago", "America/Denver",
  "America/Los_Angeles", "America/New_York", "America/Sao_Paulo", "Asia/Dubai",
  "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney",
  "Europe/Berlin", "Europe/London", "Europe/Paris",
];

const schema = z.object({
  name: z.string().trim().min(2, "Enter an organization name").max(120),
  slug: z
    .string()
    .trim()
    .min(2, "Enter a public URL slug")
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens"),
  description: z.string().trim().max(2000).optional(),
  website: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  logoUrl: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  timezone: z.string().min(1),
  bookingHorizonDays: z.number().int().min(1).max(365),
  tokenPrefix: z.string().trim().min(1).max(6),
});
type Values = z.infer<typeof schema>;

export function OrganizationEditForm({ org }: { org: Organization }) {
  const router = useRouter();
  const [error, setError] = React.useState("");
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: org.name,
      slug: org.slug,
      description: org.description ?? "",
      website: org.website ?? "",
      logoUrl: org.logo_url ?? "",
      email: org.email ?? "",
      phone: org.phone ?? "",
      address: org.address ?? "",
      timezone: timezones.includes(org.timezone) ? org.timezone : "UTC",
      bookingHorizonDays: Number(org.settings?.booking_horizon_days ?? 3),
      tokenPrefix: String(org.settings?.token_prefix ?? "TK"),
    },
  });

  async function onSubmit(values: Values) {
    setError("");
    const result = await updatePlatformOrganization(org.id, values);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success("Organization updated");
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
      {error && (
        <p className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-200" role="alert">{error}</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Organization name" required htmlFor="pe-name" error={form.formState.errors.name?.message}>
          <Input id="pe-name" {...form.register("name")} />
        </Field>
        <Field label="Public URL slug" required htmlFor="pe-slug" error={form.formState.errors.slug?.message} hint="Changing the slug changes every workspace and public URL.">
          <Input id="pe-slug" {...form.register("slug")} />
        </Field>
        <Field label="Description" htmlFor="pe-description" className="sm:col-span-2">
          <Textarea id="pe-description" {...form.register("description")} />
        </Field>
        <Field label="Website" htmlFor="pe-website" error={form.formState.errors.website?.message}>
          <Input id="pe-website" placeholder="https://example.com" {...form.register("website")} />
        </Field>
        <Field label="Logo URL" htmlFor="pe-logo" error={form.formState.errors.logoUrl?.message}>
          <Input id="pe-logo" placeholder="https://…" {...form.register("logoUrl")} />
        </Field>
        <Field label="Contact email" htmlFor="pe-email" error={form.formState.errors.email?.message}>
          <Input id="pe-email" type="email" {...form.register("email")} />
        </Field>
        <Field label="Phone" htmlFor="pe-phone">
          <Input id="pe-phone" {...form.register("phone")} />
        </Field>
        <Field label="Address" htmlFor="pe-address" className="sm:col-span-2">
          <Input id="pe-address" {...form.register("address")} />
        </Field>
        <Field label="Timezone" required htmlFor="pe-timezone">
          <SelectNative id="pe-timezone" {...form.register("timezone")}>
            {timezones.map((tz) => (
              <option key={tz} value={tz}>{tz}</option>
            ))}
          </SelectNative>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Booking horizon (days)" required htmlFor="pe-horizon" error={form.formState.errors.bookingHorizonDays?.message}>
            <Input id="pe-horizon" type="number" min={1} max={365} {...form.register("bookingHorizonDays", { valueAsNumber: true })} />
          </Field>
          <Field label="Token prefix" required htmlFor="pe-prefix" error={form.formState.errors.tokenPrefix?.message}>
            <Input id="pe-prefix" {...form.register("tokenPrefix")} />
          </Field>
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit" loading={form.formState.isSubmitting}>
          <Save className="size-4" /> Save organization
        </Button>
      </div>
    </form>
  );
}
