import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";

export type TourStep = { title: string; description: string; selector: string };

export function GuidedTour({ identity, steps, load, save, replay, autoStart }: {
  identity: string | undefined;
  steps: TourStep[];
  load: () => Promise<boolean>;
  save: () => Promise<void>;
  replay: number;
  autoStart: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [readError, setReadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const previousReplay = useRef(replay);
  const requestVersion = useRef(0);

  useEffect(() => {
    let active = true;
    const version = ++requestVersion.current;
    setOpen(false);
    setIndex(0);
    setReadError(false);
    if (identity && autoStart) {
      void load().then((completed) => {
        if (active && version === requestVersion.current && !completed) setOpen(true);
      }).catch(() => {
        if (active && version === requestVersion.current) setReadError(true);
      });
    }
    return () => { active = false; };
  }, [identity, load, autoStart]);

  useEffect(() => {
    if (identity && replay !== previousReplay.current) {
      requestVersion.current++;
      setReadError(false); setSaveError(false); setIndex(0); setOpen(true);
    }
    previousReplay.current = replay;
  }, [identity, replay]);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const target = Array.from(document.querySelectorAll(steps[index].selector))
        .find((element) => element.getClientRects().length > 0);
      setRect(target?.getBoundingClientRect() ?? null);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, index, steps]);

  const finish = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError(false);
    try {
      await save();
      setOpen(false);
    } catch {
      setSaveError(true);
    } finally { setSaving(false); }
  };
  const step = steps[index];
  const width = typeof window === "undefined" ? 320 : Math.min(360, window.innerWidth - 32);
  const left = rect ? Math.max(16, Math.min(rect.left, window.innerWidth - width - 16)) : 16;
  const top = rect ? Math.min(rect.bottom + 16, Math.max(16, window.innerHeight - 260)) : 80;

  return (<>
    {readError && <div role="status" className="fixed bottom-4 left-4 z-[60] max-w-sm rounded-lg border bg-background p-4 text-sm shadow-lg">
      <p>Unable to load your tour preference. You can still start the tour.</p>
      <Button className="mt-2" size="sm" onClick={() => { setReadError(false); setIndex(0); setOpen(true); }}>Start tour</Button>
      <Button className="mt-2" size="sm" variant="ghost" onClick={() => setReadError(false)}>Dismiss</Button>
    </div>}
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) void finish(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50" />
        {rect && <div aria-hidden="true" className="pointer-events-none fixed z-[71] rounded-lg border-2 border-primary ring-4 ring-primary/40" style={{ left: rect.left - 4, top: rect.top - 4, width: rect.width + 8, height: rect.height + 8 }} />}
        <Dialog.Content
          className="fixed z-[72] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border bg-background p-5 shadow-xl focus:outline-none"
          style={{ width, left, top, maxHeight: `calc(100dvh - ${top + 16}px)` }}
          onPointerDownOutside={(event) => event.preventDefault()}
        >
          <p className="mb-2 text-xs font-medium text-muted-foreground">Step {index + 1} of {steps.length}</p>
          <Dialog.Title className="text-lg font-semibold">{step.title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-muted-foreground">{step.description}</Dialog.Description>
          {saveError && <p role="alert" className="mt-3 text-sm text-destructive">Could not save your tour preference. Please try again.</p>}
          {saveError && <Button type="button" variant="link" className="h-auto p-0" onClick={() => setOpen(false)}>Close without saving</Button>}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="ghost" disabled={saving} onClick={() => void finish()}>Skip tour</Button>
            <div className="flex gap-2">
              {index > 0 && <Button type="button" variant="outline" disabled={saving} onClick={() => setIndex(index - 1)}>Back</Button>}
              <Button type="button" disabled={saving} onClick={() => index === steps.length - 1 ? void finish() : setIndex(index + 1)}>
                {saving ? "Saving..." : index === steps.length - 1 ? "Finish" : "Next"}
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </>);
}
