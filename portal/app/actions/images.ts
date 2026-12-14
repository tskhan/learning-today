"use server";
import { randomUUID } from "node:crypto";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { IMAGE_BUCKET, IMAGE_TYPES, isImagePath, MAX_IMAGE_BYTES, MAX_UPLOADS_PER_HOUR, sniffImageType, type AttachedImage } from "@/lib/images";
import { signedImageUrls } from "@/lib/images-server";

/**
 * Uploads one picture (already shrunk in the browser) into the member's own folder. This is the
 * only way in: members can't write to the bucket with their own login (migration
 * 20261213000001), so every picture passes the checks below (members only, own folder, at most
 * MAX_UPLOADS_PER_HOUR an hour, MAX_IMAGE_BYTES, really a picture) before it is stored with the
 * server's key.
 */
export async function uploadImage(fd: FormData): Promise<AttachedImage | { error: string }> {
  const member = await requireMember();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a picture first." };
  const ext = IMAGE_TYPES[file.type];
  if (!ext) return { error: "Only pictures can be added (JPG, PNG or WebP)." };
  if (file.size > MAX_IMAGE_BYTES) return { error: "That picture is too large. Try a smaller one or a screenshot." };
  // The type the browser sent is only a label: the file must really be that kind of picture.
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (sniffImageType(bytes) !== file.type) return { error: "Only pictures can be added (JPG, PNG or WebP)." };

  const supabase = await createClient();
  // At most MAX_UPLOADS_PER_HOUR uploads an hour per member, counted from their own folder.
  const { data: recent, error: listError } = await supabase.storage
    .from(IMAGE_BUCKET)
    .list(member.id, { limit: MAX_UPLOADS_PER_HOUR, sortBy: { column: "created_at", order: "desc" } });
  if (listError) {
    // Without the count the limit can't be checked, so the upload waits rather than skipping it.
    console.error("uploadImage: could not count recent uploads", listError);
    return { error: "That picture couldn't be uploaded. Please try again." };
  }
  const hourAgo = Date.now() - 60 * 60 * 1000;
  const lastHour = (recent ?? []).filter((o) => o.created_at && Date.parse(o.created_at) > hourAgo).length;
  if (lastHour >= MAX_UPLOADS_PER_HOUR) return { error: "You've added a lot of pictures in the last hour. Please try again later." };

  const path = `${member.id}/${randomUUID()}.${ext}`;
  const { error } = await createAdminClient().storage.from(IMAGE_BUCKET).upload(path, bytes, { contentType: file.type });
  if (error) {
    console.error("uploadImage failed", error);
    return { error: "That picture couldn't be uploaded. Please try again." };
  }
  const url = (await signedImageUrls([path])).get(path) ?? "";
  return { path, url };
}

/**
 * Deletes a picture the member added and then removed before sending. Only their own, and never one
 * a saved message, discussion, class or homework still shows (that is deleted when it's taken out
 * of the saved item, or the item is deleted).
 */
export async function discardImage(path: string): Promise<void> {
  const member = await requireMember();
  if (!isImagePath(path, member.id)) return;
  if (await pictureInUse(path)) return;
  // Stored with the server's key (uploadImage), so it is deleted the same way, own folder only.
  await createAdminClient().storage.from(IMAGE_BUCKET).remove([path]);
}

/** Whether any saved message, discussion, class summary or homework lists this picture. */
async function pictureInUse(path: string): Promise<boolean> {
  const admin = createAdminClient();
  const list = [path];
  const found = await Promise.all([
    admin.from("posts").select("id").contains("images", list).limit(1),
    admin.from("threads").select("id").contains("images", list).limit(1),
    admin.from("classes").select("id").contains("summary_images", list).limit(1),
    admin.from("homework").select("id").contains("images", list).limit(1),
  ]);
  // If it can't be checked, keep the file: an unused one is swept up later (unused_images()).
  return found.some((r) => r.error !== null || (r.data?.length ?? 0) > 0);
}
