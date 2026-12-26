"use client";

import * as React from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export default function DialogReproPage() {
  const [form, setForm] = React.useState<{ name: string } | null>(null);
  return (
    <main style={{ padding: 40 }}>
      <h1>Dialog repro</h1>
      <Button onClick={() => setForm({ name: "" })}>Open dialog</Button>
      <Dialog open={Boolean(form)} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent size="wide">
          <DialogHeader>
            <DialogTitle>New service</DialogTitle>
            <DialogDescription>Configure duration, capacity and booking rules.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {form && (
              <Field label="Name" required htmlFor="repro-name">
                <Input id="repro-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
            <Button variant="cyan">Save service</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
