import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryPhoto } from "./components";
import { AddMemoryDialog, MAX_PHOTO_BYTES, photoProblem } from "./memory-pages";
import { AuthProvider } from "./auth";
import { WinsProvider, useWins } from "./store";

const imageFile = (name = "beach.jpg") => new File(["fake-bytes"], name, { type: "image/jpeg" });

let urlCount = 0;
beforeEach(() => {
  urlCount = 0;
  // jsdom has no object URLs; give each file a predictable one
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn(() => `blob:photo-${++urlCount}`),
      revokeObjectURL: vi.fn(),
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("photoProblem", () => {
  it("accepts an image", () => {
    expect(photoProblem(imageFile())).toBeNull();
  });

  it("rejects files that aren't images", () => {
    const pdf = new File(["x"], "notes.pdf", { type: "application/pdf" });
    expect(photoProblem(pdf)).toMatch(/image file/i);
  });

  it("rejects photos over 10 MB", () => {
    const big = new File(["x"], "huge.jpg", { type: "image/jpeg" });
    Object.defineProperty(big, "size", { value: MAX_PHOTO_BYTES + 1 });
    expect(photoProblem(big)).toMatch(/10 MB/);
  });
});

describe("MemoryPhoto", () => {
  it("shows a placeholder when the photo fails to load", () => {
    render(<MemoryPhoto src="/missing.jpg" alt="Hike" />);
    fireEvent.error(screen.getByRole("img", { name: "Hike" }));
    expect(screen.getByRole("img", { name: /hike \(no photo yet\)/i })).toBeInTheDocument();
  });
});

function MemoryList() {
  const { memories } = useWins();
  return (
    <ul aria-label="memories">
      {memories.map((m) => (
        <li key={m.id}>
          {m.title} · {m.tag} · {m.image}
        </li>
      ))}
    </ul>
  );
}

function Harness() {
  const [open, setOpen] = useState(true);
  return (
    <AuthProvider>
      <WinsProvider>
        <AddMemoryDialog open={open} onOpenChange={setOpen} />
        <MemoryList />
      </WinsProvider>
    </AuthProvider>
  );
}

describe("Add a memory", () => {
  it("asks for a photo before saving", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Beach day" } });
    fireEvent.click(screen.getByRole("button", { name: "Save memory" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/add a photo/i);
  });

  it("rejects a non-image upload", () => {
    render(<Harness />);
    const pdf = new File(["x"], "notes.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Memory photo"), { target: { files: [pdf] } });
    expect(screen.getByRole("alert")).toHaveTextContent(/image file/i);
  });

  it("previews the uploaded photo and saves the memory with it", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Memory photo"), {
      target: { files: [imageFile()] },
    });
    expect(screen.getByAltText("Preview of your memory photo")).toHaveAttribute(
      "src",
      "blob:photo-1",
    );

    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Beach day" } });
    fireEvent.change(screen.getByLabelText("Tag"), { target: { value: "Adventure" } });
    fireEvent.click(screen.getByRole("button", { name: "Save memory" }));

    const list = screen.getByRole("list", { name: "memories" });
    expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent(
      "Beach day · Adventure · blob:photo-1",
    );
    expect(screen.queryByText("Keep a little memory 📸")).not.toBeInTheDocument();
  });
});
