import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, ImagePlus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AppShell, MemoryPhoto, PageHeading } from "./components";
import { dayKey, type Category, type Memory } from "./data";
import { useWins } from "./store";

const MEMORY_TAGS: Category[] = [
  "Personal growth",
  "Wellness",
  "Finance",
  "Adventure",
  "Creativity",
];
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/** Returns an error message for a file that can't be used as a memory photo, or null if it's fine. */
export function photoProblem(file: File): string | null {
  if (!file.type.startsWith("image/")) return "Please choose an image file (JPG, PNG, WEBP…).";
  if (file.size > MAX_PHOTO_BYTES) return "That photo is over 10 MB. Please choose a smaller one.";
  return null;
}

// Photos stay in this browser tab for now (object URLs), like the rest of the sample workspace.
const toPhotoUrl = (file: File) => URL.createObjectURL(file);
const releasePhotoUrl = (url: string) => {
  if (url.startsWith("blob:")) URL.revokeObjectURL(url);
};

const memoryDateLabel = (isoDate: string) =>
  new Date(`${isoDate}T12:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export function MemoriesPage() {
  const { memories } = useWins();
  const [adding, setAdding] = useState(false);

  return (
    <AppShell title="Memories">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeading
          title="Little moments, lovely memories"
          subtitle="The stories, the milestones, and the moments worth keeping."
        />
        <Button onClick={() => setAdding(true)}>
          <Plus />
          Add a memory
        </Button>
      </div>
      {memories.length === 0 && (
        <div className="surface p-10 text-center">
          <span className="text-4xl">📸</span>
          <h2 className="section-title mt-4">No memories yet</h2>
          <p className="text-xs text-muted-foreground mt-2">
            A photo and a few words, so the little moments stay with you.
          </p>
          <Button className="mt-5" onClick={() => setAdding(true)}>
            <Plus />
            Add your first memory
          </Button>
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-6">
        {memories.map((m) => (
          <MemoryCard key={m.id} memory={m} />
        ))}
      </div>
      <AddMemoryDialog open={adding} onOpenChange={setAdding} />
    </AppShell>
  );
}

function MemoryCard({ memory }: { memory: Memory }) {
  const { updateMemory } = useWins();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const changePhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow choosing the same file again
    if (!file) return;
    const problem = photoProblem(file);
    setError(problem);
    if (problem) return;
    releasePhotoUrl(memory.image);
    updateMemory(memory.id, { image: toPhotoUrl(file) });
  };

  return (
    <article className="surface overflow-hidden">
      <div className="relative">
        <MemoryPhoto
          src={memory.image}
          alt={memory.title}
          className="w-full aspect-[3/2] object-cover"
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="absolute bottom-3 right-3 h-8 text-xs bg-card/95 hover:bg-card"
          onClick={() => inputRef.current?.click()}
        >
          <Camera />
          Change photo
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-label={`Choose a new photo for ${memory.title}`}
          onChange={changePhoto}
        />
      </div>
      <div className="p-5">
        {error && (
          <p role="alert" className="text-xs text-destructive mb-3">
            {error}
          </p>
        )}
        <span className="badge tone-blush">{memory.tag}</span>
        <h2 className="section-title mt-3">{memory.title}</h2>
        <p className="text-xs text-muted-foreground leading-relaxed mt-3">{memory.note}</p>
        <p className="text-[10px] text-muted-foreground mt-4">{memory.date}</p>
      </div>
    </article>
  );
}

export function AddMemoryDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { addMemory } = useWins();
  const photoInputId = useId();
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saved = useRef(false);

  // Reset each time the dialog opens; drop an unsaved preview when it closes
  useEffect(() => {
    if (open) {
      saved.current = false;
      setPhoto(null);
      setError(null);
    }
  }, [open]);

  const close = () => {
    if (photo && !saved.current) releasePhotoUrl(photo);
    onOpenChange(false);
  };

  const choosePhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const problem = photoProblem(file);
    if (problem) {
      setError(problem);
      return;
    }
    if (photo) releasePhotoUrl(photo);
    setPhoto(toPhotoUrl(file));
    setError(null);
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const title = String(f.get("title") ?? "").trim();
    if (!photo) return setError("Add a photo to keep with this memory.");
    if (!title) return setError("Give your memory a title.");
    addMemory({
      id: crypto.randomUUID(),
      title,
      note: String(f.get("note") ?? "").trim(),
      tag: String(f.get("tag") ?? MEMORY_TAGS[0]),
      date: memoryDateLabel(String(f.get("date") || dayKey())),
      image: photo,
    });
    saved.current = true;
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto max-w-[520px] w-[calc(100%-32px)] rounded-xl">
        <DialogTitle>Keep a little memory 📸</DialogTitle>
        <DialogDescription>
          A photo and a few words, so the moment stays with you.
        </DialogDescription>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="field">
            <span>Photo</span>
            <label
              htmlFor={photoInputId}
              className="relative flex aspect-[3/2] w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-muted text-muted-foreground hover:border-primary focus-within:border-primary"
            >
              {photo ? (
                <>
                  <img
                    src={photo}
                    alt="Preview of your memory photo"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute bottom-3 right-3 badge bg-card/95 text-foreground">
                    <Camera className="size-3" />
                    Change photo
                  </span>
                </>
              ) : (
                <span className="flex flex-col items-center gap-2 text-xs">
                  <ImagePlus className="size-7" />
                  Choose a photo
                  <span className="text-[10px]">JPG, PNG or WEBP · up to 10 MB</span>
                </span>
              )}
              <input
                id={photoInputId}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={choosePhoto}
                aria-label="Memory photo"
              />
            </label>
          </div>
          <label className="field">
            Title
            <input
              name="title"
              required
              maxLength={80}
              placeholder="A little moment worth keeping"
            />
          </label>
          <label className="field">
            A few words
            <textarea name="note" maxLength={400} placeholder="What made it special?" />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="field">
              Tag
              <select name="tag" defaultValue={MEMORY_TAGS[0]}>
                {MEMORY_TAGS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Date
              <input name="date" type="date" defaultValue={dayKey()} max={dayKey()} />
            </label>
          </div>
          {error && (
            <p role="alert" className="text-destructive text-xs">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" type="button" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Save memory</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
