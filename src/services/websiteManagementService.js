
import { supabase } from "./supabase";

// Load website module draft
export async function loadModule(key) {
  const { data, error } = await supabase
    .from("rd_website_drafts")
    .select("content")
    .eq("module", key)
    .maybeSingle();

  if (error) throw error;

  return data?.content || {};
}

// Save draft or publish website content
export async function saveModule(
  key,
  content,
  publish = false
) {
  const { error } = await supabase.rpc(
    "rd_save_website_module",
    {
      p_module: key,
      p_content: content,
      p_publish: publish,
    }
  );

  if (error) throw error;

  // Show animated popup only after
  // successful publishing
  if (publish === true) {
    window.dispatchEvent(
      new CustomEvent("website-published")
    );
  }
}
