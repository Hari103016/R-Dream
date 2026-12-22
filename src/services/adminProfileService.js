import { supabase } from "./supabase";

const BUCKET = "rd-admin-profile-avatars";

/* DEFAULT PROFILE PREFERENCES */

export const PROFILE_DEFAULTS = {
  displayName: "",
  mobile: "",
  designation: "",
  address: "",
  timezone: "Asia/Kolkata",
  dateFormat: "DD/MM/YYYY",
  pushEnabled: true,
  booking: true,
  site_visit: true,
  enquiry: true,
};

/* CONVERT PROFILE DATA TO FORM */

export function profileToForm(row) {
  const preferences = row.rd_profile_options || {};

  return {
    ...PROFILE_DEFAULTS,

    displayName: row.full_name || "",

    mobile: String(
      row.mobile_number ||
      row.mobile ||
      row.phone ||
      ""
    ),

    designation: row.designation || row.role || "",
    address: row.address || "",

    ...preferences,

    full_name: String(row.full_name || ""),
    avatar_url: row.avatar_url || "",
  };
}

/* FETCH ADMIN PROFILE */

export async function loadProfile() {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) throw authError;

  if (!user) {
    throw new Error("Please sign in again.");
  }

  const { data: profile, error } = await supabase
    .from("admin_profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (error) throw error;

  const {
    data: details,
    error: detailsError,
  } = await supabase
    .from("rd_admin_profile_details")
    .select("preferences, updated_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (detailsError) throw detailsError;

  return {
    user,

    profile: {
      ...profile,

      rd_profile_options:
        details?.preferences || {},

      rd_profile_updated_at:
        details?.updated_at || null,
    },
  };
}

/* GET EXISTING AVATAR FILE PATH */

function uploadedAvatarPath(url, userId) {
  if (!url) return null;

  try {
    const path = new URL(url).pathname;

    const prefix =
      "/storage/v1/object/public/" +
      BUCKET +
      "/";

    if (!path.startsWith(prefix)) {
      return null;
    }

    const key = decodeURIComponent(
      path.slice(prefix.length)
    );

    if (
      !key.startsWith(userId + "/") ||
      key.split("/").length !== 2
    ) {
      return null;
    }

    const publicUrl = supabase.storage
      .from(BUCKET)
      .getPublicUrl(key).data.publicUrl;

    if (publicUrl !== url) {
      return null;
    }

    return key;
  } catch {
    return null;
  }
}

/* UPDATE ADMIN PROFILE */

export async function saveProfile({
  user,
  form,
  oldAvatar,
  avatarFile,
  removeAvatar,
}) {
  const name = form.full_name.trim();

  if (!name || name.length > 100) {
    throw new Error("Enter a valid full name.");
  }

  /* VALIDATE MOBILE NUMBER */

  const mobile = String(
    form.mobile || ""
  ).replace(/[\s()-]/g, "");

  if (
    mobile &&
    !/^\+?[0-9]{10,15}$/.test(mobile)
  ) {
    throw new Error(
      "Enter a valid mobile number (10 to 15 digits)."
    );
  }

  /* PROFILE PREFERENCES */

  const options = {
    ...PROFILE_DEFAULTS,
  };

  for (const key of Object.keys(options)) {
    options[key] = form[key];
  }

  options.mobile = mobile;

  for (const key of [
    "displayName",
    "designation",
    "address",
  ]) {
    options[key] = String(
      options[key] || ""
    ).trim();
  }

  let avatarUrl = removeAvatar
    ? ""
    : oldAvatar;

  /* UPLOAD NEW PROFILE PHOTO */

  if (avatarFile) {
    const extensions = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };

    if (
      !extensions[avatarFile.type] ||
      avatarFile.size > 2 * 1024 * 1024
    ) {
      throw new Error(
        "Choose a JPG, PNG or WebP image up to 2 MB."
      );
    }

    const newPath =
      user.id +
      "/" +
      crypto.randomUUID() +
      "." +
      extensions[avatarFile.type];

    const { error: uploadError } =
      await supabase.storage
        .from(BUCKET)
        .upload(newPath, avatarFile, {
          upsert: false,
          cacheControl: "3600",
          contentType: avatarFile.type,
        });

    if (uploadError) throw uploadError;

    avatarUrl = supabase.storage
      .from(BUCKET)
      .getPublicUrl(newPath).data.publicUrl;
  }

  /* SAVE PROFILE TO DATABASE */

  const { data, error } = await supabase.rpc(
    "rd_save_my_profile",
    {
      p_full_name: name,
      p_avatar_url: avatarUrl || "",
      p_options: options,
    }
  );

  if (error) throw error;

  if (!data) {
    throw new Error(
      "The profile could not be verified after saving."
    );
  }

  /* REMOVE PREVIOUS PROFILE PHOTO */

  const oldPath = uploadedAvatarPath(
    oldAvatar,
    user.id
  );

  if (
    oldPath &&
    oldAvatar !== avatarUrl
  ) {
    const { error: cleanupError } =
      await supabase.storage
        .from(BUCKET)
        .remove([oldPath]);

    if (cleanupError) {
      console.warn(
        "Old avatar cleanup failed:",
        cleanupError.message
      );
    }
  }

  /* REFRESH TOPBAR PROFILE */

  window.dispatchEvent(
    new Event("rd-admin-profile-updated")
  );

  return data;
}

/* FETCH LOGIN SESSIONS */

export async function loadSessions() {
  const { data, error } = await supabase.rpc(
    "rd_my_profile_sessions"
  );

  if (error) throw error;

  return data || [];
}

/* CHANGE LOGIN EMAIL ADDRESS */

export async function requestEmailChange(email) {
  const value = email.trim();

  if (
    !value ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  ) {
    throw new Error(
      "Enter a valid email address."
    );
  }

  const { error } = await supabase.auth.updateUser(
    {
      email: value,
    },
    {
      emailRedirectTo:
        window.location.origin +
        "/admin-profile",
    }
  );

  if (error) throw error;
}

/* SEND PASSWORD VERIFICATION CODE */

export async function sendPasswordCode() {
  const { error } =
    await supabase.auth.reauthenticate();

  if (error) throw error;
}

/* CHANGE PASSWORD */

export async function changePassword(
  password,
  confirmation,
  code
) {
  if (password.length < 12) {
    throw new Error(
      "Use a password with at least 12 characters."
    );
  }

  if (password !== confirmation) {
    throw new Error(
      "Passwords do not match."
    );
  }

  if (!/^\d{6,10}$/.test(code.trim())) {
    throw new Error(
      "Enter the verification code."
    );
  }

  const { error } =
    await supabase.auth.updateUser({
      password,
      nonce: code.trim(),
    });

  if (error) throw error;
}

/* SIGN OUT */

export async function signOutProfile(scope) {
  const { error } =
    await supabase.auth.signOut({
      scope,
    });

  if (error) throw error;
}

/* CHECK TWO-FACTOR AUTHENTICATION STATUS */

export async function getMfaStatus() {
  const { data, error } =
    await supabase.auth.mfa.listFactors();

  if (error) throw error;

  return (data.all || []).some(
    (factor) => factor.status === "verified"
  );
}