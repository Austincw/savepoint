"use client";

import { useState, useTransition, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import Image from "next/image";
import { updateProfile, uploadAvatar } from "@/server/actions/profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserIcon, Loader2Icon, CameraIcon } from "lucide-react";

interface ProfileFormValues {
  displayName: string;
  bio: string;
  avatarUrl: string;
  headerUrl: string;
  location: string;
  website: string;
}

interface ProfileSettingsFormProps {
  initialValues: ProfileFormValues;
  username: string;
}

export function ProfileSettingsForm({
  initialValues,
  username,
}: ProfileSettingsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isUploading, startUploadTransition] = useTransition();
  const [values, setValues] = useState<ProfileFormValues>(initialValues);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const set = (key: keyof ProfileFormValues) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => setValues((v) => ({ ...v, [key]: e.target.value }));

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Preview immediately from local object URL
    const previewUrl = URL.createObjectURL(file);
    setValues((v) => ({ ...v, avatarUrl: previewUrl }));

    // Upload in background
    startUploadTransition(async () => {
      const formData = new FormData();
      formData.append("file", file);
      const result = await uploadAvatar(formData);
      if (result.success) {
        setValues((v) => ({ ...v, avatarUrl: result.data.avatarUrl }));
        toast.success("Avatar updated!");
        router.refresh();
      } else {
        toast.error(result.error ?? "Upload failed.");
        setValues((v) => ({ ...v, avatarUrl: initialValues.avatarUrl }));
      }
      // Reset file input so the same file can be re-selected
      if (fileInputRef.current) fileInputRef.current.value = "";
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const result = await updateProfile({
        displayName: values.displayName.trim() || undefined,
        bio: values.bio.trim() || null,
        location: values.location.trim() || null,
        website: values.website.trim() || null,
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success("Profile updated!");
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {/* Avatar upload */}
      <div className="flex items-center gap-4">
        <div className="relative size-16 shrink-0">
          <div className="size-16 overflow-hidden rounded-full bg-muted border border-border">
            {values.avatarUrl ? (
              <Image
                src={values.avatarUrl}
                alt="Avatar preview"
                width={64}
                height={64}
                className="object-cover size-full"
                onError={() => setValues((v) => ({ ...v, avatarUrl: "" }))}
                unoptimized
              />
            ) : (
              <div className="flex size-full items-center justify-center">
                <UserIcon className="size-7 text-muted-foreground/40" />
              </div>
            )}
          </div>

          {/* Camera button overlay */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="absolute -bottom-1 -right-1 flex items-center justify-center size-6 rounded-full bg-primary text-primary-foreground border-2 border-background hover:bg-primary/90 transition-colors disabled:opacity-50"
            aria-label="Upload avatar"
          >
            {isUploading ? (
              <Loader2Icon className="size-3 animate-spin" />
            ) : (
              <CameraIcon className="size-3" />
            )}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleAvatarFileChange}
            className="hidden"
            aria-label="Avatar file"
          />
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium">Profile photo</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            JPEG, PNG, WebP, or GIF · Max 2 MB
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="mt-1.5 text-xs text-primary hover:underline disabled:opacity-50"
          >
            {isUploading ? "Uploading…" : "Change photo"}
          </button>
        </div>
      </div>

      {/* Display name */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="display-name">Display name</Label>
        <Input
          id="display-name"
          value={values.displayName}
          onChange={set("displayName")}
          placeholder={`@${username}`}
          maxLength={60}
        />
      </div>

      {/* Username (read-only) */}
      <div className="flex flex-col gap-1.5">
        <Label className="text-sm font-medium">Username</Label>
        <div className="flex items-center gap-2 rounded-md border border-input bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          @{username}
        </div>
        <p className="text-xs text-muted-foreground">
          Username can only be set once during onboarding.
        </p>
      </div>

      {/* Bio */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="bio">Bio</Label>
        <textarea
          id="bio"
          value={values.bio}
          onChange={set("bio")}
          rows={3}
          maxLength={300}
          placeholder="Tell people a little about yourself…"
          className="w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <p className="text-xs text-muted-foreground text-right">{values.bio.length}/300</p>
      </div>

      {/* Location */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="location">Location</Label>
        <Input
          id="location"
          value={values.location}
          onChange={set("location")}
          placeholder="New York, NY"
          maxLength={60}
        />
      </div>

      {/* Website */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="website">Website</Label>
        <Input
          id="website"
          type="url"
          value={values.website}
          onChange={set("website")}
          placeholder="https://yourwebsite.com"
        />
      </div>

      <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
        <Button type="submit" disabled={isPending || isUploading}>
          {isPending ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              Saving…
            </>
          ) : (
            "Save changes"
          )}
        </Button>
      </div>
    </form>
  );
}
