import { signedImageUrls } from "@/lib/images-server";
import { ImageGallery } from "./ImageGallery";

/**
 * A message's or class guide's pictures, under its text. Clicking one opens it large in the page.
 * Pass `urls` when the page already made the links for all its pictures at once (one request, not one per message).
 */
export async function PostImages({ paths, label = "Picture", urls }: { paths: string[]; label?: string; urls?: Map<string, string> }) {
  if (!paths?.length) return null;
  const links = urls ?? (await signedImageUrls(paths));
  const shown = paths.map((p) => links.get(p)).filter((u): u is string => Boolean(u));
  if (shown.length === 0) return null;
  return <ImageGallery urls={shown} label={label} />;
}
