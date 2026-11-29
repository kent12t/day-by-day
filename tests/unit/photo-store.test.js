import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { dataUrlToBlob, deletePhoto, getPhoto, isInlinePhoto, migrateInlinePhotos, putPhoto } from "../../lib/photo-store.js";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

describe("photo store", () => {
  it("stores, reads and deletes a photo by entry id", async () => {
    const blob = new Blob(["abc"], { type: "image/webp" });
    await putPhoto("e1", blob);
    expect((await getPhoto("e1")).size).toBe(3);
    await deletePhoto("e1");
    expect(await getPhoto("e1")).toBeNull();
  });

  it("migrates inline data URLs and reports which ids moved", async () => {
    const ids = await migrateInlinePhotos([
      { id: "m1", photoDataUrl: PNG },
      { id: "m2", photoDataUrl: "" },
    ]);
    expect(ids).toEqual(["m1"]);
    expect((await getPhoto("m1")).type).toBe("image/png");
  });

  it("decodes data URLs", () => {
    expect(isInlinePhoto(PNG)).toBe(true);
    expect(isInlinePhoto("/api/photos/view?entryId=1")).toBe(false);
    expect(dataUrlToBlob(PNG).size).toBe(8);
  });
});
