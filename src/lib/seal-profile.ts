import { sealProfiles } from "./seal-profile-assets";

/** Only index Profile-column drawings are eligible; never use product photos. */
export function getSealProfileImage(style: string, page: number): string | null {
  const match = sealProfiles
    .filter((profile) => profile.style === style && profile.page <= page)
    .sort((a, b) => b.page - a.page)[0];
  return match?.image ?? null;
}