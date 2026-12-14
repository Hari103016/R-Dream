
import { supabase } from "./supabase";

export async function uploadMedia(file, type) {
  const allowed = {
    image: [
      "image/jpeg",
      "image/png",
      "image/webp",
    ],
    video: [
      "video/mp4",
      "video/webm",
    ],
    layout: ["application/pdf"],
    brochure: ["application/pdf"],
  };

  if (
    !allowed[type]?.includes(file.type) ||
    file.size > 20 * 1024 * 1024
  ) {
    throw new Error(
      "Unsupported file or file exceeds 20 MB."
    );
  }

  const ext = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "application/pdf": "pdf",
  }[file.type];

  const path = crypto.randomUUID() + "." + ext;

  const { error } = await supabase.storage
    .from("rd-gallery")
    .upload(path, file, {
      contentType: file.type,
    });

  if (error) throw error;

  return {
    url: supabase.storage
      .from("rd-gallery")
      .getPublicUrl(path).data.publicUrl,

    size: file.size,
  };
}
